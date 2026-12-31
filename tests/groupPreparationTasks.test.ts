import assert from 'node:assert/strict'
import test from 'node:test'
import { groupPreparationTasks } from '../src/components/planning/groupPreparationTasks.ts'
import type { PreparationTaskPlacement } from '../src/components/planning/preparationTaskPlacement.ts'

test('groups steps by recipe, preserves order and keeps unidentified recipes separate', () => {
  const placement = (uuid: string, recipe_uuid: string | null) => ({
    task: { uuid, recipe_uuid }, kind: 'previous_meal',
  }) as PreparationTaskPlacement
  const groups = groupPreparationTasks([
    placement('a', 'foie'), placement('b', 'sauce'), placement('c', 'foie'),
    placement('d', null), placement('e', null),
  ])
  assert.deepEqual(groups.map(group => group.map(entry => entry.task.uuid)), [['a', 'c'], ['b'], ['d'], ['e']])
})
