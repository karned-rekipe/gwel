<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/atoms/AppButton.vue'
import HouseholdMemberCard from '@/components/planning/HouseholdMemberCard.vue'
import HouseholdMemberFormModal from '@/components/planning/HouseholdMemberFormModal.vue'
import MemberMealRoutinePanel from '@/components/planning/MemberMealRoutinePanel.vue'
import PlanningSettingsShell from '@/components/planning/PlanningSettingsShell.vue'
import { ApiClientError } from '@/services/http'
import { tenantAccessService } from '@/services/tenantAccessService'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'
import { useTenantPreferencesStore } from '@/stores/tenantPreferencesStore'
import type { HouseholdMember, MemberType } from '@/types/householdMember'
import type { TenantMembership, TenantRole } from '@/types/tenantAccess'

const membersStore = useHouseholdMembersStore()
const preferencesStore = useTenantPreferencesStore()
const tenantSession = useTenantSessionStore()
const showMemberModal = ref(false)
const editingMember = ref<HouseholdMember | null>(null)
const routineMember = ref<HouseholdMember | null>(null)
const routineOpenError = ref<string | null>(null)
const creatingMemberType = ref<MemberType>('resident')
const memberships = ref<TenantMembership[]>([])
const membershipEtag = ref('')
const accountMember = ref<HouseholdMember | null>(null)
const accountSelection = ref('')
const accountEmail = ref('')
const accountRole = ref<TenantRole>('member')
const accountSaving = ref(false)
const accountError = ref<string | null>(null)
let routineOpenSerial = 0
const residents = computed(() => membersStore.members.filter((member) => member.member_type === 'resident'))
const recurringGuests = computed(() => membersStore.members.filter((member) => member.member_type === 'recurring_guest'))
const linkedMembership = computed(() =>
  memberships.value.find((membership) => membership.membership_id === accountMember.value?.membership_id),
)
const availableMemberships = computed(() => {
  const used = new Set(
    membersStore.members
      .filter((member) => member.uuid !== accountMember.value?.uuid)
      .map((member) => member.membership_id)
      .filter((value): value is string => value !== null),
  )
  return memberships.value.filter(
    (membership) =>
      (membership.status === 'active' || membership.status === 'invited')
      && !used.has(membership.membership_id),
  )
})

const loadMemberships = async (): Promise<void> => {
  if (!tenantSession.isAdmin) return
  if (!tenantSession.activeTenantId) return
  const result = await tenantAccessService.listMemberships(tenantSession.activeTenantId)
  memberships.value = result.items
  membershipEtag.value = result.etag
}

const accountLabel = (member: HouseholdMember): string => {
  if (!member.membership_id) return 'Aucun compte'
  const membership = memberships.value.find((item) => item.membership_id === member.membership_id)
  if (!membership) return 'Compte retiré · liaison historique'
  if (membership.status === 'invited') return `Invitation en attente · ${membership.email}`
  if (membership.status !== 'active') return `${membership.status} · ${membership.email}`
  return `Compte actif · ${membership.email}`
}

const openCreateMemberModal = (memberType: MemberType): void => {
  editingMember.value = null
  creatingMemberType.value = memberType
  showMemberModal.value = true
}

const openEditMemberModal = (member: HouseholdMember): void => {
  editingMember.value = member
  showMemberModal.value = true
}

const openRoutines = async (member: HouseholdMember): Promise<void> => {
  const serial = ++routineOpenSerial
  routineOpenError.value = null
  if (!preferencesStore.current || preferencesStore.loading) {
    await preferencesStore.fetchPreferences()
  }
  if (serial !== routineOpenSerial) return
  if (preferencesStore.error || !preferencesStore.current) {
    routineOpenError.value = preferencesStore.error ?? 'Chargement des moments du planning impossible.'
    return
  }
  routineMember.value = member
}

const closeRoutines = (): void => {
  routineOpenSerial += 1
  routineMember.value = null
}

const closeMemberModal = (): void => {
  showMemberModal.value = false
  editingMember.value = null
}

const memberSaved = (): void => {
  closeMemberModal()
}

const openAccount = (member: HouseholdMember): void => {
  accountMember.value = member
  accountSelection.value = member.membership_id ?? ''
  accountEmail.value = ''
  accountRole.value = 'member'
  accountError.value = null
}

const closeAccount = (): void => {
  if (accountSaving.value) return
  accountMember.value = null
}

const accountErrorMessage = (reason: unknown): string => {
  if (reason instanceof ApiClientError && reason.status === 412) {
    return 'Les données ont changé. Actualisez puis recommencez.'
  }
  return reason instanceof Error ? reason.message : 'La liaison du compte a échoué.'
}

