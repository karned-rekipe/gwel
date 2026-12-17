import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('previews generated preparation tasks before confirming a recipe occurrence', async () => {
  const [cell, service] = await Promise.all([
    source('../src/components/planning/MealSlotCell.vue'),
    source('../src/services/mealPlannerService.ts'),
  ])

  assert.match(cell, /loadPreparationPreview/)
  assert.match(cell, /Aperçu des préparations/)
  assert.match(cell, /:disabled="previewLoading \|\| !preparationPreview"/)
  assert.match(cell, /@input="preparationPreview = null"/)
  assert.match(cell, /uuid: item\.uuid/)
  assert.match(cell, /service_time: pendingServiceTime\.value \|\| null/)
  assert.match(service, /\/preparation-tasks\/preview/)
})

test('exposes a responsive preparation timeline with provenance and reversible overrides', async () => {
  const [view, summary, app, daily, router] = await Promise.all([
    source('../src/views/planning/PreparationTasksView.vue'),
    source('../src/components/planning/PreparationTaskSummary.vue'),
    source('../src/App.vue'),
    source('../src/views/planning/DailyMenuView.vue'),
    source('../src/router/index.ts'),
  ])

  assert.match(view, /À préparer/)
  assert.match(view, /PreparationTaskSummary/)
  assert.match(summary, /props\.task\.recipe_title \|\| props\.task\.recipe_uuid/)
  assert.match(summary, /task\.label/)
  assert.match(view, /name: 'recipes-detail'/)
  assert.doesNotMatch(view, /targetSummary/)
  assert.match(view, /revert_to_calculated: true/)
  assert.match(view, /task\.meal_plan_uuid === updated\.meal_plan_uuid/)
  assert.match(view, /formatWarningMessage/)
  assert.match(view, /weekday: 'long'/)
  assert.match(view, /month: 'long'/)
  assert.doesNotMatch(view, /Planning de préparation/)
  assert.doesNotMatch(view, /Les échéances sont affichées/)
  assert.doesNotMatch(view, /Voir le planning/)
  assert.match(view, /@media \(max-width: 640px\)/)
  assert.doesNotMatch(app, /to="\/planning\/preparations"/)
  assert.match(daily, /name: 'planning-preparations'/)
  assert.match(daily, /pendingPreparationCount/)
  assert.match(router, /name: 'planning-preparations'/)
})

test('projects preparation information into the relevant planning meals', async () => {
  const [grid, cell, config] = await Promise.all([
    source('../src/components/planning/MealPlanWeekGrid.vue'),
    source('../src/components/planning/MealSlotCell.vue'),
    source('../src/config/preparationPlanning.ts'),
  ])

  assert.match(grid, /projectPreparationTasksToMealSlots/)
  assert.match(grid, /:preparation-tasks="preparationTasksFor\(day\.date, slotCode\)"/)
  assert.match(cell, /MealSlotPreparationTasks/)
  assert.match(cell, /À préparer/)
  assert.match(config, /SAME_MEAL_PREPARATION_THRESHOLD_MINUTES = 60/)
})

test('configures local meal times and the household IANA timezone', async () => {
  const preferences = await source('../src/views/planning/PlanningMealPreferencesView.vue')

  assert.match(preferences, /local_time: form\.mealSlotTimes\[code\]/)
  assert.match(preferences, /Fuseau horaire IANA du foyer/)
  assert.match(preferences, /timezone: form\.timezone\.trim\(\)/)
})
