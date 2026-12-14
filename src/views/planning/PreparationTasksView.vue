<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import PreparationTaskSummary from '@/components/planning/PreparationTaskSummary.vue'
import { mealPlannerService } from '@/services/mealPlannerService'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type {
  PreparationPlanningWarning,
  PreparationTask,
  PreparationTaskStatus,
} from '@/types/mealPlan'
import { isoFromZonedDateTimeLocal, zonedDateTimeLocalFromIso } from '@/utils/zonedDateTime'

const preferencesStore = useTenantPreferencesStore()
const tasks = ref<PreparationTask[]>([])
const warnings = ref<PreparationPlanningWarning[]>([])
const loading = ref(false)
const actionTaskUuid = ref<string | null>(null)
const error = ref<string | null>(null)
const editedTimes = ref<Record<string, string>>({})

const timezone = computed(() => preferencesStore.current?.timezone || 'Europe/Paris')

const dateFormatter = computed(() => new Intl.DateTimeFormat('fr-FR', {
  timeZone: timezone.value,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}))

const dateTimeFormatter = computed(() => new Intl.DateTimeFormat('fr-FR', {
  timeZone: timezone.value,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
}))

const dateKeyFormatter = computed(() => new Intl.DateTimeFormat('fr-CA', {
  timeZone: timezone.value,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}))

const sortedTasks = computed(() => [...tasks.value].sort((left, right) => (
  left.scheduled_at.localeCompare(right.scheduled_at)
)))

const taskGroups = computed(() => {
  const grouped = new Map<string, PreparationTask[]>()
  for (const task of sortedTasks.value) {
    const key = dateKeyFormatter.value.format(new Date(task.scheduled_at))
    grouped.set(key, [...(grouped.get(key) ?? []), task])
  }
  return [...grouped.entries()].flatMap(([key, entries]) => {
    const first = entries[0]
    return first ? [{
      key,
      label: dateFormatter.value.format(new Date(first.scheduled_at)),
      tasks: entries,
    }] : []
  })
})

const warningsFor = (task: PreparationTask): PreparationPlanningWarning[] => warnings.value.filter((warning) => (
  warning.meal_plan_uuid === task.meal_plan_uuid
  && (!warning.source_meal_item_uuid || warning.source_meal_item_uuid === task.source_meal_item_uuid)
  && (!warning.source_constraint_key || warning.source_constraint_key === task.source_constraint_key)
))

const formatDateTime = (value: string): string => dateTimeFormatter.value.format(new Date(value))

const toDateTimeLocal = (value: string): string => {
  return zonedDateTimeLocalFromIso(value, timezone.value)
}

const draftTime = (task: PreparationTask): string => (
  editedTimes.value[task.uuid] ?? toDateTimeLocal(task.scheduled_at)
)

const setDraftTime = (taskUuid: string, value: string): void => {
  editedTimes.value = { ...editedTimes.value, [taskUuid]: value }
}

const load = async (): Promise<void> => {
  loading.value = true
  error.value = null
  try {
    await preferencesStore.fetchPreferences()
    const [loadedTasks, loadedWarnings] = await Promise.all([
      mealPlannerService.listPreparationTasks(),
      mealPlannerService.listPreparationWarnings(),
    ])
    tasks.value = loadedTasks
    warnings.value = loadedWarnings
    editedTimes.value = Object.fromEntries(loadedTasks.map((task) => [task.uuid, toDateTimeLocal(task.scheduled_at)]))
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Chargement des préparations impossible.'
  } finally {
    loading.value = false
  }
}

const replaceTask = (updated: PreparationTask): void => {
  tasks.value = tasks.value.map((task) => {
    if (task.uuid === updated.uuid) return updated
    if (task.meal_plan_uuid === updated.meal_plan_uuid) {
      return { ...task, plan_version: updated.plan_version }
    }
    return task
  })
  editedTimes.value = { ...editedTimes.value, [updated.uuid]: toDateTimeLocal(updated.scheduled_at) }
}

