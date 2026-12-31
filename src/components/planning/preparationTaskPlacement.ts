import { SAME_MEAL_PREPARATION_THRESHOLD_MINUTES } from '../../config/preparationPlanning.ts'
import type { PreparationTask } from '@/types/mealPlan'
import { isoFromZonedDateTimeLocal, zonedDateTimeLocalFromIso } from '../../utils/zonedDateTime.ts'

export type PreparationTaskPlacementKind = 'target_meal' | 'previous_meal'

export interface PreparationTaskPlacement {
  task: PreparationTask
  kind: PreparationTaskPlacementKind
}

interface PreparationTaskPlacementInput {
  tasks: PreparationTask[]
  slotDates: string[]
  slotCodes: string[]
  mealSlotTimes?: Record<string, string>
  timezone: string
  sameMealThresholdMinutes?: number
}

interface MealSlotOccurrence {
  key: string
  instantMs: number
}

const defaultMealTime = (slotCode: string): string => ({
  breakfast: '08:00',
  lunch: '12:00',
  snack: '16:00',
  dinner: '20:00',
}[slotCode] ?? '12:00')

const mealSlotOccurrence = (
  date: string,
  slotCode: string,
  mealSlotTimes: Record<string, string>,
  timezone: string,
): MealSlotOccurrence | null => {
  const localTime = mealSlotTimes[slotCode]?.slice(0, 5) || defaultMealTime(slotCode)
  const instant = isoFromZonedDateTimeLocal(`${date}T${localTime}`, timezone)
  if (!instant) return null
  return {
    key: `${date}:${slotCode}`,
    instantMs: new Date(instant).getTime(),
  }
}

const appendPlacement = (
  placements: Map<string, PreparationTaskPlacement[]>,
  key: string,
  placement: PreparationTaskPlacement,
): void => {
  placements.set(key, [...(placements.get(key) ?? []), placement])
}

export const projectPreparationTasksToMealSlots = ({
  tasks,
  slotDates,
  slotCodes,
  mealSlotTimes = {},
  timezone,
  sameMealThresholdMinutes = SAME_MEAL_PREPARATION_THRESHOLD_MINUTES,
}: PreparationTaskPlacementInput): Map<string, PreparationTaskPlacement[]> => {
  const occurrences = slotDates
    .flatMap((date) => slotCodes.map((slotCode) => (
      mealSlotOccurrence(date, slotCode, mealSlotTimes, timezone)
    )))
    .filter((occurrence): occurrence is MealSlotOccurrence => occurrence !== null)
    .sort((left, right) => left.instantMs - right.instantMs)
  const visibleOccurrenceKeys = new Set(occurrences.map((occurrence) => occurrence.key))
  const visibleDates = new Set(slotDates)
  const placements = new Map<string, PreparationTaskPlacement[]>()
  // Tasks belonging to the same occurrence must be considered together: a
  // later step can still belong to a preparation started several days ago.
  const occurrenceKey = (task: PreparationTask): string => JSON.stringify([
    task.meal_plan_uuid,
    task.source_meal_item_uuid || task.recipe_uuid || task.uuid,
    task.target_meal_at,
    task.target_slot_code,
  ])
  const longestLeadByOccurrence = new Map<string, number>()
  for (const task of tasks) {
    if (task.status === 'cancelled') continue
    const lead = (Date.parse(task.target_meal_at) - Date.parse(task.scheduled_at)) / 60_000
    if (!Number.isFinite(lead) || lead < 0) continue
    const key = occurrenceKey(task)
    longestLeadByOccurrence.set(key, Math.max(longestLeadByOccurrence.get(key) ?? 0, lead))
  }

  for (const task of tasks) {
    if (task.status === 'cancelled') continue

    const scheduledAtMs = new Date(task.scheduled_at).getTime()
    const targetMealAtMs = new Date(task.target_meal_at).getTime()
    if (!Number.isFinite(scheduledAtMs) || !Number.isFinite(targetMealAtMs)) continue

    const leadMinutes = (targetMealAtMs - scheduledAtMs) / 60_000
    const scheduledDate = zonedDateTimeLocalFromIso(task.scheduled_at, timezone).slice(0, 10)
    const targetDate = zonedDateTimeLocalFromIso(task.target_meal_at, timezone).slice(0, 10)
    const targetKey = task.target_slot_code ? `${targetDate}:${task.target_slot_code}` : null

    if (leadMinutes >= 0 && (longestLeadByOccurrence.get(occurrenceKey(task)) ?? 0) <= sameMealThresholdMinutes) continue

    if (
      leadMinutes >= 0
      && leadMinutes <= sameMealThresholdMinutes
      && targetKey
      && visibleOccurrenceKeys.has(targetKey)
    ) {
      appendPlacement(placements, targetKey, { task, kind: 'target_meal' })
      continue
    }

    if (!visibleDates.has(scheduledDate)) continue

    let previousOccurrence: MealSlotOccurrence | undefined
    for (const occurrence of occurrences) {
      if (occurrence.instantMs > scheduledAtMs) break
      if (targetKey && occurrence.key === targetKey) continue
      previousOccurrence = occurrence
    }
    if (previousOccurrence) {
      appendPlacement(placements, previousOccurrence.key, { task, kind: 'previous_meal' })
    }
  }

  for (const [key, entries] of placements) {
    placements.set(key, [...entries].sort((left, right) => (
      left.task.scheduled_at.localeCompare(right.task.scheduled_at)
    )))
  }

  return placements
}
