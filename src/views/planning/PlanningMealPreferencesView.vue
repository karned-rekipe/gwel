<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import AppButton from '@/components/atoms/AppButton.vue'
import PlanningSettingsShell from '@/components/planning/PlanningSettingsShell.vue'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type { MealSlotDefinition } from '@/types/tenantPreferences'
import { SAME_MEAL_PREPARATION_THRESHOLD_MINUTES } from '@/config/preparationPlanning'

const store = useTenantPreferencesStore()
const saving = ref(false)
const success = ref<string | null>(null)

const defaultMealSlots: MealSlotDefinition[] = [
  { code: 'lunch', label: 'Déjeuner', position: 0, local_time: '12:00:00' },
  { code: 'dinner', label: 'Dîner', position: 1, local_time: '20:00:00' },
]

const form = reactive({
  mealSlots: 'Déjeuner\nDîner',
  mealSlotTimes: {} as Record<string, string>,
  mealSlotPreparationMinutes: {} as Record<string, number>,
  timezone: 'Europe/Paris',
  locale: 'fr-FR',
  unitSystem: 'metric' as 'metric' | 'imperial',
})

const defaultTimeFor = (code: string): string => ({
  breakfast: '08:00',
  lunch: '12:00',
  snack: '16:00',
  dinner: '20:00',
}[code] ?? '12:00')

const joinValues = (values: string[]): string => values.join('\n')
const splitValues = (value: string): string[] => value
  .split(/\r?\n|,/)
  .map((item) => item.trim())
  .filter(Boolean)

const normalizeMealSlotCode = (label: string): string => {
  const ascii = label
    .trim()
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (['dejeuner', 'midi', 'lunch'].includes(ascii)) return 'lunch'
  if (['diner', 'soir', 'dinner'].includes(ascii)) return 'dinner'
  if (['petit dejeuner', 'petit-dejeuner', 'breakfast'].includes(ascii)) return 'breakfast'
  return ascii.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const mealSlots = computed<MealSlotDefinition[]>(() => {
  const labels = splitValues(form.mealSlots)
  const source = labels.length ? labels : defaultMealSlots.map((slot) => slot.label)
  const seen = new Set<string>()
  return source.flatMap((label, index) => {
    const code = normalizeMealSlotCode(label) || `repas-${index + 1}`
    if (seen.has(code)) return []
    seen.add(code)
    return [{
      code,
      label,
      position: index,
      local_time: form.mealSlotTimes[code] || defaultTimeFor(code),
      preparation_minutes: form.mealSlotPreparationMinutes[code] ?? SAME_MEAL_PREPARATION_THRESHOLD_MINUTES,
    }]
  })
})

watch(() => store.current, (preferences) => {
  if (!preferences) return
  const configuredSlots = preferences.meal_slots.length ? preferences.meal_slots : defaultMealSlots
  form.mealSlots = joinValues([...configuredSlots].sort((a, b) => a.position - b.position).map((slot) => slot.label))
  form.mealSlotTimes = Object.fromEntries(configuredSlots.map((slot) => [
    slot.code,
    (slot.local_time || defaultTimeFor(slot.code)).slice(0, 5),
  ]))
  form.mealSlotPreparationMinutes = Object.fromEntries(configuredSlots.map((slot) => [
    slot.code, slot.preparation_minutes ?? SAME_MEAL_PREPARATION_THRESHOLD_MINUTES,
  ]))
  form.timezone = preferences.timezone || 'Europe/Paris'
  form.locale = preferences.locale || 'fr-FR'
  form.unitSystem = preferences.unit_system || 'metric'
}, { immediate: true })

const save = async (): Promise<void> => {
  saving.value = true
  success.value = null
  try {
    if (!store.current) throw new Error('Préférences non chargées.')
    await store.updatePreferences({
      exclusions: store.current.exclusions,
      favorites: store.current.favorites,
      meal_slots: mealSlots.value,
      timezone: form.timezone.trim(),
      locale: form.locale.trim(),
      unit_system: form.unitSystem,
    })
    success.value = 'Repas enregistrés.'
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void store.fetchPreferences()
})
</script>

<template>
  <PlanningSettingsShell title="Repas">
    <p v-if="store.loading" class="meal-preferences__muted">Chargement…</p>
    <p v-if="store.error" class="meal-preferences__error">{{ store.error }}</p>
    <p v-if="success" class="meal-preferences__success">{{ success }}</p>

    <form class="meal-preferences__form" @submit.prevent="save">
      <section class="meal-preferences__section">
        <div>
          <h2>Créneaux de repas</h2>
          <p>Un créneau par ligne, dans l’ordre d’affichage du calendrier.</p>
        </div>
        <label>
          Repas
          <textarea v-model="form.mealSlots" rows="5" />
        </label>
        <div class="meal-preferences__times" aria-label="Heures locales des repas">
          <label v-for="slot in mealSlots" :key="slot.code">
            {{ slot.label }}
            <input v-model="form.mealSlotTimes[slot.code]" type="time" required />
          </label>
        </div>
        <div>
          <h2>Temps de préparation par repas</h2>
          <p>Les étapes qui dépassent ce délai avant le repas sont à anticiper.</p>
        </div>
        <div class="meal-preferences__times" aria-label="Durées de préparation des repas">
          <label v-for="slot in mealSlots" :key="slot.code">
            {{ slot.label }} (minutes)
            <input :value="slot.preparation_minutes" type="number" min="0" max="1440" step="1" required
              @input="form.mealSlotPreparationMinutes[slot.code] = ($event.target as HTMLInputElement).valueAsNumber" />
          </label>
        </div>
        <label>
          Fuseau horaire IANA du foyer
          <input v-model="form.timezone" type="text" placeholder="Europe/Paris" required />
        </label>
        <label>
          Langue du foyer
          <select v-model="form.locale">
            <option value="fr-FR">Français</option>
            <option value="en-US">English</option>
          </select>
        </label>
        <label>
          Unités
          <select v-model="form.unitSystem">
            <option value="metric">Métriques</option>
            <option value="imperial">Impériales</option>
          </select>
        </label>
      </section>

      <AppButton type="submit" :disabled="store.loading || saving">
        {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
      </AppButton>
    </form>
  </PlanningSettingsShell>
</template>

<style scoped>
.meal-preferences__form,
.meal-preferences__section {
  display: grid;
  gap: 18px;
}

.meal-preferences__section {
  padding: 24px 0;
  border-top: 1px solid var(--color-border);
}

.meal-preferences__section h2,
.meal-preferences__section p {
  margin: 0;
}

.meal-preferences__section h2 {
  color: var(--color-text-primary);
  font-size: 1.2rem;
}

.meal-preferences__section p {
  margin-top: 5px;
  color: var(--color-text-secondary);
}

.meal-preferences label {
  display: grid;
  gap: 6px;
  color: var(--color-text-secondary);
  font-size: 0.86rem;
  font-weight: 700;
}

.meal-preferences textarea,
.meal-preferences__section textarea,
.meal-preferences input,
.meal-preferences select {
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: 10px;
  resize: vertical;
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
}

.meal-preferences__times {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.meal-preferences__muted,
.meal-preferences__error,
.meal-preferences__success {
  margin: 0 0 14px;
}

.meal-preferences__muted {
  color: var(--color-text-secondary);
}

.meal-preferences__error {
  color: var(--color-danger);
}

.meal-preferences__success {
  color: var(--color-success);
}

</style>
