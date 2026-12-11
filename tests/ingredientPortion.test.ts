import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  ingredientPlanningPortion,
  ingredientPortionInputValue,
  ingredientPortionLabel,
  parseIngredientPortionInput,
} from '../src/utils/ingredientPortion.ts'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('parses a strictly positive French decimal quantity per person', () => {
  assert.deepEqual(parseIngredientPortionInput('0,25'), { value: 0.25, error: null })
  assert.deepEqual(parseIngredientPortionInput(' 1.5 '), { value: 1.5, error: null })
  assert.deepEqual(parseIngredientPortionInput(''), { value: null, error: null })

  for (const invalid of ['0', '-0,25', 'poulet', '0x10', '1,2,3']) {
    const result = parseIngredientPortionInput(invalid)
    assert.equal(result.value, null)
    assert.match(result.error ?? '', /strictement positive/i)
  }
})

test('round-trips an existing ingredient portion without losing its decimal value', () => {
  const input = ingredientPortionInputValue(0.25)

  assert.equal(input, '0,25')
  assert.equal(parseIngredientPortionInput(input).value, 0.25)
  assert.equal(
    ingredientPortionLabel(0.25, 'pièce'),
    '0,25 pièce/personne = 1 pièce pour 4 personnes',
  )
})

test('copies the catalogue portion exactly into a planned ingredient', () => {
  const portion = ingredientPlanningPortion({
    quantity: 0.25,
    unit: 'kg',
    unit_profile: { reference_unit: 'g', default_recipe_unit: 'g' },
  })

  assert.deepEqual(portion, { quantity: 0.25, unit: 'kg' })
  assert.equal((portion?.quantity ?? 0) * 8, 2)
})

test('never substitutes one when the catalogue portion is absent or invalid', () => {
  assert.equal(ingredientPlanningPortion({ quantity: null, unit: 'pièce' }), null)
  assert.equal(ingredientPlanningPortion({ quantity: 0, unit: 'pièce' }), null)
})

test('wires the portion through both ingredient forms, the detail and planning', async () => {
  const [list, editor, detail, mealSlot, catalogQueries, catalogStore] = await Promise.all([
    source('../src/views/IngredientListView.vue'),
    source('../src/components/ingredients/IngredientProfileEditor.vue'),
    source('../src/components/ingredients/IngredientDetailPanel.vue'),
    source('../src/components/planning/MealSlotCell.vue'),
    source('../src/composables/useCatalogQueries.ts'),
    source('../src/stores/ingredientCatalogStore.ts'),
  ])

  assert.match(list, /form\.quantity = ingredientPortionInputValue\(ingredient\.quantity\)/)
  assert.match(list, /quantity: formPortion\.value\.value/)
  assert.match(editor, /form\.quantityPerPerson = ingredientPortionInputValue\(ingredient\.quantity\)/)
  assert.match(editor, /form\.portionUnit = ingredient\.unit \?\? ''/)
  assert.match(editor, /form\.recipeUnit = ingredient\.unit_profile\.default_recipe_unit \?\? ''/)
  assert.match(editor, /quantity: portionResult\.value\.value/)
  assert.match(editor, /unit: form\.portionUnit\.trim\(\) \|\| null/)
  assert.doesNotMatch(editor, /default_recipe_unit \?\? ingredient\.unit/)
  assert.match(detail, /Quantité par personne/)
  assert.match(detail, /Conditionnements d’achat/)
  assert.match(mealSlot, /ingredientPlanningPortion\(ingredientToAdd\)/)
  assert.match(mealSlot, /ingredientCatalog\.ingredients\.find/)
  assert.match(mealSlot, /ingredient_quantity: portion\.quantity/)
  assert.doesNotMatch(mealSlot, /ingredient_quantity:\s*1/)
  assert.match(catalogQueries, /ingredientCatalog\.synchronizeIngredient\(ingredient\)/)
  assert.match(catalogStore, /ingredients\.value = replaceEntityByUuid\(ingredients\.value, ingredient\)/)
})
