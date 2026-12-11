<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ingredientService } from '@/services/ingredientService'
import { memberMealRoutineService } from '@/services/memberMealRoutineService'
import { recipeService } from '@/services/recipeService'
import type { HouseholdMember } from '@/types/householdMember'
import {
  DAYS_OF_WEEK,
  weeklyRoutineRepetitions,
  type DayOfWeek,
  type MemberMealRoutine,
  type MemberMealRoutinePayload,
  type MemberRoutineIngredientPayload,
  type MemberRoutineSourceType,
} from '@/types/memberMealRoutine'
import type { Ingredient, Recipe } from '@/types/recipe'
import type { MealSlotDefinition } from '@/types/tenantPreferences'

const props = defineProps<{
  member: HouseholdMember
  mealSlots: MealSlotDefinition[]
}>()

interface RoutineIngredientDraft {
  ingredient_uuid: string
  quantity: string
  unit: string
}

const routines = ref<MemberMealRoutine[]>([])
const recipes = ref<Recipe[]>([])
const ingredients = ref<Ingredient[]>([])
const loading = ref(false)
const saving = ref(false)
const catalogLoading = ref(false)
const error = ref<string | null>(null)
const expanded = ref(false)
const formOpen = ref(false)
const editing = ref<MemberMealRoutine | null>(null)

const today = new Date().toISOString().slice(0, 10)
const defaultSlotCode = computed(() => props.mealSlots[0]?.code ?? 'breakfast')
const form = reactive({
  label: '',
  active: true,
  slot_code: '',
  days_of_week: [] as DayOfWeek[],
  valid_from: today,
  valid_to: '',
  repetitions: 1,
  source_type: 'recipe' as MemberRoutineSourceType,
  recipe_uuid: '',
  recipe_servings_per_repetition: 1,
  ingredients: [] as RoutineIngredientDraft[],
})

const mealSlotLabel = (code: string): string => (
  props.mealSlots.find((slot) => slot.code === code)?.label ?? code
)

const sourceLabel = (routine: MemberMealRoutine): string => {
  if (routine.source_type === 'recipe') {
    return routine.recipe_snapshot?.title ?? 'Recette'
  }
  if (routine.ingredients.length === 1) {
    return routine.ingredients[0]?.name ?? '1 ingrédient'
  }
  return `${routine.ingredients.length} ingrédients`
}

const loadRoutines = async (): Promise<void> => {
  loading.value = true
  error.value = null
  try {
    routines.value = await memberMealRoutineService.list(props.member.uuid)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Chargement des habitudes impossible.'
  } finally {
    loading.value = false
  }
}

const loadCatalogs = async (): Promise<void> => {
  if (recipes.value.length && ingredients.value.length) return
  catalogLoading.value = true
  try {
    const [recipePage, ingredientList] = await Promise.all([
      recipeService.listEligibleRecipes({ page: 1, page_size: 100 }),
      ingredientService.getAll(undefined, 100),
    ])
    recipes.value = recipePage.data
    ingredients.value = ingredientList
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Chargement du catalogue impossible.'
  } finally {
    catalogLoading.value = false
  }
}

const emptyIngredient = (): RoutineIngredientDraft => ({
  ingredient_uuid: '',
  quantity: '',
  unit: '',
})

const resetForm = (): void => {
  editing.value = null
  form.label = ''
  form.active = true
  form.slot_code = defaultSlotCode.value
  form.days_of_week = []
  form.valid_from = today
  form.valid_to = ''
  form.repetitions = 1
  form.source_type = 'recipe'
  form.recipe_uuid = ''
  form.recipe_servings_per_repetition = 1
  form.ingredients = [emptyIngredient()]
}

const openCreate = (): void => {
  resetForm()
  formOpen.value = true
  void loadCatalogs()
}

