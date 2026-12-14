import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  buildEquipmentPreparationGroups,
  buildProjectedPreparationGroups,
  flattenPreparationGroups,
} from '../src/components/planning/mealPreparationGroups.ts'
import type {
  RecipeComponent,
  RecipeEquipment,
  RecipeStep,
} from '../src/types/recipe.ts'

const equipment = (name: string): RecipeEquipment => ({
  equipment_uuid: `equipment-${name}`,
  name,
  quantity: 1,
})

const step = (name: string, componentUuid: string | null = null): RecipeStep => ({
  uuid: `step-${name}`,
  name,
  rank: 1,
  secondary_images: [],
  component_uuid: componentUuid,
})

const component = (
  uuid: string,
  label: string,
  rank: number,
  componentEquipment: RecipeEquipment[] = [],
): RecipeComponent => ({
  uuid,
  recipe_uuid: `recipe-${uuid}`,
  label,
  rank,
  servings_multiplier: 1,
  ingredients: [],
  equipment: componentEquipment,
  steps: [],
})

test('groups projected lines while retaining their original global indexes', () => {
  const components = [
    component('component-b', 'Sous-recette B', 2),
    component('component-a', 'Sous-recette A', 1),
  ]
  const groups = buildProjectedPreparationGroups([
    step('a-1', 'component-a'),
    step('b-1', 'component-b'),
    step('a-2', 'component-a'),
  ], components)

  assert.deepEqual(groups.map((group) => group.label), ['Sous-recette A', 'Sous-recette B'])
  assert.deepEqual(groups[0]?.items.map(({ sourceIndex }) => sourceIndex), [0, 2])
  assert.deepEqual(groups[1]?.items.map(({ sourceIndex }) => sourceIndex), [1])
  assert.deepEqual(
    flattenPreparationGroups(groups).map(({ item }) => item.name),
    ['a-1', 'a-2', 'b-1'],
  )
})

test('keeps main and orphan projected lines visible before sub-recipes', () => {
  const groups = buildProjectedPreparationGroups([
    step('principal'),
    step('orpheline', 'component-absent'),
    step('composant', 'component-a'),
  ], [component('component-a', 'Sous-recette A', 1)])

  assert.deepEqual(groups.map((group) => group.label), ['Recette principale', 'Sous-recette A'])
  assert.deepEqual(groups[0]?.items.map(({ item }) => item.name), ['principal', 'orpheline'])
})

test('appends sub-recipe equipment after existing equipment with stable indexes', () => {
  const groups = buildEquipmentPreparationGroups(
    [equipment('principal')],
    [
      component('component-b', 'Sous-recette B', 2, [equipment('b')]),
      component('component-a', 'Sous-recette A', 1, [equipment('a-1'), equipment('a-2')]),
    ],
  )

  assert.deepEqual(groups.map((group) => group.label), [
    'Recette principale',
    'Sous-recette A',
    'Sous-recette B',
  ])
  assert.deepEqual(
    flattenPreparationGroups(groups).map(({ item, sourceIndex }) => [item.name, sourceIndex]),
    [['principal', 0], ['a-1', 1], ['a-2', 2], ['b', 3]],
  )
})

test('keeps the existing checklist interaction pattern and source indexes', async () => {
  const source = await readFile(
    new URL('../src/components/planning/MealPreparationDetail.vue', import.meta.url),
    'utf8',
  )

  assert.match(source, /v-for="group in ingredientGroups"/)
  assert.match(source, /v-for="group in equipmentGroups"/)
  assert.match(source, /v-for="group in stepGroups"/)
  assert.match(source, /@pointerdown\.stop/)
  assert.match(source, /@click\.stop\.prevent="toggleCompleted/)
  assert.match(source, /entry\.sourceIndex/)
  assert.doesNotMatch(source, /@change=/)
})
