import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { collectPlanIngredientNames } from '../src/components/planning/shoppingProjection.ts'
import { weeklyRoutineRepetitions } from '../src/types/memberMealRoutine.ts'
import type { MealPlanRead } from '../src/types/mealPlan.ts'

test('computes the deterministic weekly repetition estimate', () => {
  assert.equal(weeklyRoutineRepetitions({
    active: true,
    days_of_week: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
    repetitions: 3,
  }), 21)
  assert.equal(weeklyRoutineRepetitions({
    active: false,
    days_of_week: ['monday'],
    repetitions: 3,
  }), 0)
})

test('keeps generated occurrences visual and free of inline actions', async () => {
  const cell = await readFile(new URL('../src/components/planning/MealSlotCell.vue', import.meta.url), 'utf8')

  assert.match(cell, /class="meal-slot__content"/)
  assert.match(cell, /ingredientNames\.join\(', '\)/)
  assert.match(cell, /<strong>\{\{ occurrence\.label \}\}<\/strong>/)
  assert.doesNotMatch(cell, /memberMealRoutineService/)
  assert.doesNotMatch(cell, /skipRoutineOccurrence/)
  assert.doesNotMatch(cell, />\s*Ignorer\s*</)
  assert.doesNotMatch(cell, />\s*Récurrence\s*</)
})

test('manages routines from the dedicated habits settings page', async () => {
  const habits = await readFile(new URL('../src/views/planning/PlanningHabitsView.vue', import.meta.url), 'utf8')
  const people = await readFile(new URL('../src/views/planning/PlanningPeopleView.vue', import.meta.url), 'utf8')
  const panel = await readFile(new URL('../src/components/planning/MemberMealRoutinePanel.vue', import.meta.url), 'utf8')

  assert.match(habits, /v-if="selectedMember"/)
  assert.match(habits, /:key="selectedMember\.uuid"/)
  assert.match(habits, /Configurer les habitudes de/)
  assert.match(habits, /await Promise\.all/)
  assert.match(habits, /member\.member_type === 'resident'/)
  assert.match(habits, /member\.member_type === 'recurring_guest'/)
  assert.match(habits, /title: 'Membres du foyer'/)
  assert.match(habits, /title: 'Invités réguliers'/)
  assert.match(habits, /v-for="group in memberGroups"/)
  assert.match(habits, /v-for="member in group\.members"/)
  assert.doesNotMatch(people, /MemberMealRoutinePanel/)
  assert.doesNotMatch(people, /Gérer les habitudes/)
  assert.match(panel, /role="dialog"/)
  assert.match(panel, /<RecipePicker/)
  assert.match(panel, /<IngredientPicker/)
  assert.match(panel, /Une quantité absente ne sera jamais estimée et restera « à vérifier »/)
  assert.doesNotMatch(panel, /recipeService\.listEligibleRecipes/)
  assert.doesNotMatch(panel, /ingredientService\.getAll/)
  assert.doesNotMatch(panel, /<select v-model="form\.recipe_uuid"/)
  assert.match(panel, /String\(draft\.quantity\)\.trim\(\)/)
  assert.match(panel, /upsertRoutine\(savedRoutine\)/)
  assert.doesNotMatch(panel, /closeForm\(\)\s+await loadRoutines\(\)/)
  assert.match(panel, /resolveMealSlotDefinitions\(props\.mealSlots, \[\]\)/)
  assert.match(panel, /isoDateFromDate\(new Date\(\)\)/)
  assert.match(panel, /const ingredientChanged = Boolean/)
  assert.match(panel, /form\.source_type === 'ingredients'[\s\S]*?form\.ingredients\.some/)
  assert.match(panel, /:disabled="saving" @click="closeForm\(\)"/)
  assert.match(panel, /:disabled="loading \|\| Boolean\(busyRoutineUuid\)"[\s\S]*?@click="openCreate"/)
  assert.match(panel, /handleSheetKeydown/)
  assert.match(panel, /label:has\(input:focus-visible\)/)
  assert.match(panel, /À chaque présence/)
  assert.match(panel, /recipe_servings_per_repetition: form\.source_type === 'recipe'/)
  assert.match(panel, /notifyPlanningChanged\(\)/)
  assert.doesNotMatch(panel, /min="0\.01"/)
})