const openEdit = (routine: MemberMealRoutine): void => {
  editing.value = routine
  form.label = routine.label
  form.active = routine.active
  form.slot_code = routine.slot_code
  form.days_of_week = [...routine.days_of_week]
  form.valid_from = routine.valid_from ?? ''
  form.valid_to = routine.valid_to ?? ''
  form.repetitions = routine.repetitions
  form.source_type = routine.source_type
  form.recipe_uuid = routine.recipe_uuid ?? ''
  form.recipe_servings_per_repetition = routine.recipe_servings_per_repetition
  form.ingredients = routine.ingredients.map((ingredient) => ({
    ingredient_uuid: ingredient.ingredient_uuid,
    quantity: ingredient.quantity?.toString() ?? '',
    unit: ingredient.unit ?? '',
  }))
  if (!form.ingredients.length) form.ingredients = [emptyIngredient()]
  formOpen.value = true
  void loadCatalogs()
}

const closeForm = (): void => {
  formOpen.value = false
  editing.value = null
}

const ingredientPayload = (draft: RoutineIngredientDraft): MemberRoutineIngredientPayload => ({
  ingredient_uuid: draft.ingredient_uuid,
  quantity: draft.quantity.trim() ? Number(draft.quantity) : null,
  unit: draft.unit.trim() || null,
})

const payloadFromForm = (): MemberMealRoutinePayload => ({
  member_id: props.member.uuid,
  label: form.label.trim(),
  active: form.active,
  slot_code: form.slot_code,
  days_of_week: [...form.days_of_week],
  valid_from: form.valid_from || null,
  valid_to: form.valid_to || null,
  repetitions: Number(form.repetitions),
  source_type: form.source_type,
  recipe_uuid: form.source_type === 'recipe' ? form.recipe_uuid : null,
  recipe_servings_per_repetition: Number(form.recipe_servings_per_repetition),
  ingredients: form.source_type === 'ingredients'
    ? form.ingredients.filter((ingredient) => ingredient.ingredient_uuid).map(ingredientPayload)
    : [],
})

const validateForm = (): string | null => {
  if (!form.label.trim()) return 'Le nom de l’habitude est obligatoire.'
  if (!form.days_of_week.length) return 'Choisis au moins un jour.'
  if (form.source_type === 'recipe' && !form.recipe_uuid) return 'Choisis une recette.'
  if (form.source_type === 'ingredients' && !form.ingredients.some((item) => item.ingredient_uuid)) {
    return 'Ajoute au moins un ingrédient.'
  }
  if (form.ingredients.some((item) => item.quantity && Number(item.quantity) <= 0)) {
    return 'Les quantités doivent être positives.'
  }
  return null
}

const save = async (): Promise<void> => {
  error.value = validateForm()
  if (error.value) return
  saving.value = true
  try {
    const payload = payloadFromForm()
    if (editing.value) {
      await memberMealRoutineService.update(editing.value, payload)
    } else {
      await memberMealRoutineService.create(payload)
    }
    closeForm()
    await loadRoutines()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Enregistrement impossible.'
  } finally {
    saving.value = false
  }
}

const remove = async (routine: MemberMealRoutine): Promise<void> => {
  if (!window.confirm(`Supprimer l’habitude « ${routine.label} » ?`)) return
  error.value = null
  try {
    await memberMealRoutineService.remove(routine)
    await loadRoutines()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Suppression impossible.'
  }
}

const restoreOccurrence = async (routine: MemberMealRoutine, occurrenceDate: string): Promise<void> => {
  error.value = null
  try {
    await memberMealRoutineService.restoreOccurrence(routine, occurrenceDate)
    await loadRoutines()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Restauration impossible.'
  }
}

const toggleDay = (day: DayOfWeek): void => {
  form.days_of_week = form.days_of_week.includes(day)
    ? form.days_of_week.filter((candidate) => candidate !== day)
    : [...form.days_of_week, day]
}

const removeIngredient = (index: number): void => {
  form.ingredients.splice(index, 1)
  if (!form.ingredients.length) form.ingredients.push(emptyIngredient())
}

onMounted(() => {
  resetForm()
  void loadRoutines()
})
</script>

