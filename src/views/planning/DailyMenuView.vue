<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import HouseholdMemberAvatarStack from '@/components/planning/HouseholdMemberAvatarStack.vue'
import MealSlotCell from '@/components/planning/MealSlotCell.vue'
import PlanningMembersRequired from '@/components/planning/PlanningMembersRequired.vue'
import { hasDailyMealContent } from '@/components/planning/dailyMealVisibility'
import { isPreparationForUpcomingMeal } from '@/components/planning/preparationTaskVisibility'
import { useCurrentTime } from '@/composables/useCurrentTime'
import { resolveMealSlotDefinitions } from '@/components/planning/mealSlotDefinitions'
import MealPreparationLayer from '@/components/planning/MealPreparationLayer.vue'
import {
  projectPreparationTasksToMealSlots,
  type PreparationTaskPlacement,
} from '@/components/planning/preparationTaskPlacement'
import { membersForIds } from '@/components/planning/memberDisplay'
import ResourceLayerDock from '@/components/resources/ResourceLayerDock.vue'
import { mealPlannerService, type MealCalendarParams } from '@/services/mealPlannerService'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import { useIngredientCatalogStore } from '@/stores/ingredientCatalogStore'
import { useMealPlanStore } from '@/stores/mealPlanStore'
import { useRecipeCatalogStore } from '@/stores/recipeCatalogStore'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type {
  MealPreparationOpenRequest,
  MealItemRef,
  MealSlot,
  PreparationTask,
  RecipePreparationProgress,
  SlotPatchOperation,
} from '@/types/mealPlan'
import { addDaysToIsoDate, isIsoDate, isoDateFromDate } from '@/utils/localDate'
import {
  closeResourceLayer,
  createResourceLayersState,
  minimizeResourceLayer,
  openResourceLayer,
  renameResourceLayer,
  restoreResourceLayer,
  type ResourceLayersState,
} from '@/utils/resourceLayers'

const route = useRoute()
const router = useRouter()
const store = useMealPlanStore()
const membersStore = useHouseholdMembersStore()
const ingredientCatalog = useIngredientCatalogStore()
const recipeCatalog = useRecipeCatalogStore()
const preferencesStore = useTenantPreferencesStore()
const actionError = ref<string | null>(null)
const membersLoaded = ref(false)
const ready = ref(false)
const pendingPreparations = ref<PreparationTask[]>([])
const now = useCurrentTime()
const pendingPreparationCount = computed(() => pendingPreparations.value.filter(
  (task) => isPreparationForUpcomingMeal(task, now.value),
).length)
const layers = ref<ResourceLayersState>(createResourceLayersState())
const preparationContexts = ref<Record<string, MealPreparationOpenRequest>>({})
const today = isoDateFromDate(new Date())

const dayFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const selectedDate = computed(() => {
  const value = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  return isIsoDate(value) ? value : today
})

const selectedDayLabel = computed(() => (
  dayFormatter.format(new Date(`${selectedDate.value}T12:00:00`))
))

const isToday = computed(() => selectedDate.value === today)
const previousDate = computed(() => addDaysToIsoDate(selectedDate.value, -1))
const nextDate = computed(() => addDaysToIsoDate(selectedDate.value, 1))
const calendarParams = computed<MealCalendarParams>(() => ({
  date_from: selectedDate.value,
  date_to: selectedDate.value,
}))

const mealLabels = computed<Record<string, string>>(() => Object.fromEntries(
  (preferencesStore.current?.meal_slots ?? []).map((slot) => [slot.code, slot.label]),
))

const availableMealSlots = computed(() => resolveMealSlotDefinitions(
  preferencesStore.current?.meal_slots ?? [],
  store.current?.slots ?? [],
  mealLabels.value,
))

const availableSlotRows = computed(() => availableMealSlots.value.map((slot) => ({
  slot_code: slot.code,
  label: slot.label,
})))

const mealSlotTimes = computed<Record<string, string>>(() => Object.fromEntries(
  availableMealSlots.value.map((slot) => [slot.code, (slot.local_time || '').slice(0, 5)]),
))

const mealSlotTimeFor = (slotCode: string): string | undefined => (
  availableMealSlots.value.find((slot) => slot.code === slotCode)?.local_time?.slice(0, 5)
)

