<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import MemberMealRoutinePanel from '@/components/planning/MemberMealRoutinePanel.vue'
import PlanningSettingsShell from '@/components/planning/PlanningSettingsShell.vue'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type { HouseholdMember } from '@/types/householdMember'

const membersStore = useHouseholdMembersStore()
const preferencesStore = useTenantPreferencesStore()
const selectedMember = ref<HouseholdMember | null>(null)
const loading = ref(true)

const members = computed(() => [...membersStore.members].sort((left, right) => (
  left.name.localeCompare(right.name, 'fr-FR')
)))

const initialsFor = (member: HouseholdMember): string => member.name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part.charAt(0).toLocaleUpperCase('fr-FR'))
  .join('') || '?'

const openHabits = (member: HouseholdMember): void => {
  selectedMember.value = member
}

onMounted(async () => {
  await Promise.all([
    membersStore.fetchMembers(),
    preferencesStore.fetchPreferences(),
  ])
  loading.value = false
})
</script>

<template>
  <PlanningSettingsShell title="Habitudes">
    <p v-if="membersStore.error || preferencesStore.error" class="habits-page__error" role="alert">
      {{ membersStore.error || preferencesStore.error }}
    </p>
    <p v-else-if="loading" class="habits-page__empty">Chargement…</p>
    <p v-else-if="!members.length" class="habits-page__empty">
      Ajoutez d’abord une personne au foyer pour configurer ses habitudes.
    </p>

    <section v-else class="habits-page__list" aria-label="Habitudes des personnes du foyer">
      <button
        v-for="member in members"
        :key="member.uuid"
        type="button"
        class="habits-page__member"
        :aria-label="`Configurer les habitudes de ${member.name}`"
        @click="openHabits(member)"
      >
        <span class="habits-page__avatar" :style="{ backgroundColor: member.color }" aria-hidden="true">
          <img v-if="member.avatar_data" :src="member.avatar_data" alt="" />
          <span v-else>{{ initialsFor(member) }}</span>
        </span>
        <span>
          <strong>{{ member.name }}</strong>
          <small>Voir et modifier ses habitudes</small>
        </span>
        <span class="habits-page__arrow" aria-hidden="true">→</span>
      </button>
    </section>

    <MemberMealRoutinePanel
      v-if="selectedMember"
      :key="selectedMember.uuid"
      :member="selectedMember"
      :meal-slots="preferencesStore.current?.meal_slots ?? []"
      @close="selectedMember = null"
    />
  </PlanningSettingsShell>
</template>

<style scoped>
.habits-page__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.habits-page__member {
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.habits-page__member:hover,
.habits-page__member:focus-visible {
  border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
  box-shadow: var(--shadow-sm);
}

.habits-page__member:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.habits-page__avatar {
  width: 46px;
  height: 46px;
  overflow: hidden;
  display: grid;
  place-items: center;
  border-radius: var(--radius-full);
  color: white;
  font-size: 0.82rem;
  font-weight: 800;
}

.habits-page__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.habits-page__member > span:nth-child(2) {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.habits-page__member strong,
.habits-page__member small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.habits-page__member small,
.habits-page__empty { color: var(--color-text-secondary); }
.habits-page__arrow { color: var(--color-primary); }
.habits-page__error { color: var(--color-danger); }

@media (max-width: 680px) {
  .habits-page__list { grid-template-columns: minmax(0, 1fr); }
}
</style>