const updateTask = async (
  task: PreparationTask,
  input: { status?: PreparationTaskStatus; scheduled_at?: string; revert_to_calculated?: boolean },
): Promise<void> => {
  actionTaskUuid.value = task.uuid
  error.value = null
  try {
    replaceTask(await mealPlannerService.updatePreparationTask(task, input))
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Mise à jour de la préparation impossible.'
  } finally {
    actionTaskUuid.value = null
  }
}

const saveTime = async (task: PreparationTask): Promise<void> => {
  const value = draftTime(task)
  const scheduledAt = isoFromZonedDateTimeLocal(value, timezone.value)
  if (!scheduledAt) {
    error.value = `Cette date ou cette heure n’existe pas dans le fuseau ${timezone.value}.`
    return
  }
  await updateTask(task, { scheduled_at: scheduledAt })
}

onMounted(load)
</script>

<template>
  <main class="preparation-page">
    <header class="preparation-page__header">
      <div>
        <p>Planning de préparation</p>
        <h1>À préparer</h1>
        <span>Les échéances sont affichées dans le fuseau {{ timezone }}.</span>
      </div>
      <RouterLink to="/planning" class="preparation-page__back">Voir le planning</RouterLink>
    </header>

    <p v-if="error" class="preparation-page__error" role="alert">{{ error }}</p>
    <p v-if="loading" class="preparation-page__empty">Chargement…</p>
    <section v-else-if="!taskGroups.length" class="preparation-page__empty">
      <strong>Aucune préparation planifiée.</strong>
      <span>Ajoute une recette au planning pour calculer automatiquement ses échéances.</span>
    </section>

    <section v-for="group in taskGroups" :key="group.key" class="preparation-day">
      <h2>{{ group.label }}</h2>
      <ol>
        <li
          v-for="task in group.tasks"
          :key="task.uuid"
          :class="['preparation-task', { 'preparation-task--done': task.status === 'completed' }]"
        >
          <article>
            <header class="preparation-task__header">
              <RouterLink
                v-if="task.recipe_uuid"
                :to="{ name: 'recipes-detail', params: { id: task.recipe_uuid } }"
                class="preparation-task__recipe-link"
                :aria-label="`Ouvrir la recette ${task.recipe_title || ''}`.trim()"
              >
                <PreparationTaskSummary :task="task" />
              </RouterLink>
              <PreparationTaskSummary v-else :task="task" />
              <button
                type="button"
                class="preparation-task__status"
                :aria-label="task.status === 'completed' ? 'Rouvrir la préparation' : 'Marquer la préparation terminée'"
                :title="task.status === 'completed' ? 'Rouvrir' : 'Terminer'"
                :disabled="actionTaskUuid === task.uuid"
                @click="updateTask(task, { status: task.status === 'completed' ? 'todo' : 'completed' })"
              >
                {{ task.status === 'completed' ? '✓' : '' }}
              </button>
            </header>

            <div v-if="task.manual_override" class="preparation-task__badges">
              <span class="preparation-task__badge preparation-task__badge--override">horaire ajusté</span>
            </div>

            <div v-if="warningsFor(task).length" class="preparation-task__warnings">
              <p v-for="warning in warningsFor(task)" :key="`${warning.code}-${warning.source_constraint_key}`">
                {{ warning.message }}
              </p>
            </div>

            <details>
              <summary>Ajuster l’horaire</summary>
              <div class="preparation-task__schedule">
                <input
                  type="datetime-local"
                  :value="draftTime(task)"
                  :disabled="actionTaskUuid === task.uuid"
                  aria-label="Nouvel horaire de préparation"
                  @input="setDraftTime(task.uuid, ($event.target as HTMLInputElement).value)"
                />
                <button type="button" :disabled="actionTaskUuid === task.uuid" @click="saveTime(task)">
                  Enregistrer
                </button>
                <button
                  v-if="task.manual_override"
                  type="button"
                  class="button-secondary"
                  :disabled="actionTaskUuid === task.uuid"
                  @click="updateTask(task, { revert_to_calculated: true })"
                >
                  Revenir au calcul
                </button>
              </div>
              <small v-if="task.manual_override">
                Horaire calculé : {{ formatDateTime(task.calculated_scheduled_at) }}
              </small>
            </details>
          </article>
        </li>
      </ol>
    </section>
  </main>
