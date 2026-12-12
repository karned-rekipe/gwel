import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { formatFrenchDecimal } from '../src/utils/numberFormat.ts'


const shoppingView = () => readFile(new URL('../src/views/ShoppingView.vue', import.meta.url), 'utf8')


test('starts a new shopping list on the current day only', async () => {
  const view = await shoppingView()

  assert.match(view, /const today = isoDateFromDate\(new Date\(\)\)/)
  assert.match(view, /dateStart: today,\s+dateEnd: today/)
})


test('keeps the shopping execution screen focused and responsive', async () => {
  const view = await shoppingView()

  assert.doesNotMatch(view, /Ajout ingrédient/)
  assert.doesNotMatch(view, /addManualItem/)
  assert.match(view, /<ScreenWakeLockButton show-label/)
  assert.match(view, /@media \(max-width: 960px\)/)
  assert.match(view, /@media \(max-width: 430px\)/)
  assert.match(view, /min-height: 58px/)
})


test('lets the active-list controls scroll away on mobile', async () => {
  const view = await shoppingView()

  assert.match(view, /@media \(max-width: 960px\)[\s\S]*?\.shopping-page__list-header \{\s+position: static;/)
  assert.doesNotMatch(view, /\.shopping-page__list-header \{\s+position: sticky;/)
})


test('uses the concise shopping wording requested for mobile', async () => {
  const view = await shoppingView()

  assert.match(view, /<h1>Listes des courses<\/h1>/)
  assert.doesNotMatch(view, />Courses<\/p>/)
  assert.doesNotMatch(view, /Tout ce qu’il faut/)
  assert.match(view, /Fournisseur non défini/)
  assert.doesNotMatch(view, /Aucun secondaire/)
  assert.doesNotMatch(view, /shopping-line__supplier/)
})


test('removes unnecessary decimal zeros while preserving useful decimals', () => {
  assert.equal(formatFrenchDecimal(50), '50')
  assert.equal(formatFrenchDecimal(10), '10')
  assert.equal(formatFrenchDecimal(0.5), '0,5')
  assert.equal(formatFrenchDecimal(7.54), '7,5')
})

test('shows member routine provenance and review warnings', async () => {
  const view = await shoppingView()

  assert.match(view, /line\.source_type === 'member_routine'/)
  assert.match(view, /line\.routine_label \|\| 'Habitude du foyer'/)
  assert.match(view, /householdMembersStore\.members\.find/)
  assert.match(view, /memberName \?\? line\.member_id/)
  assert.match(view, /missing_quantity/)
  assert.match(view, /missing_unit/)
  assert.match(view, /<span role="columnheader">Source<\/span>/)
})
