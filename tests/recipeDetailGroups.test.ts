import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  buildRecipeDetailGroups,
  getMainRecipeItems,
} from '../src/components/organisms/recipeDetailGroups.ts'
import type { RecipeComponent, RecipeIngredient } from '../src/types/recipe.ts'

const ingredient = (
  name: string,
  componentUuid: string | null = null,
): RecipeIngredient => ({
  ingredient_uuid: `ingredient-${name}`,
  name,
  quantity: 1,
  unit: 'pièce',
  season_months: {},
  component_uuid: componentUuid,
})

const component = (uuid: string, label: string, rank: number): RecipeComponent => ({
  uuid,
  recipe_uuid: `recipe-${uuid}`,
  label,
  rank,
  servings_multiplier: 1,
  ingredients: [ingredient(`ingredient-${label}`, uuid)],
  equipment: [],
  steps: [],
})

test('separates the main recipe from ordered sub-recipes', () => {
  const main = ingredient('principal')
  const projected = ingredient('projection', 'component-b')
  const components = [
    component('component-b', 'Sous-recette B', 2),
    component('component-a', 'Sous-recette A', 1),
  ]

  const groups = buildRecipeDetailGroups(
    getMainRecipeItems([main, projected]),
    components,
    (item) => item.ingredients,
  )

  assert.deepEqual(groups.map((group) => group.label), [
    'Recette principale',
    'Sous-recette A',
    'Sous-recette B',
  ])
  assert.deepEqual(groups[0]?.items.map((item) => item.name), ['principal'])
  assert.deepEqual(groups[1]?.items.map((item) => item.name), ['ingredient-Sous-recette A'])
})

test('keeps a direct unlabelled list for recipes without sub-recipes', () => {
  const groups = buildRecipeDetailGroups([ingredient('simple')], [], (item) => item.ingredients)

  assert.equal(groups.length, 1)
  assert.equal(groups[0]?.label, null)
  assert.equal(groups[0]?.items[0]?.name, 'simple')
})

test('renders grouped ingredients, equipment and steps without a duplicate sub-recipe section', async () => {
  const source = await readFile(
    new URL('../src/components/organisms/RecipeDetail.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /v-for="group in ingredientGroups"/)
  assert.match(source, /v-for="group in equipmentGroups"/)
  assert.match(source, /v-for="group in stepGroups"/)
  assert.doesNotMatch(source, />Sous-recettes</)
})
