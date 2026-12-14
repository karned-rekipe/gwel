<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import IngredientPicker from '@/components/planning/IngredientPicker.vue'
import RecipePicker from '@/components/planning/RecipePicker.vue'
import { resolveMealSlotDefinitions } from '@/components/planning/mealSlotDefinitions'
import { memberMealRoutineService } from '@/services/memberMealRoutineService'
import { useMealPlanStore } from '@/stores/mealPlanStore'
import type { HouseholdMember } from '@/types/householdMember'
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type MemberMealRoutine,
  type MemberMealRoutinePayload,
  type MemberRoutineIngredientPayload,
  type MemberRoutineSourceType,
} from '@/types/memberMealRoutine'
import type { Ingredient, Recipe } from '@/types/recipe'
import type { MealSlotDefinition } from '@/types/tenantPreferences'
import { isoDateFromDate } from '@/utils/localDate'

const props = defineProps<{
  member: HouseholdMember
  mealSlots: MealSlotDefinition[]
}>()

const emit = defineEmits<{ close: []; changed: [] }>()

interface RoutineIngredientDraft {
  ingredient_uuid: string
  name: string
  quantity: string | number
  unit: string
}

type PickerMode = 'recipe' | 'ingredient' | null

const routines = ref<MemberMealRoutine[]>([])
const loading = ref(false)
const saving = ref(false)
const busyRoutineUuid = ref<string | null>(null)
const error = ref<string | null>(null)
const formOpen = ref(false)
const editing = ref<MemberMealRoutine | null>(null)
const pickerMode = ref<PickerMode>(null)
const ingredientPickerIndex = ref<number | null>(null)
const selectedRecipeName = ref('')
const sheetRef = ref<HTMLElement | null>(null)
const addButtonRef = ref<HTMLButtonElement | null>(null)
const everyPresence = ref(true)
const mealPlanStore = useMealPlanStore()
const returnFocusElement = document.activeElement instanceof HTMLElement ? document.activeElement : null

const availableMealSlots = computed(() => resolveMealSlotDefinitions(props.mealSlots, []))
const defaultSlotCode = computed(() => availableMealSlots.value[0]?.code ?? 'lunch')
const form = reactive({
  label: '',
  active: true,
  slot_code: '',
  days_of_week: [] as DayOfWeek[],
  valid_from: isoDateFromDate(new Date()),
  valid_to: '',
  repetitions: 1,
  source_type: 'recipe' as MemberRoutineSourceType,
  recipe_uuid: '',
  recipe_servings_per_repetition: 1,
  ingredients: [] as RoutineIngredientDraft[],
})
const selectedIngredientUuid = computed(() => {
  if (ingredientPickerIndex.value === null) return ''
  return form.ingredients[ingredientPickerIndex.value]?.ingredient_uuid ?? ''
})

const mealSlotLabel = (code: string): string => (
  availableMealSlots.value.find((slot) => slot.code === code)?.label ?? code
)

