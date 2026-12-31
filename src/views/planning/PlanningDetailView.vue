<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import MealPlanWeekGrid from '@/components/planning/MealPlanWeekGrid.vue'
import PlanningMembersRequired from '@/components/planning/PlanningMembersRequired.vue'
import PlanStatusBadge from '@/components/planning/PlanStatusBadge.vue'
import PlanTransitionMenu from '@/components/planning/PlanTransitionMenu.vue'
import ShoppingProjectionPanel from '@/components/planning/ShoppingProjectionPanel.vue'
import { collectPlanIngredientNames } from '@/components/planning/shoppingProjection'
import { mealPlannerService } from '@/services/mealPlannerService'
import { useMealPlanStore } from '@/stores/mealPlanStore'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type { MealItemRef, MealPlanStatus, ShoppingProjection, SlotPatchOperation } from '@/types/mealPlan'

const props = defineProps<{ uuid: string }>()

const router = useRouter()
const store = useMealPlanStore()
const membersStore = useHouseholdMembersStore()
const preferencesStore = useTenantPreferencesStore()
const membersLoaded = ref(false)
const projection = ref<ShoppingProjection | null>(null)
const projectionLoading = ref(false)
const actionError = ref<string | null>(null)
let projectionFetchSerial = 0

const plan = computed(() => store.current)
const hasRequestedPlan = computed(() => plan.value?.uuid === props.uuid)
const canDelete = computed(() => plan.value?.status === 'draft' || plan.value?.status === 'abandoned')
const projectionIngredientNames = computed(() => collectPlanIngredientNames(plan.value))
const mealLabels = computed<Record<string, string>>(() => Object.fromEntries(
  (preferencesStore.current?.meal_slots ?? []).map((slot) => [slot.code, slot.label]),
))
const mealSlotTimes = computed<Record<string, string>>(() => Object.fromEntries(
  (preferencesStore.current?.meal_slots ?? []).map((slot) => [slot.code, (slot.local_time || '').slice(0, 5)]),
))

const loadProjection = async (): Promise<void> => {
  const planUuid = plan.value?.uuid
  const serial = ++projectionFetchSerial
  if (!planUuid) {
    projection.value = null
    projectionLoading.value = false
    return
  }
  projectionLoading.value = true
  try {
    const nextProjection = await mealPlannerService.shoppingProjection(planUuid)
    if (serial === projectionFetchSerial && plan.value?.uuid === planUuid) {
      projection.value = nextProjection
    }
  } catch {
    if (serial === projectionFetchSerial && plan.value?.uuid === planUuid) {
      projection.value = null
    }
  } finally {
    if (serial === projectionFetchSerial) projectionLoading.value = false
  }
}

const loadPlan = async (): Promise<void> => {
  await store.fetchOne(props.uuid)
  await loadProjection()
}

const applyPatch = async (operations: SlotPatchOperation[]): Promise<void> => {
  actionError.value = null
  try {
    await store.applyPatch(operations)
    await loadProjection()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Modification impossible.'
  }
}

const refreshRecipe = async (item: MealItemRef): Promise<void> => {
  await store.refreshSnapshots([item])
  await loadProjection()
}

const transition = async (status: MealPlanStatus): Promise<void> => {
  actionError.value = null
  try {
    await store.transition(status)
    await loadProjection()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Transition impossible.'
  }
}

const removePlan = async (): Promise<void> => {
  actionError.value = null
  try {
    await store.removeCurrent()
    await router.push({ name: 'planning-list' })
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Suppression impossible.'
  }
}

watch(() => props.uuid, () => {
  if (membersLoaded.value && membersStore.members.length && !membersStore.error) {
    void loadPlan()
  }
})

watch(() => store.planningRevision, () => {
  if (membersLoaded.value && membersStore.members.length && !membersStore.error) {
    void loadPlan()
  }
})

onMounted(() => {
  void (async () => {
    await membersStore.fetchMembers()
    membersLoaded.value = true
    if (membersStore.members.length && !membersStore.error) {
      await Promise.all([loadPlan(), preferencesStore.fetchPreferences()])
    }
  })()
})
</script>

<template>
  <main class="planning-detail">
    <RouterLink :to="{ name: 'planning-list' }" class="planning-detail__back">Retour aux plans</RouterLink>

    <p v-if="membersStore.error" class="planning-detail__error">{{ membersStore.error }}</p>
    <p v-if="!membersLoaded || (store.loading && !hasRequestedPlan)" class="planning-detail__muted">Chargement…</p>
    <PlanningMembersRequired
      v-else-if="!membersStore.error && !membersStore.members.length"
    />
    <p v-else-if="store.error" class="planning-detail__error">{{ store.error }}</p>
    <template v-else-if="plan && hasRequestedPlan">
      <header class="planning-detail__header">
        <div>
          <div class="planning-detail__title-line">
            <h1>{{ plan.name }}</h1>
            <PlanStatusBadge :status="plan.status" />
          </div>
          <p>{{ plan.date_start }} → {{ plan.date_end }} · version {{ plan.version }}</p>
        </div>
        <div class="planning-detail__actions">
          <PlanTransitionMenu :status="plan.status" :disabled="store.loading" @transition="transition" />
          <button v-if="canDelete" type="button" class="planning-detail__danger" @click="removePlan">
            Supprimer
          </button>
        </div>
      </header>

      <p v-if="actionError" class="planning-detail__error">{{ actionError }}</p>

      <section class="planning-detail__layout">
        <MealPlanWeekGrid
          :plan="plan"
          :meal-labels="mealLabels"
          :meal-slot-times="mealSlotTimes"
          :timezone="preferencesStore.current?.timezone || 'Europe/Paris'"
          :readonly="store.isReadonly"
          :household-members="membersStore.members"
          :uses-named-members="true"
          :refresh-recipe="refreshRecipe"
          @patch="applyPatch"
          @routine-changed="loadPlan"
        />
        <ShoppingProjectionPanel
          :projection="projection"
          :loading="projectionLoading"
          :household-members="membersStore.members"
          :ingredient-names="projectionIngredientNames"
        />
      </section>
    </template>
  </main>
</template>

<style scoped>
.planning-detail {
  max-width: 1280px;
  margin: 0 auto;
  padding: 28px 20px 56px;
}

.planning-detail__back {
  display: inline-flex;
  margin-bottom: 16px;
}

.planning-detail__header,
.planning-detail__title-line,
.planning-detail__actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.planning-detail__header {
  justify-content: space-between;
  margin-bottom: 18px;
}

.planning-detail__title-line {
  flex-wrap: wrap;
}

.planning-detail h1 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 2rem;
  font-weight: 700;
}

.planning-detail p {
  margin: 0;
}

.planning-detail__header p,
.planning-detail__muted {
  color: var(--color-text-secondary);
}

.planning-detail__error {
  margin-bottom: 14px;
  color: var(--color-danger);
}

.planning-detail__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
  gap: 18px;
  align-items: start;
}

.planning-detail__danger {
  min-height: 36px;
  border: 1px solid rgba(215, 0, 21, 0.24);
  border-radius: var(--radius-md);
  padding: 7px 12px;
  background: var(--color-surface);
  color: var(--color-danger);
  cursor: pointer;
}

@media (max-width: 960px) {
  .planning-detail__header,
  .planning-detail__actions {
    align-items: stretch;
    flex-direction: column;
  }

  .planning-detail__layout {
    grid-template-columns: 1fr;
  }
}
</style>
