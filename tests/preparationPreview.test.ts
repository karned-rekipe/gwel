import assert from 'node:assert/strict'
import test from 'node:test'
import { anticipatedPreparationTasks, requiresPreparationReview } from '../src/components/planning/preparationPreview.ts'
import type { PreparationPreview, PreparationTask } from '../src/types/mealPlan.ts'

const serviceAt = '2027-01-03T11:00:00Z'
const task = (uuid: string, scheduled_at: string, status: PreparationTask['status'] = 'todo'): PreparationTask => ({
  uuid, scheduled_at, calculated_scheduled_at: scheduled_at, target_meal_at: serviceAt,
  meal_plan_uuid: 'plan', label: uuid, kind: 'start', provenance: 'automatic', status, manual_override: false,
})
const preview = (tasks: PreparationTask[], warnings: PreparationPreview['warnings'] = []): PreparationPreview => ({ service_at: serviceAt, tasks, warnings })

test('adds immediately when all preparations fit within the meal window', () => {
  assert.equal(requiresPreparationReview(preview([])), false)
  assert.equal(requiresPreparationReview(preview([task('boundary', '2027-01-03T09:30:00Z')])), false)
})

test('reviews only earlier steps when the preparation extends beyond the meal window', () => {
  const result = preview([task('early', '2027-01-03T09:29:00Z'), task('meal', '2027-01-03T10:00:00Z')])
  assert.equal(requiresPreparationReview(result), true)
  assert.deepEqual(anticipatedPreparationTasks(result).map((item) => item.uuid), ['early'])
  assert.equal(requiresPreparationReview(preview([task('cancelled', '2027-01-02T10:00:00Z', 'cancelled')])), false)
})

test('uses the selected meal preparation duration, including zero', () => {
  const result = preview([task('step', '2027-01-03T10:00:00Z')])
  assert.equal(requiresPreparationReview(result, 30), true)
  assert.equal(requiresPreparationReview(result, 60), false)
  assert.equal(requiresPreparationReview(result, 0), true)
})

test('keeps warnings and uncertain schedules for review', () => {
  const warning = { code: 'warning', message: 'Attention', meal_plan_uuid: 'plan', requires_confirmation: true }
  assert.equal(requiresPreparationReview(preview([], [warning])), true)
  assert.equal(requiresPreparationReview(preview([task('invalid', 'invalid')])), true)
  assert.equal(requiresPreparationReview(preview([task('after', '2027-01-03T11:01:00Z')])), true)
  assert.equal(requiresPreparationReview({ ...preview([]), service_at: 'invalid' }), true)
})