<template>
  <section class="routine-panel">
    <button
      type="button"
      class="routine-panel__toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span>Habitudes de consommation</span>
      <span class="routine-panel__count">{{ routines.length }}</span>
      <span aria-hidden="true">{{ expanded ? '⌃' : '⌄' }}</span>
    </button>

    <div v-if="expanded" class="routine-panel__content">
      <p v-if="loading" class="routine-panel__muted">Chargement…</p>
      <p v-if="error" class="routine-panel__error">{{ error }}</p>

      <ul v-if="routines.length" class="routine-panel__list">
        <li v-for="routine in routines" :key="routine.uuid">
          <div>
            <strong>{{ routine.label }}</strong>
            <span>
              {{ mealSlotLabel(routine.slot_code) }} · {{ sourceLabel(routine) }} ·
              {{ weeklyRoutineRepetitions(routine) }} fois/semaine
            </span>
            <span v-if="routine.exceptions.length" class="routine-panel__exceptions">
              Exceptions :
              <button
                v-for="exception in routine.exceptions"
                :key="exception.uuid"
                type="button"
                :title="`Réactiver l’occurrence du ${exception.occurrence_date}`"
                @click="restoreOccurrence(routine, exception.occurrence_date)"
              >
                {{ exception.occurrence_date }} · réactiver
              </button>
            </span>
          </div>
          <span v-if="!routine.active" class="routine-panel__inactive">Inactive</span>
          <button type="button" @click="openEdit(routine)">Modifier</button>
          <button type="button" class="routine-panel__danger" @click="remove(routine)">Supprimer</button>
        </li>
      </ul>
      <p v-else-if="!loading" class="routine-panel__muted">Aucune habitude enregistrée.</p>

      <button v-if="!formOpen" type="button" class="routine-panel__add" @click="openCreate">
        Ajouter une habitude
      </button>

      <form v-else class="routine-form" @submit.prevent="save">
        <header>
          <strong>{{ editing ? 'Modifier l’habitude' : 'Nouvelle habitude' }}</strong>
          <label><input v-model="form.active" type="checkbox" /> Active</label>
        </header>

        <label>
          Nom
          <input v-model="form.label" type="text" maxlength="160" placeholder="Cappuccino du matin" required />
        </label>

        <div class="routine-form__columns">
          <label>
            Moment
            <select v-model="form.slot_code" required>
              <option v-for="slot in mealSlots" :key="slot.code" :value="slot.code">{{ slot.label }}</option>
              <option v-if="!mealSlots.length" value="breakfast">Petit-déjeuner</option>
            </select>
          </label>
          <label>
            Répétitions par jour
            <input v-model.number="form.repetitions" type="number" min="1" max="99" required />
          </label>
        </div>

        <fieldset>
          <legend>Jours</legend>
          <div class="routine-form__days">
            <label v-for="day in DAYS_OF_WEEK" :key="day.value">
              <input
                type="checkbox"
                :checked="form.days_of_week.includes(day.value)"
                @change="toggleDay(day.value)"
              />
              {{ day.label }}
            </label>
          </div>
        </fieldset>

        <div class="routine-form__columns">
          <label>Du <input v-model="form.valid_from" type="date" /></label>
          <label>Au <input v-model="form.valid_to" type="date" :min="form.valid_from || undefined" /></label>
        </div>

        <fieldset>
          <legend>Source des courses</legend>
          <div class="routine-form__source-types">
            <label><input v-model="form.source_type" type="radio" value="recipe" /> Recette</label>
            <label><input v-model="form.source_type" type="radio" value="ingredients" /> Ingrédients</label>
          </div>

          <div v-if="form.source_type === 'recipe'" class="routine-form__columns">
            <label>
              Recette
              <select v-model="form.recipe_uuid" :disabled="catalogLoading" required>
                <option value="">Choisir…</option>
                <option v-for="recipe in recipes" :key="recipe.uuid" :value="recipe.uuid">{{ recipe.name }}</option>
              </select>
            </label>
            <label>
              Portions par répétition
              <input v-model.number="form.recipe_servings_per_repetition" type="number" min="1" max="99" required />
            </label>
          </div>

          <div v-else class="routine-form__ingredients">
            <div v-for="(ingredient, index) in form.ingredients" :key="index" class="routine-form__ingredient">
              <select v-model="ingredient.ingredient_uuid" :disabled="catalogLoading" required>
                <option value="">Ingrédient…</option>
                <option v-for="item in ingredients" :key="item.uuid" :value="item.uuid">{{ item.name }}</option>
              </select>
              <input v-model="ingredient.quantity" type="number" min="0.01" step="any" placeholder="Quantité (facultative)" />
              <input v-model="ingredient.unit" type="text" maxlength="80" placeholder="Unité" />
              <button type="button" aria-label="Retirer cet ingrédient" @click="removeIngredient(index)">×</button>
            </div>
            <p class="routine-panel__muted">Une quantité absente ne sera jamais estimée et restera « à vérifier ».</p>
            <button type="button" @click="form.ingredients.push(emptyIngredient())">Ajouter un ingrédient</button>
          </div>
        </fieldset>

        <div class="routine-form__actions">
          <button type="button" @click="closeForm">Annuler</button>
          <button type="submit" class="routine-panel__add" :disabled="saving || catalogLoading">
            {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.routine-panel {
  min-width: 0;
  border: 1px solid var(--color-border);
  border-top: 0;
  border-radius: 0 0 var(--radius-md) var(--radius-md);
  background: var(--color-surface);
}

.routine-panel__toggle {
  width: 100%;
  min-height: 38px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 8px;
  align-items: center;
  border: 0;
  padding: 8px 12px;
  background: var(--color-surface-muted);
  color: var(--color-text-secondary);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 720;
  text-align: left;
  cursor: pointer;
}

.routine-panel__count,
.routine-panel__inactive {
  border-radius: var(--radius-full);
  padding: 2px 7px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface));
  color: var(--color-primary);
  font-size: 0.72rem;
}

