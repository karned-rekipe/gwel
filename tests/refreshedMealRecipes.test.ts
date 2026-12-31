import assert from 'node:assert/strict'
import test from 'node:test'
import { containsRefreshedRecipes, refreshMealRecipes } from '../src/utils/refreshedMealRecipes.ts'
import type { MealItemRef, MealPlanRead } from '../src/types/mealPlan.ts'

const ref: MealItemRef = { slot_date: '2026-12-31', slot_code: 'dinner', item_uuid: 'ice' }
const plan = {
  slots: [
    { date: '2026-12-31', slot_code: 'dinner', items: [
      { uuid: 'ice', item_type: 'recipe', recipe_uuid: 'recipe-ice', recipe_snapshot: { title: 'Glace' } },
      { uuid: 'note', item_type: 'note', recipe_uuid: null, recipe_snapshot: null },
    ] },
  ],
} as unknown as MealPlanRead

test('confirms the selected recipe in the correct meal', () => {
  assert.equal(containsRefreshedRecipes(plan, [ref]), true)
  assert.equal(containsRefreshedRecipes(plan, [{ ...ref, slot_date: '2027-01-01' }]), false)
  assert.equal(containsRefreshedRecipes(plan, [{ ...ref, slot_code: 'lunch' }]), false)
})

test('does not report success for missing items, notes or an absent response', () => {
  assert.equal(containsRefreshedRecipes(plan, [{ ...ref, item_uuid: 'removed' }]), false)
  assert.equal(containsRefreshedRecipes(plan, [{ ...ref, item_uuid: 'note' }]), false)
  assert.equal(containsRefreshedRecipes(null, [ref]), false)
  assert.equal(containsRefreshedRecipes(plan, []), false)
})

test('records the new version before reloading the projected calendar', async () => {
  const events: string[] = []
  const updated = { payload: { status: 'success' as const, data: plan }, etag: 'v2' }
  const projected = { payload: { status: 'success' as const, data: plan }, etag: 'v2-calendar' }
  const result = await refreshMealRecipes(
    [ref],
    async () => { events.push('write'); return updated },
    (etag) => { events.push(etag) },
    async () => { events.push('read'); return projected },
  )
  assert.equal(result, projected)
  assert.deepEqual(events, ['write', 'v2', 'read'])
})

test('reports a completed write when the subsequent calendar read fails', async () => {
  const versions: string[] = []
  await assert.rejects(refreshMealRecipes(
    [ref],
    async () => ({ payload: { status: 'success', data: plan }, etag: 'v2' }),
    (etag) => versions.push(etag),
    async () => { throw new Error('network') },
  ), /recette a été actualisée.*planning n’a pas pu être rechargé/i)
  assert.deepEqual(versions, ['v2'])
})

test('does not report a no-op response as success or reload the calendar', async () => {
  let reloaded = false
  let version = ''
  await assert.rejects(refreshMealRecipes(
    [{ ...ref, item_uuid: 'removed' }],
    async () => ({ payload: { status: 'success', data: plan }, etag: 'v2' }),
    (etag) => { version = etag },
    async () => { reloaded = true; return { payload: { status: 'success', data: plan }, etag: 'v2' } },
  ), /pas pu être retrouvée/)
  assert.equal(version, 'v2')
  assert.equal(reloaded, false)
})