const saveAccountLink = async (): Promise<void> => {
  const person = accountMember.value
  const tenantId = tenantSession.activeTenantId
  if (!person || !tenantId) return
  if (!accountSelection.value && person.membership_id) {
    if (!window.confirm(`Délier le compte de ${person.name} ? Les plannings resteront inchangés.`)) return
  }
  accountSaving.value = true
  accountError.value = null
  try {
    let grant: string | null = null
    if (accountSelection.value) {
      const linkGrant = await tenantAccessService.createHouseholdLinkGrant(
        tenantId,
        accountSelection.value,
      )
      grant = linkGrant.grant
    }
    await membersStore.linkMembership(person.uuid, accountSelection.value || null, grant)
    accountMember.value = null
  } catch (reason) {
    accountError.value = accountErrorMessage(reason)
  } finally {
    accountSaving.value = false
  }
}

const inviteAndLink = async (): Promise<void> => {
  const person = accountMember.value
  const tenantId = tenantSession.activeTenantId
  const email = accountEmail.value.trim().toLowerCase()
  if (!person || !tenantId || !email) return
  accountSaving.value = true
  accountError.value = null
  try {
    await tenantAccessService.invite(
      tenantId,
      membershipEtag.value,
      { email, role: accountRole.value },
    )
    await loadMemberships()
    const invited = memberships.value.find(
      (membership) => membership.email === email && membership.status === 'invited',
    )
    if (!invited) throw new Error('L’invitation a été créée mais son membership est introuvable.')
    const linkGrant = await tenantAccessService.createHouseholdLinkGrant(
      tenantId,
      invited.membership_id,
    )
    await membersStore.linkMembership(person.uuid, invited.membership_id, linkGrant.grant)
    accountMember.value = null
  } catch (reason) {
    accountError.value = accountErrorMessage(reason)
    await loadMemberships().catch(() => undefined)
  } finally {
    accountSaving.value = false
  }
}

onMounted(() => {
  void membersStore.fetchMembers()
  void preferencesStore.fetchPreferences()
  void loadMemberships().catch((reason: unknown) => {
    accountError.value = accountErrorMessage(reason)
  })
})
</script>

