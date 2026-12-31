import assert from 'node:assert/strict'
import test from 'node:test'
import { isPreparationForUpcomingMeal, preparationDelay } from '../src/components/planning/preparationTaskVisibility.ts'
import type { PreparationTask } from '../src/types/mealPlan.ts'

const now = Date.parse('2026-12-30T12:00:00Z')
const task = (overrides: Partial<PreparationTask> = {}): PreparationTask => ({
  uuid: 'task', meal_plan_uuid: 'plan', label: 'Préparer',
  scheduled_at: '2026-12-30T10:45:00Z', calculated_scheduled_at: '2026-12-30T10:45:00Z',
  target_meal_at: '2026-12-30T15:00:00+01:00', kind: 'start', provenance: 'manual',
  status: 'todo', manual_override: false, ...overrides,
})

test('only keeps non-cancelled tasks for future meals, including completed tasks', () => {
  assert.equal(isPreparationForUpcomingMeal(task(), now), true)
  assert.equal(isPreparationForUpcomingMeal(task({ status: 'completed' }), now), true)
  assert.equal(isPreparationForUpcomingMeal(task({ status: 'cancelled' }), now), false)
  for (const status of ['todo', 'completed'] as const) {
    assert.equal(isPreparationForUpcomingMeal(task({ status, target_meal_at: '2026-12-30T13:00:00+01:00' }), now), false)
    assert.equal(isPreparationForUpcomingMeal(task({ status, target_meal_at: '2026-12-29T13:00:00+01:00' }), now), false)
  }
  assert.equal(isPreparationForUpcomingMeal(task({ target_meal_at: 'invalid' }), now), true)
})

test('reports only overdue pending deadlines, based on the actual adjusted time', () => {
  assert.equal(preparationDelay(task(), now), '1 h 15 min')
  assert.equal(preparationDelay(task({ scheduled_at: '2026-12-30T11:59:59Z' }), now), '1 min')
  assert.equal(preparationDelay(task({ scheduled_at: '2026-12-29T10:00:00Z' }), now), '1 j 2 h')
  assert.equal(preparationDelay(task({ scheduled_at: '2026-12-30T12:00:00Z' }), now), null)
  assert.equal(preparationDelay(task({ status: 'completed' }), now), null)
  assert.equal(preparationDelay(task({ scheduled_at: 'invalid' }), now), null)
})