const sourceLabel = (routine: MemberMealRoutine): string => {
  if (routine.source_type === 'recipe') return routine.recipe_snapshot?.title ?? 'Recette'
  if (routine.ingredients.length === 1) return routine.ingredients[0]?.name ?? '1 ingrédient'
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

const emptyIngredient = (): RoutineIngredientDraft => ({
  ingredient_uuid: '',
  name: '',
  quantity: '',
  unit: '',
})

const closePicker = (): void => {
  pickerMode.value = null
  ingredientPickerIndex.value = null
}

const resetForm = (): void => {
  editing.value = null
  selectedRecipeName.value = ''
  form.label = ''
  form.active = true
  form.slot_code = defaultSlotCode.value
  form.days_of_week = []
  everyPresence.value = true
  form.valid_from = isoDateFromDate(new Date())
  form.valid_to = ''
  form.repetitions = 1
  form.source_type = 'recipe'
  form.recipe_uuid = ''
  form.recipe_servings_per_repetition = 1
  form.ingredients = []
  closePicker()
}

const openCreate = (): void => {
  if (loading.value) return
  resetForm()
  error.value = null
  formOpen.value = true
}

const openEdit = (routine: MemberMealRoutine): void => {
  editing.value = routine
  selectedRecipeName.value = routine.recipe_snapshot?.title ?? ''
  form.label = routine.label
  form.active = routine.active
  form.slot_code = routine.slot_code
  form.days_of_week = [...routine.days_of_week]
  everyPresence.value = routine.days_of_week.length === 0
  form.valid_from = routine.valid_from ?? ''
  form.valid_to = routine.valid_to ?? ''
  form.repetitions = routine.repetitions
  form.source_type = routine.source_type
  form.recipe_uuid = routine.recipe_uuid ?? ''
  form.recipe_servings_per_repetition = routine.recipe_servings_per_repetition
  form.ingredients = routine.ingredients.map((ingredient) => ({
    ingredient_uuid: ingredient.ingredient_uuid,
    name: ingredient.name ?? 'Ingrédient',
    quantity: ingredient.quantity?.toString() ?? '',
    unit: ingredient.unit ?? '',
  }))
  formOpen.value = true
  error.value = null
  closePicker()
}

const closeForm = (force = false): void => {
  if (saving.value && !force) return
  formOpen.value = false
  editing.value = null
  error.value = null
  closePicker()
}

const openRecipePicker = (): void => {
  pickerMode.value = 'recipe'
  ingredientPickerIndex.value = null
}

const openIngredientPicker = (index?: number): void => {
  const targetIndex = index ?? form.ingredients.length
  ingredientPickerIndex.value = targetIndex
  pickerMode.value = 'ingredient'
}

const chooseRecipe = (recipe: Recipe): void => {
  form.recipe_uuid = recipe.uuid
  selectedRecipeName.value = recipe.name
  closePicker()
}

const chooseIngredient = (ingredient: Ingredient): void => {
  if (ingredientPickerIndex.value === null) return
  const index = ingredientPickerIndex.value
  const draft = form.ingredients[index] ?? emptyIngredient()
  const ingredientChanged = Boolean(draft.ingredient_uuid && draft.ingredient_uuid !== ingredient.uuid)
  const defaultUnit = ingredient.unit_profile.default_recipe_unit ?? ingredient.unit ?? ''
  if (ingredientChanged) draft.quantity = ''
  draft.ingredient_uuid = ingredient.uuid
  draft.name = ingredient.name
  if (ingredientChanged || !draft.unit) draft.unit = defaultUnit
  if (!form.ingredients[index]) form.ingredients.splice(index, 0, draft)
  closePicker()
}

const ingredientPayload = (draft: RoutineIngredientDraft): MemberRoutineIngredientPayload => {
  const quantity = String(draft.quantity).trim()
  return {
    ingredient_uuid: draft.ingredient_uuid,
    quantity: quantity ? Number(quantity) : null,
    unit: draft.unit.trim() || null,
  }
}

const payloadFromForm = (): MemberMealRoutinePayload => ({
  member_id: props.member.uuid,
  label: form.label.trim(),
  active: form.active,
  slot_code: form.slot_code,
  days_of_week: everyPresence.value ? [] : [...form.days_of_week],
  valid_from: form.valid_from || null,
  valid_to: form.valid_to || null,
  repetitions: Number(form.repetitions),
  source_type: form.source_type,
  recipe_uuid: form.source_type === 'recipe' ? form.recipe_uuid : null,
  recipe_servings_per_repetition: form.source_type === 'recipe'
    ? Number(form.recipe_servings_per_repetition)
    : 1,
  ingredients: form.source_type === 'ingredients'
    ? form.ingredients.filter((ingredient) => ingredient.ingredient_uuid).map(ingredientPayload)
    : [],
})

const validateForm = (): string | null => {
  if (!form.label.trim()) return 'Le nom de l’habitude est obligatoire.'
  if (!everyPresence.value && !form.days_of_week.length) return 'Choisis au moins un jour.'
  if (form.source_type === 'recipe' && !form.recipe_uuid) return 'Choisis une recette.'
  if (form.source_type === 'ingredients' && !form.ingredients.some((item) => item.ingredient_uuid)) {
    return 'Ajoute au moins un ingrédient.'
  }
  if (
    form.source_type === 'ingredients'
    && form.ingredients.some((item) => {
      const rawQuantity = String(item.quantity).trim()
      if (!rawQuantity) return false
      const quantity = Number(rawQuantity)
      return !Number.isFinite(quantity) || quantity <= 0
    })
  ) {
    return 'Les quantités doivent être positives.'
  }
  return null
}

const upsertRoutine = (savedRoutine: MemberMealRoutine): void => {
  const existingIndex = routines.value.findIndex((routine) => routine.uuid === savedRoutine.uuid)
  if (existingIndex < 0) {
    routines.value = [savedRoutine, ...routines.value]
    return
  }
  routines.value = routines.value.map((routine, index) => (
    index === existingIndex ? savedRoutine : routine
  ))
}

const notifyChanged = (): void => {
  mealPlanStore.notifyPlanningChanged()
  emit('changed')
}

const focusAfterMutation = (routineUuid?: string): void => {
  void nextTick(() => {
    const routineAction = routineUuid
      ? sheetRef.value?.querySelector<HTMLElement>(
          `[data-routine-uuid="${routineUuid}"] button:not(:disabled)`,
        )
      : null
    const firstRoutineAction = sheetRef.value?.querySelector<HTMLElement>(
      '[data-routine-uuid] button:not(:disabled)',
    )
    ;(routineAction ?? firstRoutineAction ?? addButtonRef.value ?? sheetRef.value)?.focus()
  })
}

const save = async (): Promise<void> => {
  error.value = validateForm()
  if (error.value) return
  saving.value = true
  try {
    const payload = payloadFromForm()
    const savedRoutine = editing.value
      ? await memberMealRoutineService.update(editing.value, payload)
      : await memberMealRoutineService.create(payload)
    upsertRoutine(savedRoutine)
    closeForm(true)
    notifyChanged()
    focusAfterMutation(savedRoutine.uuid)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Enregistrement impossible.'
  } finally {
    saving.value = false
  }
}

const remove = async (routine: MemberMealRoutine): Promise<void> => {
  if (!window.confirm(`Supprimer l’habitude « ${routine.label} » ?`)) return
  error.value = null
  busyRoutineUuid.value = routine.uuid
  try {
    await memberMealRoutineService.remove(routine)
    routines.value = routines.value.filter((candidate) => candidate.uuid !== routine.uuid)
    notifyChanged()
    focusAfterMutation()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Suppression impossible.'
  } finally {
    busyRoutineUuid.value = null
  }
}

const restoreOccurrence = async (routine: MemberMealRoutine, occurrenceDate: string): Promise<void> => {
  error.value = null
  busyRoutineUuid.value = routine.uuid
  try {
    const restoredRoutine = await memberMealRoutineService.restoreOccurrence(routine, occurrenceDate)
    upsertRoutine(restoredRoutine)
    notifyChanged()
    focusAfterMutation(restoredRoutine.uuid)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Restauration impossible.'
  } finally {
    busyRoutineUuid.value = null
  }
}

const toggleDay = (day: DayOfWeek): void => {
  everyPresence.value = false
  form.days_of_week = form.days_of_week.includes(day)
    ? form.days_of_week.filter((candidate) => candidate !== day)
    : [...form.days_of_week, day]
}

const selectEveryPresence = (): void => {
  everyPresence.value = true
  form.days_of_week = []
}

const selectFixedDays = (): void => {
  everyPresence.value = false
}

const routineFrequencyLabel = (routine: MemberMealRoutine): string => {
  if (!routine.days_of_week.length) return `À chaque présence · ${routine.repetitions} fois par jour`
  return `Jusqu’à ${routine.days_of_week.length * routine.repetitions} fois/semaine`
}

const requestClose = (): void => {
  if (saving.value || busyRoutineUuid.value) return
  emit('close')
}

const removeIngredient = (index: number): void => {
  form.ingredients.splice(index, 1)
}

const focusableElements = (): HTMLElement[] => {
  if (!sheetRef.value) return []
  return Array.from(sheetRef.value.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
  )).filter((element) => element.offsetParent !== null)
}