const slotByCode = computed(() => new Map(
  (store.current?.slots ?? [])
    .filter((slot) => slot.date === selectedDate.value)
    .map((slot) => [slot.slot_code, slot] as const),
))

const preparationTasksBySlot = computed(() => projectPreparationTasksToMealSlots({
  tasks: store.current?.preparation_tasks ?? [],
  slotDates: [selectedDate.value],
  slotCodes: availableMealSlots.value.map((slot) => slot.code),
  mealSlotTimes: mealSlotTimes.value,
  mealSlotPreparationMinutes: Object.fromEntries((preferencesStore.current?.meal_slots ?? [])
    .filter((slot) => slot.preparation_minutes !== undefined)
    .map((slot) => [slot.code, slot.preparation_minutes!])),
  timezone: preferencesStore.current?.timezone || 'Europe/Paris',
}))

const preparationTasksFor = (slotCode: string): PreparationTaskPlacement[] => (
  preparationTasksBySlot.value.get(`${selectedDate.value}:${slotCode}`) ?? []
)

const visibleMealSlots = computed(() => availableMealSlots.value.filter((meal) => {
  return hasDailyMealContent(slotByCode.value.get(meal.code)) || preparationTasksFor(meal.code).length > 0
}))

const membersForMeal = (slotCode: string) => membersForIds(
  mealSlotFor(slotCode).member_ids ?? [],
  membersStore.members,
)

const mealSlotFor = (slotCode: string): MealSlot => slotByCode.value.get(slotCode) ?? {
  date: selectedDate.value,
  slot_code: slotCode,
  headcount: null,
  headcount_source: null,
  member_ids: [],
  items: [],
  routine_occurrences: [],
}

const loadCalendar = async (): Promise<void> => {
  actionError.value = null
  await store.fetchCalendar(calendarParams.value)
}

const loadPreparationCount = async (): Promise<void> => {
  try {
    pendingPreparations.value = await mealPlannerService.listPreparationTasks({ status: 'todo' })
  } catch {
    pendingPreparations.value = []
  }
}

watch(() => store.planningRevision, () => {
  if (membersLoaded.value && membersStore.members.length && !membersStore.error) {
    void loadCalendar()
    void loadPreparationCount()
  }
})

const applyPatch = async (operations: SlotPatchOperation[]): Promise<void> => {
  actionError.value = null
  try {
    await store.applyCalendarPatch(operations, calendarParams.value)
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Modification impossible.'
  }
}

const refreshRecipe = async (item: MealItemRef): Promise<void> => {
  await store.refreshSnapshots([item], calendarParams.value)
  await loadPreparationCount()
}

const preparationLayers = computed(() => layers.value.sessions.flatMap((session) => {
  const context = preparationContexts.value[session.uuid]
  if (!context) return []
  const liveItem = store.current?.slots
    .find((slot) => slot.date === context.slot_date && slot.slot_code === context.slot_code)
    ?.items.find((item) => item.uuid === context.item.uuid)
  return [{ session, context: { ...context, item: liveItem ?? context.item } }]
}))

const openRecipe = (request: MealPreparationOpenRequest): void => {
  preparationContexts.value = {
    ...preparationContexts.value,
    [request.item.uuid]: request,
  }
  layers.value = openResourceLayer(layers.value, {
    kind: 'recipe',
    uuid: request.item.uuid,
    name: request.name,
  })
}

const restoreLayer = (key: string): void => {
  layers.value = restoreResourceLayer(layers.value, key)
}

const minimizeLayer = (key: string): void => {
  layers.value = minimizeResourceLayer(layers.value, key)
}

const closeLayer = (key: string): void => {
  const session = layers.value.sessions.find((candidate) => candidate.key === key)
  layers.value = closeResourceLayer(layers.value, key)
  if (session) {
    const remaining = { ...preparationContexts.value }
    delete remaining[session.uuid]
    preparationContexts.value = remaining
  }
}

const renameLayer = (key: string, title: string): void => {
  layers.value = renameResourceLayer(layers.value, key, title)
}

const persistPreparation = (
  context: MealPreparationOpenRequest,
  progress: RecipePreparationProgress,
): void => {
  void applyPatch([{
    op: 'set_preparation_progress',
    slot_date: context.slot_date,
    slot_code: context.slot_code,
    item_uuid: context.item.uuid,
    preparation_progress: progress,
  }])
}