<template>
  <PlanningSettingsShell title="Personnes">
    <p v-if="membersStore.loading" class="people-page__loading">Chargement…</p>

    <p v-if="membersStore.error" class="people-page__error">
      {{ membersStore.error }}
    </p>
    <p v-if="routineOpenError" class="people-page__error" role="alert">
      {{ routineOpenError }}
    </p>

    <div v-if="!membersStore.loading" class="people-page__groups">
      <section class="people-page__group" aria-labelledby="residents-title">
        <header class="people-page__group-header">
          <h2 id="residents-title">Membres du foyer</h2>
          <span>{{ residents.length }}</span>
        </header>
        <div v-if="residents.length" class="people-page__grid">
          <div v-for="member in residents" :key="member.uuid" class="people-page__member">
            <HouseholdMemberCard
              :member="member"
              :account-label="tenantSession.isAdmin ? accountLabel(member) : undefined"
              @edit="openEditMemberModal"
              @account="openAccount"
              @routines="openRoutines"
            />
          </div>
        </div>
        <p v-else class="people-page__group-empty">Aucun membre du foyer.</p>
        <div class="people-page__group-action">
          <AppButton type="button" variant="secondary" @click="openCreateMemberModal('resident')">
            Ajouter une personne au foyer
          </AppButton>
        </div>
      </section>

      <section class="people-page__group" aria-labelledby="guests-title">
        <header class="people-page__group-header">
          <h2 id="guests-title">Invités réguliers</h2>
          <span>{{ recurringGuests.length }}</span>
        </header>
        <div v-if="recurringGuests.length" class="people-page__grid">
          <div v-for="member in recurringGuests" :key="member.uuid" class="people-page__member">
            <HouseholdMemberCard
              :member="member"
              :account-label="tenantSession.isAdmin ? accountLabel(member) : undefined"
              @edit="openEditMemberModal"
              @account="openAccount"
              @routines="openRoutines"
            />
          </div>
        </div>
        <p v-else class="people-page__group-empty">Aucun invité régulier.</p>
        <div class="people-page__group-action">
          <AppButton type="button" variant="secondary" @click="openCreateMemberModal('recurring_guest')">
            Ajouter un invité régulier
          </AppButton>
        </div>
      </section>
    </div>

    <HouseholdMemberFormModal
      v-if="showMemberModal"
      :member="editingMember"
      :default-member-type="creatingMemberType"
      @close="closeMemberModal"
      @saved="memberSaved"
    />

    <MemberMealRoutinePanel
      v-if="routineMember"
      :key="routineMember.uuid"
      :member="routineMember"
      :meal-slots="preferencesStore.current?.meal_slots ?? []"
      @close="closeRoutines"
    />

    <div v-if="accountMember" class="people-account" role="dialog" aria-modal="true" aria-labelledby="people-account-title" @click.self="closeAccount">
      <section class="people-account__panel">
        <header>
          <div>
            <p>Compte Rekipe</p>
            <h2 id="people-account-title">{{ accountMember.name }}</h2>
          </div>
          <button type="button" :disabled="accountSaving" aria-label="Fermer" @click="closeAccount">×</button>
        </header>
        <p v-if="accountError" class="people-page__error" role="alert">{{ accountError }}</p>
        <label>
          <span>Utilisateur lié</span>
          <select v-model="accountSelection" :disabled="accountSaving">
            <option value="">Aucun compte</option>
            <option v-for="membership in availableMemberships" :key="membership.membership_id" :value="membership.membership_id">
              {{ membership.display_name || membership.email }} · {{ membership.status }}
            </option>
            <option v-if="linkedMembership && !availableMemberships.some((item) => item.membership_id === linkedMembership?.membership_id)" :value="linkedMembership.membership_id">
              {{ linkedMembership.email }} · {{ linkedMembership.status }}
            </option>
          </select>
        </label>
        <button type="button" :disabled="accountSaving || accountSelection === (accountMember.membership_id ?? '')" @click="saveAccountLink">
          Enregistrer la liaison
        </button>
        <div v-if="!accountMember.membership_id" class="people-account__invite">
          <h3>Inviter puis lier</h3>
          <label>
            <span>Adresse e-mail</span>
            <input v-model="accountEmail" type="email" autocomplete="email" placeholder="prenom@exemple.fr" />
          </label>
          <label>
            <span>Rôle</span>
            <select v-model="accountRole">
              <option value="member">Membre</option>
              <option value="admin">Administrateur</option>
              <option value="child">Enfant</option>
              <option value="guest">Invité</option>
            </select>
          </label>
          <button type="button" :disabled="accountSaving || !accountEmail.trim()" @click="inviteAndLink">
            Envoyer l’invitation et lier
          </button>
        </div>
      </section>
    </div>
  </PlanningSettingsShell>
</template>

<style scoped>
.people-page__loading {
  margin: 0;
  color: var(--color-text-secondary);
}

.people-page__groups,
.people-page__group {
  display: grid;
  gap: 14px;
}

.people-page__groups {
  gap: 24px;
}

.people-page__group-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.people-page__group-header h2 {
  margin: 0;
  font-size: 1rem;
}

.people-page__group-header span {
  min-width: 28px;
  padding: 3px 8px;
  border-radius: var(--radius-full);
  background: var(--color-surface-muted);
  color: var(--color-text-secondary);
  font-size: 0.8rem;
  font-weight: 750;
  text-align: center;
}

.people-page__group-empty {
  margin: 0;
  padding: 16px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
}

.people-page__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 12px;
}

.people-page__member {
  min-width: 0;
}

.people-page__group-action {
  display: flex;
  justify-content: flex-end;
}

.people-page__error {
  margin: 0 0 14px;
  color: var(--color-danger);
}

.people-account {
  position: fixed;
  z-index: 80;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgb(20 24 28 / 48%);
}

.people-account__panel {
  width: min(100%, 520px);
  display: grid;
  gap: 16px;
  padding: 22px;
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
}

.people-account__panel header {
  display: flex;
  justify-content: space-between;
  align-items: start;
}

.people-account__panel header p,
.people-account__panel header h2,
.people-account__panel h3 {
  margin: 0;
}

.people-account__panel label,
.people-account__invite {
  display: grid;
  gap: 7px;
}

.people-account__panel input,
.people-account__panel select,
.people-account__panel button {
  min-height: 42px;
  padding: 8px 11px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-background);
  color: var(--color-text-primary);
  font: inherit;
}

.people-account__panel > button,
.people-account__invite > button {
  border: 0;
  background: var(--color-primary);
  color: white;
  font-weight: 750;
}

.people-account__invite {
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}

@media (max-width: 520px) {
  .people-page__grid {
    grid-template-columns: 1fr;
  }

  .people-page__group-action :deep(button) {
    width: 100%;
  }
}
</style>