const handleSheetKeydown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    requestClose()
    return
  }
  if (event.key !== 'Tab') return
  const focusable = focusableElements()
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) {
    event.preventDefault()
    sheetRef.value?.focus()
    return
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

const focusSheetStart = (): void => {
  void nextTick(() => {
    const first = focusableElements()[0]
    if (first) first.focus()
    else sheetRef.value?.focus()
  })
}

watch([pickerMode, formOpen], focusSheetStart)

onMounted(() => {
  resetForm()
  void loadRoutines()
  focusSheetStart()
})

onBeforeUnmount(() => {
  returnFocusElement?.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="routine-sheet__backdrop" @click.self="requestClose">
      <section
        ref="sheetRef"
        class="routine-sheet"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :aria-label="`Habitudes de consommation de ${member.name}`"
        @keydown="handleSheetKeydown"
      >
        <header class="routine-sheet__header">
          <button
            v-if="pickerMode"
            type="button"
            class="routine-sheet__back"
            aria-label="Revenir au formulaire"
            @click="closePicker"
          >
            ←
          </button>
          <span v-else class="routine-sheet__header-spacer" aria-hidden="true" />
          <div>
            <span class="routine-sheet__eyebrow">{{ member.name }}</span>
            <h2>
              <template v-if="pickerMode === 'recipe'">Choisir une recette</template>
              <template v-else-if="pickerMode === 'ingredient'">Choisir un ingrédient</template>
              <template v-else>Habitudes de consommation</template>
            </h2>
            <p v-if="!pickerMode && !formOpen">
              Les habitudes de {{ member.name }} sont ajoutées automatiquement au planning et aux courses.
            </p>
          </div>
          <button
            type="button"
            class="routine-sheet__close"
            :disabled="saving || Boolean(busyRoutineUuid)"
            :aria-label="`Fermer les habitudes de ${member.name}`"
            @click="requestClose"
          >
            ×
          </button>
        </header>

        <div v-if="pickerMode" class="routine-sheet__picker">
          <RecipePicker
            v-if="pickerMode === 'recipe'"
            :disabled="saving"
            button-label="Choisir"
            @select="chooseRecipe"
          />
          <IngredientPicker
            v-else
            :model-value="selectedIngredientUuid"
            :disabled="saving"
            @select="chooseIngredient"
          />
        </div>

        <div v-else-if="formOpen" class="routine-sheet__body">
          <form class="routine-form" @submit.prevent="save">
            <div class="routine-form__heading">
              <div>
                <span class="routine-sheet__eyebrow">Configuration</span>
                <h3>{{ editing ? 'Modifier l’habitude' : 'Nouvelle habitude' }}</h3>
              </div>
              <label class="routine-form__active">
                <input v-model="form.active" type="checkbox" /> Active
              </label>
            </div>

            <label class="routine-form__field">
              <span>Nom de l’habitude</span>
              <input v-model="form.label" type="text" maxlength="160" placeholder="Cappuccino du matin" required />
            </label>

            <div class="routine-form__columns">
              <label class="routine-form__field">
                <span>Moment</span>
                <select v-model="form.slot_code" required>
                  <option v-for="slot in availableMealSlots" :key="slot.code" :value="slot.code">{{ slot.label }}</option>
                </select>
              </label>
              <label class="routine-form__field">
                <span>Nombre de fois par jour</span>
                <input v-model.number="form.repetitions" type="number" min="1" max="99" required />
              </label>
            </div>

            <fieldset class="routine-form__section">
              <legend>Jours concernés</legend>
              <div class="routine-form__schedule-mode">
                <label :class="{ 'is-selected': everyPresence }">
                  <input
                    type="radio"
                    name="routine-schedule-mode"
                    :checked="everyPresence"
                    @change="selectEveryPresence"
                  />
                  À chaque présence
                </label>
                <label :class="{ 'is-selected': !everyPresence }">
                  <input
                    type="radio"
                    name="routine-schedule-mode"
                    :checked="!everyPresence"
                    @change="selectFixedDays"
                  />
                  Certains jours
                </label>
              </div>
              <div class="routine-form__days">
                <label
                  v-for="day in DAYS_OF_WEEK"
                  :key="day.value"
                  :class="{ 'is-selected': form.days_of_week.includes(day.value) }"
                >
                  <input
                    type="checkbox"
                    :disabled="everyPresence"
                    :checked="form.days_of_week.includes(day.value)"
                    @change="toggleDay(day.value)"
                  />
                  {{ day.label }}
                </label>
              </div>
            </fieldset>

            <div class="routine-form__columns">
              <label class="routine-form__field"><span>À partir du</span><input v-model="form.valid_from" type="date" /></label>
              <label class="routine-form__field">
                <span>Jusqu’au <small>(facultatif)</small></span>
                <input v-model="form.valid_to" type="date" :min="form.valid_from || undefined" />
              </label>
            </div>

            <fieldset class="routine-form__section">
              <legend>Ce qu’il faut ajouter aux courses</legend>
              <div class="routine-form__source-types">
                <label :class="{ 'is-selected': form.source_type === 'recipe' }">
                  <input v-model="form.source_type" type="radio" value="recipe" />
                  <strong>Une recette</strong>
                  <span>Tous ses ingrédients seront ajoutés.</span>
                </label>
                <label :class="{ 'is-selected': form.source_type === 'ingredients' }">
                  <input v-model="form.source_type" type="radio" value="ingredients" />
                  <strong>Des ingrédients</strong>
                  <span>Choisis exactement les produits habituels.</span>
                </label>
              </div>

              <div v-if="form.source_type === 'recipe'" class="routine-form__selection">
                <div v-if="form.recipe_uuid" class="routine-form__selected">
                  <div><span>Recette sélectionnée</span><strong>{{ selectedRecipeName || 'Recette sélectionnée' }}</strong></div>
                  <button type="button" @click="openRecipePicker">Changer</button>
                </div>
                <button v-else type="button" class="routine-form__choose" @click="openRecipePicker">
                  <span aria-hidden="true">＋</span> Choisir une recette
                </button>
                <label class="routine-form__field">
                  <span>Portions par répétition</span>
                  <input v-model.number="form.recipe_servings_per_repetition" type="number" min="1" max="99" required />
                </label>
              </div>

              <div v-else class="routine-form__ingredients">
                <article
                  v-for="(ingredient, index) in form.ingredients"
                  :key="`${ingredient.ingredient_uuid}-${index}`"
                  class="routine-form__ingredient"
                >
                  <div class="routine-form__ingredient-name">
                    <span>Ingrédient</span>
                    <strong>{{ ingredient.name || 'À choisir' }}</strong>
                    <button type="button" @click="openIngredientPicker(index)">
                      {{ ingredient.ingredient_uuid ? 'Changer' : 'Choisir' }}
                    </button>
                  </div>
                  <label class="routine-form__field">
                    <span>Quantité <small>(facultative)</small></span>
                    <input v-model="ingredient.quantity" type="number" step="any" placeholder="Ex. 250" />
                  </label>
                  <label class="routine-form__field">
                    <span>Unité</span>
                    <input v-model="ingredient.unit" type="text" maxlength="80" placeholder="g, ml, pièce…" />
                  </label>
                  <button
                    type="button"
                    class="routine-form__remove"
                    aria-label="Retirer cet ingrédient"
                    @click="removeIngredient(index)"
                  >×</button>
                </article>
                <p class="routine-sheet__hint">Une quantité absente ne sera jamais estimée et restera « à vérifier ».</p>
                <button type="button" class="routine-form__choose" @click="openIngredientPicker()">
                  <span aria-hidden="true">＋</span> Choisir un ingrédient
                </button>
              </div>
            </fieldset>

            <p v-if="error" class="routine-sheet__error" role="alert">{{ error }}</p>
            <footer class="routine-form__actions">
              <button type="button" :disabled="saving" @click="closeForm()">Annuler</button>
              <button type="submit" class="routine-sheet__primary" :disabled="saving">
                {{ saving ? 'Enregistrement…' : 'Enregistrer l’habitude' }}
              </button>
            </footer>
          </form>
        </div>

        <div v-else class="routine-sheet__body">
          <p v-if="loading" class="routine-sheet__state">Chargement des habitudes…</p>
          <p v-else-if="error" class="routine-sheet__error" role="alert">{{ error }}</p>

          <ul v-if="routines.length" class="routine-sheet__list">
            <li v-for="routine in routines" :key="routine.uuid" :data-routine-uuid="routine.uuid">
              <div class="routine-sheet__routine-main">
                <div class="routine-sheet__routine-title">
                  <strong>{{ routine.label }}</strong>
                  <span v-if="!routine.active" class="routine-sheet__inactive">Inactive</span>
                </div>
                <span>
                  {{ mealSlotLabel(routine.slot_code) }} · {{ sourceLabel(routine) }} ·
                  {{ routineFrequencyLabel(routine) }}
                </span>
                <div v-if="routine.exceptions.length" class="routine-sheet__exceptions">
                  <span>Occurrences ignorées</span>
                  <button
                    v-for="exception in routine.exceptions"
                    :key="exception.uuid"
                    type="button"
                    :disabled="busyRoutineUuid === routine.uuid"
                    :title="`Réactiver l’occurrence du ${exception.occurrence_date}`"
                    @click="restoreOccurrence(routine, exception.occurrence_date)"
                  >{{ exception.occurrence_date }} · réactiver</button>
                </div>
              </div>
              <div class="routine-sheet__routine-actions">
                <button type="button" :disabled="busyRoutineUuid === routine.uuid" @click="openEdit(routine)">Modifier</button>
                <button type="button" class="routine-sheet__danger" :disabled="busyRoutineUuid === routine.uuid" @click="remove(routine)">Supprimer</button>
              </div>
            </li>
          </ul>

          <div v-else-if="!loading" class="routine-sheet__empty">
            <span aria-hidden="true">↻</span>
            <h3>Aucune habitude enregistrée</h3>
            <p>Ajoute ce que {{ member.name }} consomme régulièrement pour ne plus le planifier à la main.</p>
          </div>

          <button
            ref="addButtonRef"
            type="button"
            class="routine-sheet__primary routine-sheet__add"
            :disabled="loading || Boolean(busyRoutineUuid)"
            @click="openCreate"
          >
            ＋ Nouvelle habitude
          </button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.routine-sheet__backdrop {
  position: fixed;
  z-index: 260;
  inset: 0;
  display: grid;
  place-items: center;
  padding: clamp(12px, 3vw, 36px);
  background: var(--color-overlay);
  backdrop-filter: blur(3px);
}

.routine-sheet {
  width: min(940px, 100%);
  max-height: min(900px, calc(100dvh - 24px));
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 22px;
  background: var(--color-surface);
  box-shadow: var(--shadow-xl);
}

.routine-sheet__header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: clamp(18px, 3vw, 28px);
  border-bottom: 1px solid var(--color-border);
  background: color-mix(in srgb, var(--color-surface-muted) 46%, var(--color-surface));
}

.routine-sheet__header > div { min-width: 0; }
.routine-sheet__header h2,
.routine-sheet__header p,
.routine-form__heading h3,
.routine-sheet__empty h3,
.routine-sheet__empty p { margin: 0; }
.routine-sheet__header h2 { margin-top: 2px; font-size: clamp(1.25rem, 3vw, 1.65rem); }
.routine-sheet__header p { max-width: 650px; margin-top: 5px; color: var(--color-text-secondary); font-size: 0.88rem; line-height: 1.45; }
.routine-sheet__eyebrow { color: var(--color-primary); font-size: 0.72rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }

.routine-sheet__back,
.routine-sheet__close {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  font-size: 1.25rem;
  cursor: pointer;
}
.routine-sheet__header-spacer { width: 38px; height: 38px; }

.routine-sheet__body,
.routine-sheet__picker { min-height: 0; overflow-y: auto; padding: clamp(18px, 3vw, 30px); }
.routine-sheet__body { display: grid; align-content: start; gap: 18px; }
.routine-sheet__picker { display: grid; }

.routine-sheet__list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.routine-sheet__list li {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface-muted) 28%, var(--color-surface));
}

