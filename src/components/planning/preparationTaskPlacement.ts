import { SAME_MEAL_PREPARATION_THRESHOLD_MINUTES } from '../../config/preparationPlanning.ts'
import type { PreparationTask } from '@/types/mealPlan'
import { isoFromZonedDateTimeLocal, zonedDateTimeLocalFromIso } from '../../utils/zonedDateTime.ts'

export type PreparationTaskPlacementKind = 'previous_meal' | 'following_meal'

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
  mealSlotPreparationMinutes?: Record<string, number>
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
  mealSlotPreparationMinutes = {},
}: PreparationTaskPlacementInput): Map<string, PreparationTaskPlacement[]> => {
  const occurrences = slotDates
    .flatMap((date) => slotCodes.map((slotCode) => (
      mealSlotOccurrence(date, slotCode, mealSlotTimes, timezone)
    )))
    .filter((occurrence): occurrence is MealSlotOccurrence => occurrence !== null)
    .sort((left, right) => left.instantMs - right.instantMs)
  const visibleDates = new Set(slotDates)
  const placements = new Map<string, PreparationTaskPlacement[]>()

  for (const task of tasks) {
    if (task.status === 'cancelled') continue

    const scheduledAtMs = new Date(task.scheduled_at).getTime()
    const targetMealAtMs = new Date(task.target_meal_at).getTime()
    if (!Number.isFinite(scheduledAtMs) || !Number.isFinite(targetMealAtMs)) continue

    const leadMinutes = (targetMealAtMs - scheduledAtMs) / 60_000
    const scheduledDate = zonedDateTimeLocalFromIso(task.scheduled_at, timezone).slice(0, 10)
    const targetDate = zonedDateTimeLocalFromIso(task.target_meal_at, timezone).slice(0, 10)
    const targetKey = task.target_slot_code ? `${targetDate}:${task.target_slot_code}` : null

    const threshold = task.target_slot_code
      ? mealSlotPreparationMinutes[task.target_slot_code] ?? sameMealThresholdMinutes
      : sameMealThresholdMinutes
    if (!visibleDates.has(scheduledDate)) continue

    if (leadMinutes < 0) {
      // A manual deadline after service must not be shown in the target meal
      // or attached to a meal from before that deadline.
      const next = occurrences.find((occurrence) => (
        occurrence.instantMs >= scheduledAtMs && occurrence.key !== targetKey
      ))
      if (next) appendPlacement(placements, next.key, { task, kind: 'following_meal' })
      continue
    }
    if (leadMinutes <= threshold) continue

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