test('keeps the existing planning grid mounted while refreshing a routine', async () => {
  const detail = await readFile(new URL('../src/views/planning/PlanningDetailView.vue', import.meta.url), 'utf8')

  assert.match(detail, /const hasRequestedPlan = computed/)
  assert.match(detail, /store\.loading && !hasRequestedPlan/)
  assert.match(detail, /@routine-changed="loadPlan"/)
})

test('keeps routine mutations ordered and refreshes the active planning view', async () => {
  const [store, panel, service, people, list, daily, detail, mealPlannerService] = await Promise.all([
    readFile(new URL('../src/stores/mealPlanStore.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/planning/MemberMealRoutinePanel.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/services/memberMealRoutineService.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/planning/PlanningHabitsView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/planning/PlanningListView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/planning/DailyMenuView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/views/planning/PlanningDetailView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/services/mealPlannerService.ts', import.meta.url), 'utf8'),
  ])

  assert.match(store, /const serial = \+\+viewFetchSerial/)
  assert.match(store, /serial === viewFetchSerial/)
  assert.match(store, /currentOperationSerial/)
  assert.match(store, /stateSerial === currentStateSerial/)
  assert.match(store, /replaceCurrent\(stateSerial/)
  assert.match(store, /enqueueCurrentRequest\(\(\) => mealPlannerService\.get/)
  assert.match(store, /enqueueCurrentRequest\(\(\) => \{[\s\S]*?mealPlannerService\.patch/)
  assert.match(store, /enqueueCurrentRequest\(async \(\) => \{\s+const previous/)
  assert.doesNotMatch(store, /calendarMutationSerial/)
  assert.match(store, /planningRevision/)
  assert.match(store, /freshnessRevision/)
  assert.match(store, /mealPlannerService\.calendar\(params, \{ fresh \}\)/)
  assert.match(store, /mealPlannerService\.get\(uuid, \{ fresh \}\)/)
  assert.match(mealPlannerService, /'Cache-Control': 'no-cache'/)
  assert.match(panel, /requestClose/)
  assert.match(panel, /focusAfterMutation/)
  assert.match(panel, /busyRoutineUuid === routine\.uuid/)
  assert.match(service, /current\.payload\.slot_code !== occurrenceSlotCode/)
  assert.match(people, /preferencesStore\.fetchPreferences\(\)/)
  for (const view of [list, daily, detail]) {
    assert.match(view, /watch\(\(\) => store\.planningRevision/)
  }
  assert.match(detail, /const serial = \+\+projectionFetchSerial/)
  assert.match(detail, /serial === projectionFetchSerial/)
})

test('shows routine provenance and warnings even when source plans are unavailable', async () => {
  const [shopping, projection] = await Promise.all([
    readFile(new URL('../src/views/ShoppingView.vue', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/planning/ShoppingProjectionPanel.vue', import.meta.url), 'utf8'),
  ])

  assert.match(shopping, /factor: line\.unit_quantity !== null/)
  assert.match(shopping, /warning\.member_id \?\? 'member'/)
  assert.match(shopping, /v-if="sourceDetailsError"/)
  assert.match(shopping, /v-if="selectedSourceBreakdown\.length"/)
  assert.match(projection, /Alertes de projection/)
  assert.match(projection, /candidate\.source_type === 'member_routine'/)
  assert.match(projection, /ingredientLabel\(warning\.ingredient_uuid\)/)
})

test('collects ingredient names from routine and recipe snapshots for projection warnings', () => {
  const plan = {
    slots: [{
      items: [{
        ingredient_uuid: 'manual-ingredient',
        ingredient_name: 'Carotte',
        recipe_snapshot: {
          ingredients: [{ ingredient_uuid: 'meal-recipe-ingredient', name: 'Poireau' }],
        },
      }],
      routine_occurrences: [{
        ingredients: [{ ingredient_uuid: 'routine-ingredient', name: 'Lait' }],
        recipe_snapshot: {
          ingredients: [{ ingredient_uuid: 'routine-recipe-ingredient', name: 'Cacao' }],
        },
      }],
    }],
  } as unknown as MealPlanRead

  assert.deepEqual(collectPlanIngredientNames(plan), {
    'manual-ingredient': 'Carotte',
    'meal-recipe-ingredient': 'Poireau',
    'routine-ingredient': 'Lait',
    'routine-recipe-ingredient': 'Cacao',
  })
})