.routine-sheet__routine-main,
.routine-sheet__routine-title,
.routine-sheet__routine-actions,
.routine-sheet__exceptions { min-width: 0; display: flex; gap: 8px; align-items: center; }
.routine-sheet__routine-main { align-items: flex-start; flex-direction: column; }
.routine-sheet__routine-main > span { color: var(--color-text-secondary); font-size: 0.83rem; }

.routine-sheet__routine-actions button,
.routine-sheet__exceptions button,
.routine-form button,
.routine-form__actions > button {
  min-height: 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 7px 10px;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}
.routine-sheet__exceptions { flex-wrap: wrap; color: var(--color-text-secondary); font-size: 0.75rem; }
.routine-sheet__exceptions button { min-height: 28px; padding: 3px 7px; font-size: 0.72rem; }
.routine-sheet__inactive { border-radius: var(--radius-full); padding: 3px 8px; background: var(--color-surface-muted); color: var(--color-text-secondary); font-size: 0.7rem; font-weight: 750; }
.routine-sheet__danger { color: var(--color-danger) !important; }
.routine-sheet__primary { border-color: var(--color-primary) !important; background: var(--color-primary) !important; color: white !important; }
.routine-sheet__add { min-height: 44px; justify-self: start; border: 0; border-radius: var(--radius-md); padding: 10px 16px; font: inherit; font-weight: 800; cursor: pointer; }