const showDate = (date: string): void => {
  void router.push({
    name: 'planning-today',
    query: date === today ? {} : { date },
  })
}

watch(selectedDate, () => {
  if (ready.value && membersStore.members.length && !membersStore.error) {
    void loadCalendar()
  }
})

onMounted(async () => {
  await membersStore.fetchMembers()
  membersLoaded.value = true
  if (!membersStore.members.length || membersStore.error) {
    ready.value = true
    return
  }

  await Promise.all([loadCalendar(), loadPreparationCount(), preferencesStore.fetchPreferences()])
  ingredientCatalog.warmup()
  recipeCatalog.warmup()
  ready.value = true
})
</script>

<template>
  <main class="daily-menu-page">
    <p v-if="store.error" class="daily-menu-page__error">{{ store.error }}</p>
    <p v-if="actionError" class="daily-menu-page__error">{{ actionError }}</p>
    <p v-if="membersStore.error" class="daily-menu-page__error">{{ membersStore.error }}</p>
    <p v-if="store.loading || !membersLoaded" class="daily-menu-page__muted">Chargement…</p>

    <PlanningMembersRequired
      v-if="membersLoaded && !membersStore.error && !membersStore.members.length"
    />

    <section v-else-if="store.current" class="daily-menu-page__content">
      <header class="daily-menu-page__navigation">
        <button
          type="button"
          :aria-label="`Afficher le menu du ${previousDate}`"
          title="Jour précédent"
          :disabled="store.loading"
          @click="showDate(previousDate)"
        >
          <span aria-hidden="true">←</span>
          J−1
        </button>

        <div class="daily-menu-page__date">
          <span v-if="isToday">Aujourd’hui</span>
          <h1>{{ selectedDayLabel }}</h1>
          <RouterLink
            :to="{ name: 'planning-preparations' }"
            class="daily-menu-page__preparations"
            :aria-label="`${pendingPreparationCount} préparation${pendingPreparationCount > 1 ? 's' : ''} à faire`"
            title="Voir les préparations"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
            </svg>
            <span v-if="pendingPreparationCount" class="daily-menu-page__preparations-count">
              {{ pendingPreparationCount > 99 ? '99+' : pendingPreparationCount }}
            </span>
          </RouterLink>
        </div>

        <button
          type="button"
          :aria-label="`Afficher le menu du ${nextDate}`"
          title="Jour suivant"
          :disabled="store.loading"
          @click="showDate(nextDate)"
        >
          J+1
          <span aria-hidden="true">→</span>
        </button>
      </header>

      <div v-if="visibleMealSlots.length" class="daily-menu-page__meals">
        <article
          v-for="meal in visibleMealSlots"
          :key="meal.code"
          class="daily-menu-page__meal"
        >
          <header class="daily-menu-page__meal-header">
            <h2>{{ meal.label }}</h2>
            <HouseholdMemberAvatarStack
              v-if="membersForMeal(meal.code).length"
              :members="membersForMeal(meal.code)"
              ringed
              size="md"
            />
          </header>
          <div class="daily-menu-page__slot">
            <MealSlotCell
              :slot="mealSlotFor(meal.code)"
              :meal-label="meal.label"
              :meal-local-time="mealSlotTimeFor(meal.code)"
              :preparation-tasks="preparationTasksFor(meal.code)"
              :timezone="preferencesStore.current?.timezone || 'Europe/Paris'"
              :show-meal-label="false"
              :show-expanded-participants="false"
              expanded
              :household-members="membersStore.members"
              :uses-named-members="true"
              :available-slot-rows="availableSlotRows"
              :refresh-recipe="refreshRecipe"
              open-recipe-details
              @patch="applyPatch"
              @open-recipe="openRecipe"
              @routine-changed="loadCalendar"
            />
          </div>
        </article>
      </div>
      <p v-else class="daily-menu-page__empty">Aucun repas prévu pour cette journée.</p>
    </section>

    <MealPreparationLayer
      v-for="layer in preparationLayers"
      :key="layer.session.key"
      :recipe-uuid="layer.context.recipe_uuid"
      :item="layer.context.item"
      :fallback-title="layer.session.title"
      :fallback-member-ids="layer.context.fallback_member_ids"
      :fallback-headcount="layer.context.fallback_headcount"
      :household-members="membersStore.members"
      :expanded="layers.activeKey === layer.session.key"
      @minimize="minimizeLayer(layer.session.key)"
      @close="closeLayer(layer.session.key)"
      @title-change="renameLayer(layer.session.key, $event)"
      @progress-change="persistPreparation(layer.context, $event)"
    />
    <ResourceLayerDock
      :sessions="layers.sessions"
      :active-key="layers.activeKey"
      @restore="restoreLayer"
      @close="closeLayer"
      @minimize="minimizeLayer"
    />
  </main>