</template>

<style scoped>
.preparation-page {
  width: min(980px, calc(100% - 32px));
  margin: 0 auto;
  padding: clamp(24px, 5vw, 56px) 0 72px;
}

.preparation-page__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 32px;
}

.preparation-page__header div {
  display: grid;
  gap: 5px;
}

.preparation-page__header p,
.preparation-page__header h1,
.preparation-page__header span {
  margin: 0;
}

.preparation-page__header p {
  color: var(--color-primary-dark);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.preparation-page__header h1 {
  font-size: clamp(2rem, 5vw, 3.2rem);
  letter-spacing: -0.045em;
}

.preparation-page__header span,
.preparation-task small {
  color: var(--color-text-secondary);
}

.preparation-page__back {
  flex: 0 0 auto;
  padding: 10px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  text-decoration: none;
}

.preparation-page__error,
.preparation-task__warnings p {
  color: var(--color-danger);
}

.preparation-page__empty {
  display: grid;
  gap: 6px;
  padding: 32px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-lg);
  color: var(--color-text-secondary);
  background: var(--color-surface);
  text-align: center;
}

.preparation-day {
  margin-top: 30px;
}

.preparation-day h2 {
  margin: 0 0 12px;
  font-size: 1.05rem;
  text-transform: capitalize;
}

.preparation-day ol {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.preparation-task {
  position: relative;
  overflow: hidden;
  padding: 18px;
  border: 1px solid color-mix(in srgb, var(--color-preparation) 34%, var(--color-border));
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--color-preparation-soft) 64%, var(--color-surface));
  box-shadow: var(--shadow-sm);
}

.preparation-task::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: var(--color-preparation);
}

.preparation-task article {
  min-width: 0;
  display: grid;
  gap: 10px;
}

.preparation-task__header {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 14px;
}

.preparation-task__recipe-link {
  min-width: 0;
  border-radius: var(--radius-sm);
  color: inherit;
  text-decoration: none;
}

.preparation-task__recipe-link:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--color-preparation) 55%, transparent);
  outline-offset: 4px;
}

.preparation-task__status {
  width: 28px;
  height: 28px;
  min-height: 28px;
  padding: 0;
  border: 2px solid var(--color-preparation);
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-preparation-dark);
  cursor: pointer;
}

.preparation-task--done .preparation-task__status {
  color: var(--color-surface);
  background: var(--color-preparation);
}

.preparation-task__badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-left: 71px;
}

.preparation-task__badge {
  padding: 3px 7px;
  border-radius: 999px;
  color: var(--color-preparation-dark);
  background: color-mix(in srgb, var(--color-preparation) 12%, var(--color-surface));
  font-size: 0.62rem;
  font-weight: 800;
  text-transform: uppercase;
}

.preparation-task__badge--override {
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
}

.preparation-task__warnings {
  display: grid;
  gap: 5px;
  padding: 9px 11px;
  border-left: 3px solid var(--color-danger);
  background: color-mix(in srgb, var(--color-danger) 7%, var(--color-surface));
}

.preparation-task__warnings p {
  margin: 0;
}

.preparation-task details {
  margin-top: 4px;
}

.preparation-task summary {
  width: fit-content;
  color: var(--color-preparation-dark);
  cursor: pointer;
  font-weight: 700;
}

.preparation-task__schedule {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.preparation-task__schedule input {
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
  background: var(--color-surface);
}

.preparation-task__schedule button {
  min-height: 40px;
}

.button-secondary {
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
}

@media (max-width: 640px) {
  .preparation-page {
    width: min(100% - 20px, 980px);
    padding-top: 20px;
  }

  .preparation-page__header {
    display: grid;
  }

  .preparation-page__back {
    width: fit-content;
  }

  .preparation-task {
    padding: 13px;
  }

  .preparation-task__header {
    gap: 8px;
  }

  .preparation-task__badges {
    padding-left: 60px;
  }

  .preparation-task__schedule,
  .preparation-task__schedule input,
  .preparation-task__schedule button {
    width: 100%;
  }
}
</style>