.routine-sheet__empty {
  display: grid;
  justify-items: center;
  gap: 7px;
  padding: clamp(32px, 8vw, 72px) 20px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  text-align: center;
}
.routine-sheet__empty > span { width: 52px; height: 52px; display: grid; place-items: center; border-radius: var(--radius-full); background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)); color: var(--color-primary); font-size: 1.65rem; }
.routine-sheet__empty h3 { color: var(--color-text-primary); }
.routine-sheet__empty p { max-width: 470px; font-size: 0.88rem; }
.routine-sheet__state,
.routine-sheet__hint,
.routine-sheet__error { margin: 0; font-size: 0.82rem; }
.routine-sheet__state,
.routine-sheet__hint { color: var(--color-text-secondary); }
.routine-sheet__error { padding: 10px 12px; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--color-danger) 8%, var(--color-surface)); color: var(--color-danger); font-weight: 700; }

.routine-form { display: grid; gap: 18px; }
.routine-form__heading,
.routine-form__columns,
.routine-form__actions { display: flex; gap: 14px; align-items: center; }
.routine-form__heading,
.routine-form__actions { justify-content: space-between; }
.routine-form__heading h3 { margin-top: 2px; font-size: 1.15rem; }
.routine-form__active { display: inline-flex; gap: 7px; align-items: center; font-size: 0.84rem; font-weight: 750; }
.routine-form__field { min-width: 0; flex: 1; display: grid; gap: 6px; }
.routine-form__field > span,
.routine-form__section > legend,
.routine-form__ingredient-name > span { color: var(--color-text-secondary); font-size: 0.78rem; font-weight: 700; }
.routine-form__field small { font-weight: 500; }
.routine-form input,
.routine-form select { width: 100%; min-width: 0; min-height: 42px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 8px 10px; background: var(--color-surface); color: var(--color-text-primary); font: inherit; }
.routine-form input[type='checkbox'],
.routine-form input[type='radio'] { width: auto; min-height: auto; }