.routine-panel__content,
.routine-form,
.routine-panel__list {
  display: grid;
  gap: 10px;
}

.routine-panel__content {
  padding: 12px;
}

.routine-panel__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.routine-panel__list li {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto;
  gap: 7px;
  align-items: center;
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 9px;
}

.routine-panel__list li > div,
.routine-panel__list li > div span {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.routine-panel__list li > div span,
.routine-panel__muted {
  color: var(--color-text-secondary);
  font-size: 0.78rem;
}

.routine-panel__exceptions {
  display: flex !important;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px !important;
}

.routine-panel__exceptions button {
  min-height: 24px !important;
  padding: 2px 6px !important;
  font-size: 0.7rem !important;
}

.routine-panel__list button,
.routine-form button,
.routine-panel__add {
  min-height: 34px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 6px 9px;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  cursor: pointer;
}

.routine-panel__add {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: white;
}

.routine-panel__danger {
  color: var(--color-danger) !important;
}

.routine-panel__error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.82rem;
}

.routine-form {
  border-top: 1px solid var(--color-border);
  padding-top: 12px;
}

.routine-form header,
.routine-form__columns,
.routine-form__source-types,
.routine-form__days,
.routine-form__actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.routine-form header,
.routine-form__actions {
  justify-content: space-between;
}

.routine-form label,
.routine-form fieldset,
.routine-form__ingredients {
  display: grid;
  gap: 5px;
}

.routine-form label {
  min-width: 0;
  flex: 1;
  color: var(--color-text-secondary);
  font-size: 0.78rem;
}

.routine-form input,
.routine-form select {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 6px 8px;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
}

.routine-form fieldset {
  margin: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 9px;
}

.routine-form__days,
.routine-form__source-types {
  flex-wrap: wrap;
}

.routine-form__days label,
.routine-form__source-types label,
.routine-form header label {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
}

.routine-form__days input,
.routine-form__source-types input,
.routine-form header input {
  width: auto;
  min-height: auto;
}

.routine-form__ingredient {
  display: grid;
  grid-template-columns: minmax(140px, 2fr) minmax(90px, 1fr) minmax(80px, 1fr) auto;
  gap: 6px;
}

@media (max-width: 720px) {
  .routine-panel__list li,
  .routine-form__ingredient {
    grid-template-columns: 1fr;
  }

  .routine-form__columns {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
