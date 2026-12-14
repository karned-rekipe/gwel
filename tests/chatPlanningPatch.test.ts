import assert from 'node:assert/strict'
import test from 'node:test'

import type { MutationProposal } from '../src/types/chat.ts'
import { appliedPlanningPatchFrom } from '../src/utils/chatPlanningPatch.ts'

const proposal = (overrides: Partial<MutationProposal> = {}): MutationProposal => ({
  uuid: 'proposal-1',
  session_id: 'session-1',
  turn_id: 'turn-1',
  tenant_id: 'foyer-demo',
  user_id: 'local-user',
  tool: {
    name: 'planning_patch_meal_plan_slots',
    arguments: {
      uuid: 'plan-1',
      payload: {
        operations: [{
          op: 'add_item',
          slot_date: '2026-12-14',
          slot_code: 'lunch',
          item: {
            item_type: 'recipe',
            recipe_uuid: 'recipe-1',
            recipe_snapshot: {
              recipe_uuid: 'recipe-1',
              title: 'Salade César',
              servings_default: 4,
              ingredients: [],
              snapshot_taken_at: '2026-12-13T12:00:00Z',
            },
          },
        }],
      },
    },
  },
  target: {},
  before: null,
  after: null,
  warnings: [],
  expected_versions: { 'plan-1': 1 },
  before_digest: 'before',
  confirmation_digest: 'confirmation',
  status: 'applied',
  result: null,
  error_code: null,
  created_at: '2026-12-13T12:00:00Z',
  updated_at: '2026-12-13T12:00:00Z',
  expires_at: '2026-12-13T12:15:00Z',
  purge_at: '2026-12-14T12:00:00Z',
  ...overrides,
})

test('extracts an applied planning patch for immediate local rendering', () => {
  const patch = appliedPlanningPatchFrom(proposal())

  assert.equal(patch?.planUuid, 'plan-1')
  assert.equal(patch?.operations.length, 1)
  assert.equal(patch?.operations[0]?.op, 'add_item')
})

test('extracts a perpetual calendar patch using the reread calendar UUID', () => {
  const base = proposal()
  const patch = appliedPlanningPatchFrom(proposal({
    tool: {
      name: 'planning_patch_calendar',
      arguments: {
        payload: base.tool.arguments.payload,
      },
    },
    before: { uuid: 'calendar-1' },
  }))

  assert.equal(patch?.planUuid, 'calendar-1')
  assert.equal(patch?.operations[0]?.op, 'add_item')
})

test('ignores pending, unrelated, or malformed proposals', () => {
  assert.equal(appliedPlanningPatchFrom(proposal({ status: 'pending' })), null)
  assert.equal(appliedPlanningPatchFrom(proposal({
    tool: { name: 'recipe_patch_recipe', arguments: { uuid: 'recipe-1' } },
  })), null)
  assert.equal(appliedPlanningPatchFrom(proposal({
    tool: {
      name: 'planning_patch_meal_plan_slots',
      arguments: { uuid: 'plan-1', payload: { operations: [] } },
    },
  })), null)
})