.routine-form__section { display: grid; gap: 12px; margin: 0; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 14px; }
.routine-form__days { display: grid; grid-template-columns: repeat(7, minmax(54px, 1fr)); gap: 7px; }
.routine-form__days label { min-height: 40px; display: grid; place-items: center; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-surface); color: var(--color-text-secondary); font-size: 0.8rem; font-weight: 750; cursor: pointer; }
.routine-form__days input { position: absolute; opacity: 0; pointer-events: none; }
.routine-form__days label.is-selected { border-color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface)); color: var(--color-primary); }
.routine-form__days label:has(input:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.routine-form__days label:has(input:disabled) { opacity: 0.45; cursor: not-allowed; }

.routine-form__schedule-mode { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.routine-form__schedule-mode label { display: inline-flex; gap: 7px; align-items: center; min-height: 38px; padding: 7px 11px; border: 1px solid var(--color-border); border-radius: var(--radius-full); cursor: pointer; }
.routine-form__schedule-mode label.is-selected { border-color: var(--color-primary); background: var(--color-accent-soft); color: var(--color-primary-dark); }

.routine-form__source-types { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.routine-form__source-types label { min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; align-items: start; padding: 13px; border: 1px solid var(--color-border); border-radius: var(--radius-md); cursor: pointer; }
.routine-form__source-types input { grid-row: 1 / 3; margin-top: 3px; }
.routine-form__source-types span { color: var(--color-text-secondary); font-size: 0.76rem; }
.routine-form__source-types label.is-selected { border-color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 7%, var(--color-surface)); }

.routine-form__selection,
.routine-form__ingredients { display: grid; gap: 10px; }
.routine-form__selection { grid-template-columns: minmax(0, 1fr) minmax(150px, 0.32fr); align-items: end; }
.routine-form__selected { min-height: 58px; display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--color-primary) 38%, var(--color-border)); border-radius: var(--radius-md); background: color-mix(in srgb, var(--color-primary) 6%, var(--color-surface)); }
.routine-form__selected > div { min-width: 0; display: grid; gap: 2px; }
.routine-form__selected span { color: var(--color-text-secondary); font-size: 0.7rem; }
.routine-form__selected strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.routine-form__choose { min-height: 48px !important; justify-self: start; border-style: dashed !important; color: var(--color-primary) !important; }