</template>

<style scoped>
.daily-menu-page {
  height: calc(100vh - 61px);
  min-height: 0;
  padding: 20px var(--page-gutter) 36px;
  overflow-y: auto;
}

.daily-menu-page__content {
  width: min(1240px, 100%);
  margin: 0 auto;
}

.daily-menu-page__navigation {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}

.daily-menu-page__date {
  position: relative;
  min-width: 0;
  padding-inline: 52px;
  text-align: center;
}

.daily-menu-page__navigation h1 {
  margin: 0;
  overflow: hidden;
  color: var(--color-text-primary);
  font-size: clamp(1.45rem, 3vw, 2.35rem);
  font-weight: 760;
  letter-spacing: -0.045em;
  text-overflow: ellipsis;
  text-transform: capitalize;
  white-space: nowrap;
}

.daily-menu-page__date > span:not(.daily-menu-page__preparations-count) {
  display: block;
  margin-bottom: 1px;
  color: var(--color-primary-dark);
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.daily-menu-page__preparations {
  position: absolute;
  top: 50%;
  right: 4px;
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--color-preparation) 38%, var(--color-border));
  border-radius: var(--radius-full);
  background: var(--color-preparation-soft);
  color: var(--color-preparation);
  transform: translateY(-50%);
}

.daily-menu-page__preparations:hover,
.daily-menu-page__preparations:focus-visible {
  color: var(--color-preparation);
  box-shadow: var(--shadow-sm);
  text-decoration: none;
}

.daily-menu-page__preparations:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.daily-menu-page__preparations svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.daily-menu-page__preparations-count {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  padding-inline: 5px;
  border: 2px solid var(--color-background);
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: white;
  font-size: 0.62rem;
  font-weight: 850;
  line-height: 1;
}

.daily-menu-page__navigation button {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 7px 12px;
  border: 1px solid var(--color-border);
  border-radius: 13px;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 750;
  cursor: pointer;
}

.daily-menu-page__navigation button:hover,
.daily-menu-page__navigation button:focus-visible {
  border-color: var(--color-border-hover);
  color: var(--color-primary);
  background: var(--color-accent-soft);
}

.daily-menu-page__navigation button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.daily-menu-page__navigation button:disabled {
  cursor: wait;
  opacity: 0.55;
}

.daily-menu-page__meals {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}

.daily-menu-page__meal {
  min-width: 0;
  display: grid;
  grid-template-rows: auto auto;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-md);
}

.daily-menu-page__meal h2 {
  margin: 0;
  color: var(--color-primary-dark);
  font-family: var(--font-editorial);
  font-size: 1.2rem;
  font-style: italic;
  font-weight: 600;
}

.daily-menu-page__meal-header {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.daily-menu-page__meal-header :deep(.member-avatar-stack) {
  flex: 0 0 auto;
}

.daily-menu-page__slot {
  min-height: 0;
}

.daily-menu-page__error,
.daily-menu-page__muted,
.daily-menu-page__empty {
  width: min(1240px, 100%);
  margin: 0 auto 12px;
}

.daily-menu-page__error {
  color: var(--color-danger);
}

.daily-menu-page__muted,
.daily-menu-page__empty {
  color: var(--color-text-secondary);
}

@media (max-width: 620px) {
  .daily-menu-page {
    padding: 14px 10px 28px;
  }

  .daily-menu-page__navigation {
    gap: 8px;
  }

  .daily-menu-page__navigation button {
    padding-inline: 9px;
  }

  .daily-menu-page__navigation h1 {
    font-size: 1.1rem;
  }

  .daily-menu-page__date { padding-inline: 38px; }
  .daily-menu-page__preparations {
    right: -3px;
    width: 36px;
    height: 36px;
  }

  .daily-menu-page__meal {
    padding: 12px;
    border-radius: 16px;
  }

}
</style>
