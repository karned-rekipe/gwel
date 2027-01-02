import assert from 'node:assert/strict'
import test from 'node:test'

import { SAME_MEAL_PREPARATION_THRESHOLD_MINUTES } from '../src/config/preparationPlanning.ts'
import { projectPreparationTasksToMealSlots } from '../src/components/planning/preparationTaskPlacement.ts'
import type { PreparationTask } from '../src/types/mealPlan.ts'

const targetMealAt = '2026-12-16T11:00:00.000Z'

const preparationTask = (overrides: Partial<PreparationTask>): PreparationTask => ({
  uuid: overrides.uuid ?? 'task-default',
  meal_plan_uuid: 'plan-1',
  label: 'Préparer',
  scheduled_at: '2026-12-16T10:00:00.000Z',
  calculated_scheduled_at: '2026-12-16T10:00:00.000Z',
  target_meal_at: targetMealAt,
  source_meal_item_uuid: 'item-1',
  recipe_uuid: 'recipe-1',
  recipe_title: 'Bœuf bourguignon',
  recipe_version: 2,
  target_slot_code: 'lunch',
  source_constraint_key: 'constraint-1',
  kind: 'start',
  provenance: 'automatic',
  status: 'todo',
  manual_override: false,
  ...overrides,
})

const project = (tasks: PreparationTask[], sameMealThresholdMinutes?: number) => (
  projectPreparationTasksToMealSlots({
    tasks,
    slotDates: ['2026-12-15', '2026-12-16'],
    slotCodes: ['lunch', 'dinner'],
    mealSlotTimes: { lunch: '12:00', dinner: '20:00' },
    timezone: 'Europe/Paris',
    sameMealThresholdMinutes,
  })
)

test('hides the steps of an occurrence starting exactly 90 minutes before service', () => {
  assert.equal(SAME_MEAL_PREPARATION_THRESHOLD_MINUTES, 90)

  const task = preparationTask({ uuid: 'mushrooms', scheduled_at: '2026-12-16T09:30:00.000Z' })
  const placements = project([task])

  assert.equal(placements.size, 0)
})

test('projects longer preparations onto the latest preceding visible meal', () => {
  const marinade = preparationTask({
    uuid: 'marinade',
    label: 'Laisser reposer — faire mariner',
    scheduled_at: '2026-12-15T19:30:00.000Z',
    calculated_scheduled_at: '2026-12-15T19:30:00.000Z',
  })
  const cooking = preparationTask({
    uuid: 'cooking',
    label: 'Lancer la cuisson — cuire la viande',
    scheduled_at: '2026-12-16T07:30:00.000Z',
    calculated_scheduled_at: '2026-12-16T07:30:00.000Z',
  })
  const mushrooms = preparationTask({
    uuid: 'mushrooms',
    label: 'Lancer la cuisson — ajouter les champignons',
  })

  const placements = project([cooking, mushrooms, marinade])

  assert.deepEqual(
    placements.get('2026-12-15:dinner')?.map(({ task, kind }) => [task.uuid, kind]),
    [
      ['marinade', 'previous_meal'],
      ['cooking', 'previous_meal'],
    ],
  )
  assert.equal(placements.get('2026-12-16:lunch'), undefined)
})

test('allows the centralized threshold to be replaced by a future tenant preference', () => {
  const task = preparationTask({
    uuid: 'seventy-five-minutes',
    scheduled_at: '2026-12-16T09:45:00.000Z',
    calculated_scheduled_at: '2026-12-16T09:45:00.000Z',
  })

  assert.equal(project([task]).size, 0)
  assert.equal(project([task], 60).get('2026-12-15:dinner')?.[0]?.kind, 'previous_meal')
})

test('uses the target meal duration even when another meal has a different duration', () => {
  const task = preparationTask({ uuid: 'seventy-five', scheduled_at: '2026-12-16T09:45:00.000Z' })
  const options = { tasks: [task], slotDates: ['2026-12-15', '2026-12-16'], slotCodes: ['lunch', 'dinner'], timezone: 'Europe/Paris' }
  assert.equal(projectPreparationTasksToMealSlots({ ...options, mealSlotPreparationMinutes: { lunch: 90, dinner: 30 } }).size, 0)
  assert.equal(projectPreparationTasksToMealSlots({ ...options, mealSlotPreparationMinutes: { lunch: 30, dinner: 120 } }).get('2026-12-15:dinner')?.[0]?.task.uuid, 'seventy-five')
})

test('does not let a long preparation reveal steps of another occurrence of the same recipe', () => {
  const long = preparationTask({ uuid: 'long', source_meal_item_uuid: 'item-long', scheduled_at: '2026-12-15T19:30:00.000Z' })
  const short = preparationTask({ uuid: 'short', source_meal_item_uuid: 'item-short' })
  const placements = project([long, short])
  assert.equal(placements.get('2026-12-16:lunch'), undefined)
  assert.equal(placements.get('2026-12-15:dinner')?.[0]?.task.uuid, 'long')
})

test('omits cancelled tasks and tasks without a preceding visible meal', () => {
  const cancelled = preparationTask({ uuid: 'cancelled', status: 'cancelled' })
  const outside = preparationTask({
    uuid: 'outside',
    scheduled_at: '2026-12-14T08:00:00.000Z',
    calculated_scheduled_at: '2026-12-14T08:00:00.000Z',
  })

  assert.equal(project([cancelled, outside]).size, 0)
})

test('never reuses the target meal for a preparation beyond the threshold', () => {
  const lateTarget = preparationTask({
    uuid: 'late-target',
    scheduled_at: '2026-12-16T19:29:00.000Z',
    calculated_scheduled_at: '2026-12-16T19:29:00.000Z',
    target_meal_at: '2026-12-16T21:00:00.000Z',
    target_slot_code: 'dinner',
  })

  const placements = project([lateTarget])

  assert.equal(placements.get('2026-12-16:dinner'), undefined)
  assert.equal(placements.get('2026-12-16:lunch')?.[0]?.kind, 'previous_meal')
})

test('places a manual deadline after service on the next meal, never on the target meal', () => {
  const task = preparationTask({
    uuid: 'after-service',
    scheduled_at: '2026-12-16T12:00:00.000Z',
    calculated_scheduled_at: '2026-12-16T10:00:00.000Z',
    manual_override: true,
  })
  const placements = project([task])
  assert.equal(placements.get('2026-12-16:lunch'), undefined)
  assert.deepEqual(placements.get('2026-12-16:dinner')?.map(({ task: item, kind }) => [item.uuid, kind]), [
    ['after-service', 'following_meal'],
  ])
})

test('does not pin a deadline after service to a previous meal when no later slot is visible', () => {
  const task = preparationTask({ uuid: 'after-service', scheduled_at: '2026-12-16T20:00:00.000Z', manual_override: true })
  assert.equal(project([task]).size, 0)
})

test('does not pin a task after the visible period onto its final meal', () => {
  const future = preparationTask({
    uuid: 'future',
    scheduled_at: '2026-12-18T08:00:00.000Z',
    calculated_scheduled_at: '2026-12-18T08:00:00.000Z',
    target_meal_at: '2026-12-18T11:00:00.000Z',
  })

  assert.equal(project([future]).size, 0)
})