.routine-form__ingredient { min-width: 0; display: grid; grid-template-columns: minmax(180px, 1.4fr) minmax(110px, 0.6fr) minmax(110px, 0.6fr) auto; gap: 8px; align-items: end; padding: 11px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); }
.routine-form__ingredient-name { min-width: 0; display: grid; gap: 4px; }
.routine-form__ingredient-name strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.routine-form__ingredient-name button { min-height: 28px; justify-self: start; padding: 3px 7px; color: var(--color-primary); }
.routine-form__remove { width: 38px; height: 42px; padding: 0 !important; color: var(--color-danger) !important; font-size: 1.1rem !important; }
.routine-form__actions { position: sticky; bottom: -30px; margin: 4px -30px -30px; padding: 14px 30px; border-top: 1px solid var(--color-border); background: color-mix(in srgb, var(--color-surface) 94%, transparent); backdrop-filter: blur(8px); }
.routine-form__actions > button { min-height: 42px; padding-inline: 15px; }
button:disabled { cursor: wait; opacity: 0.62; }

@media (max-width: 720px) {
  .routine-sheet__backdrop { place-items: end center; padding: 0; }
  .routine-sheet { max-height: 96dvh; border-radius: 20px 20px 0 0; }
  .routine-sheet__header,
  .routine-sheet__body,
  .routine-sheet__picker { padding: 16px; }
  .routine-sheet__list li,
  .routine-form__ingredient { grid-template-columns: 1fr; }
  .routine-sheet__routine-actions { justify-content: flex-end; }
  .routine-form__columns { align-items: stretch; flex-direction: column; }
  .routine-form__days { grid-template-columns: repeat(4, minmax(54px, 1fr)); }
  .routine-form__source-types,
  .routine-form__selection { grid-template-columns: 1fr; }
  .routine-form__remove { width: 100%; }
  .routine-form__actions { bottom: -16px; margin: 4px -16px -16px; padding: 12px 16px; }
}
</style>
