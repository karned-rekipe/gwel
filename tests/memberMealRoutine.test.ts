import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { weeklyRoutineRepetitions } from '../src/types/memberMealRoutine.ts'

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

test('keeps generated occurrences explicit and locally skippable', async () => {
  const cell = await readFile(new URL('../src/components/planning/MealSlotCell.vue', import.meta.url), 'utf8')

  assert.match(cell, /Automatique/)
  assert.match(cell, /skipOccurrence\(occurrence\.routine_uuid, occurrence\.occurrence_date\)/)
  assert.match(cell, /@click\.stop="skipRoutineOccurrence\(occurrence\)"/)
  assert.match(cell, /class="meal-slot__content"/)
  assert.match(cell, /@keydown\.enter\.stop/)
  assert.match(cell, /@keydown\.space\.stop/)
})

test('manages routines from each household member card', async () => {
  const people = await readFile(new URL('../src/views/planning/PlanningPeopleView.vue', import.meta.url), 'utf8')
  const memberCard = await readFile(new URL('../src/components/planning/HouseholdMemberCard.vue', import.meta.url), 'utf8')
  const panel = await readFile(new URL('../src/components/planning/MemberMealRoutinePanel.vue', import.meta.url), 'utf8')

  assert.match(people, /v-if="routineMember"/)
  assert.match(memberCard, /emit\('routines', member\)/)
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
  assert.match(panel, /:disabled="saving" @click="closeForm"/)
  assert.match(panel, /:disabled="loading"[\s\S]*?@click="openCreate"/)
  assert.match(panel, /handleSheetKeydown/)
  assert.match(panel, /label:has\(input:focus-visible\)/)
})

test('keeps the existing planning grid mounted while refreshing a routine', async () => {
  const detail = await readFile(new URL('../src/views/planning/PlanningDetailView.vue', import.meta.url), 'utf8')

  assert.match(detail, /const hasRequestedPlan = computed/)
  assert.match(detail, /store\.loading && !hasRequestedPlan/)
  assert.match(detail, /@routine-changed="loadPlan"/)
})
