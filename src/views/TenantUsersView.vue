<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import HouseholdMemberFormModal from '@/components/planning/HouseholdMemberFormModal.vue'
import SettingsNavigation from '@/components/settings/SettingsNavigation.vue'
import { ApiClientError } from '@/services/http'
import { tenantAccessService } from '@/services/tenantAccessService'
import { useHouseholdMembersStore } from '@/stores/householdMembersStore'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'
import type { HouseholdMember } from '@/types/householdMember'
import type {
  TenantInvitation,
  TenantMembership,
  TenantRole,
} from '@/types/tenantAccess'

const tenantSession = useTenantSessionStore()
const householdMembers = useHouseholdMembersStore()
const members = ref<TenantMembership[]>([])
const invitations = ref<TenantInvitation[]>([])
const etag = ref('')
const loading = ref(true)
const saving = ref(false)
const error = ref<string | null>(null)
const success = ref<string | null>(null)
const inviteEmail = ref('')
const inviteRole = ref<TenantRole>('member')
const membershipAwaitingPerson = ref<TenantMembership | null>(null)
const personSelections = ref<Record<string, string>>({})

const tenantId = computed(() => tenantSession.activeTenantId ?? '')
const roles: Array<{ value: TenantRole; label: string }> = [
  { value: 'admin', label: 'Administrateur' },
  { value: 'member', label: 'Membre' },
  { value: 'child', label: 'Enfant' },
  { value: 'guest', label: 'Invité' },
]

const messageForError = (reason: unknown): string => {
  if (reason instanceof ApiClientError) {
    if (reason.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
    if (reason.status === 403) return 'Vous n’avez pas la permission de gérer les utilisateurs.'
    if (reason.status === 409) return reason.message || 'Cette action créerait un conflit.'
    if (reason.status === 412) return 'La liste a changé. Elle va être rechargée.'
    if (reason.status === 503) return 'La liaison du compte est temporairement indisponible. Réessayez dans quelques instants.'
  }
  return reason instanceof Error ? reason.message : 'Une erreur inattendue est survenue.'
}

const load = async (): Promise<void> => {
  loading.value = true
  error.value = null
  try {
    const [membershipResult, invitationResult] = await Promise.all([
      tenantAccessService.listMemberships(tenantId.value),
      tenantAccessService.listInvitations(tenantId.value),
      householdMembers.fetchMembers(),
    ])
    members.value = membershipResult.items
    invitations.value = invitationResult.items
    etag.value = membershipResult.etag || invitationResult.etag
    if (householdMembers.error) throw new Error(householdMembers.error)
    personSelections.value = Object.fromEntries(membershipResult.items.map((membership) => [
      membership.membership_id,
      householdMembers.members.find((person) => person.membership_id === membership.membership_id)?.uuid ?? '',
    ]))
  } catch (reason) {
    error.value = messageForError(reason)
  } finally {
    loading.value = false
  }
}

const runMutation = async (action: () => Promise<void>, message: string): Promise<void> => {
  saving.value = true
  error.value = null
  success.value = null
  try {
    await action()
    success.value = message
    await load()
  } catch (reason) {
    error.value = messageForError(reason)
    if (reason instanceof ApiClientError && reason.status === 412) await load()
  } finally {
    saving.value = false
  }
}

const invite = async (): Promise<void> => {
  const email = inviteEmail.value.trim()
  if (!email) return
  await runMutation(
    () => tenantAccessService.invite(tenantId.value, etag.value, {
      email,
      role: inviteRole.value,
    }),
    `Invitation envoyée à ${email}.`,
  )
  if (!error.value) inviteEmail.value = ''
}

const changeRole = (member: TenantMembership, event: Event): void => {
  const role = (event.target as HTMLSelectElement).value as TenantRole
  if (role === member.role) return
  if (!window.confirm(`Attribuer le rôle « ${roles.find((item) => item.value === role)?.label} » à ${member.email} ?`)) {
    ;(event.target as HTMLSelectElement).value = member.role
    return
  }
  void runMutation(
    () => tenantAccessService.updateMembership(
      tenantId.value,
      member.membership_id,
      etag.value,
      { role },
    ),
    `Rôle de ${member.email} mis à jour.`,
  )
}

const toggleMembership = (member: TenantMembership): void => {
  const disabling = member.status === 'active'
  if (!window.confirm(`${disabling ? 'Désactiver' : 'Réactiver'} ${member.email} ?`)) return
  void runMutation(
    () => tenantAccessService.updateMembership(
      tenantId.value,
      member.membership_id,
      etag.value,
      { status: disabling ? 'disabled' : 'active' },
    ),
    `${member.email} ${disabling ? 'désactivé' : 'réactivé'}.`,
  )
}

const removeMembership = (member: TenantMembership): void => {
  if (!window.confirm(`Retirer ${member.email} de ce foyer ? Ses données métier resteront dans le tenant.`)) return
  void runMutation(
    () => tenantAccessService.updateMembership(
      tenantId.value,
      member.membership_id,
      etag.value,
      { status: 'removed' },
    ),
    `${member.email} a été retiré du foyer.`,
  )
}

const resend = (invitation: TenantInvitation): void => {
  void runMutation(
    () => tenantAccessService.resendInvitation(
      tenantId.value,
      invitation.invitation_id,
      etag.value,
    ),
    `Invitation renvoyée à ${invitation.email}.`,
  )
}

const cancel = (invitation: TenantInvitation): void => {
  if (!window.confirm(`Annuler l’invitation de ${invitation.email} ?`)) return
  void runMutation(
    () => tenantAccessService.cancelInvitation(
      tenantId.value,
      invitation.invitation_id,
      etag.value,
    ),
    `Invitation de ${invitation.email} annulée.`,
  )
}

const roleLabel = (role: TenantRole): string =>
  roles.find((item) => item.value === role)?.label ?? role

const linkedPerson = (membership: TenantMembership): HouseholdMember | undefined =>
  householdMembers.members.find((person) => person.membership_id === membership.membership_id)

const selectablePeople = (membership: TenantMembership): HouseholdMember[] =>
  householdMembers.members.filter(
    (person) => person.membership_id === null || person.membership_id === membership.membership_id,
  )

const hasHouseholdLinkChange = (membership: TenantMembership): boolean => (
  (personSelections.value[membership.membership_id] ?? '') !== (linkedPerson(membership)?.uuid ?? '')
)

const saveHouseholdLink = (membership: TenantMembership): void => {
  const personId = personSelections.value[membership.membership_id] ?? ''
  const current = linkedPerson(membership)
  if (current?.uuid === personId || (!current && !personId)) return

  if (!personId) {
    if (!current || !window.confirm(`Délier ${membership.email} de ${current.name} ? Les plannings resteront inchangés.`)) {
      personSelections.value = {
        ...personSelections.value,
        [membership.membership_id]: current?.uuid ?? '',
      }
      return
    }
    void runMutation(
      () => householdMembers.linkMembership(current.uuid, null, null).then(() => undefined),
      `${membership.email} n’est plus lié à une personne du foyer.`,
    )
    return
  }

  const person = householdMembers.members.find((item) => item.uuid === personId)
  if (!person) {
    personSelections.value = {
      ...personSelections.value,
      [membership.membership_id]: current?.uuid ?? '',
    }
    return
  }
  if (!window.confirm(`${current ? `Remplacer ${current.name} par ${person.name}` : `Lier ${membership.email} à ${person.name}`} ?`)) {
    personSelections.value = {
      ...personSelections.value,
      [membership.membership_id]: current?.uuid ?? '',
    }
    return
  }
  void runMutation(async () => {
    if (current) await householdMembers.linkMembership(current.uuid, null, null)
    try {
      const linkGrant = await tenantAccessService.createHouseholdLinkGrant(
        tenantId.value,
        membership.membership_id,
      )
      await householdMembers.linkMembership(person.uuid, membership.membership_id, linkGrant.grant)
    } catch (reason) {
      if (current) {
        const rollbackGrant = await tenantAccessService.createHouseholdLinkGrant(
          tenantId.value,
          membership.membership_id,
        )
        await householdMembers.linkMembership(current.uuid, membership.membership_id, rollbackGrant.grant)
      }
      throw reason
    }
  }, `${membership.email} est maintenant lié à ${person.name}.`)
}

const createPersonFor = (membership: TenantMembership): void => {
  membershipAwaitingPerson.value = membership
}

const personCreated = (person: HouseholdMember): void => {
  const membership = membershipAwaitingPerson.value
  membershipAwaitingPerson.value = null
  if (!membership) return
  void runMutation(async () => {
    const linkGrant = await tenantAccessService.createHouseholdLinkGrant(
      tenantId.value,
      membership.membership_id,
    )
    await householdMembers.linkMembership(person.uuid, membership.membership_id, linkGrant.grant)
  }, `${person.name} a été créé et lié à ${membership.email}.`)
}

const membershipStatusLabel = (status: TenantMembership['status']): string => ({
  active: 'Actif',
  invited: 'Invitation en attente',
  disabled: 'Désactivé',
  removed: 'Retiré',
})[status] ?? status

onMounted(load)
</script>

<template>
  <main class="tenant-users">
    <SettingsNavigation title="Comptes et accès" />

    <p class="tenant-users__tenant">Foyer : <strong>{{ tenantSession.activeTenant?.name }}</strong></p>

    <p v-if="error" class="tenant-users__message tenant-users__message--error" role="alert">{{ error }}</p>
    <p v-if="success" class="tenant-users__message tenant-users__message--success" role="status">{{ success }}</p>
    <p v-if="loading" class="tenant-users__message">Chargement des utilisateurs…</p>

    <template v-else>
      <section class="tenant-users__panel" aria-labelledby="members-heading">
        <div class="tenant-users__section-title">
          <div>
            <p class="tenant-users__eyebrow">{{ members.length }} accès</p>
            <h3 id="members-heading">Membres</h3>
          </div>
          <button type="button" class="tenant-users__quiet" :disabled="loading" @click="load">Actualiser</button>
        </div>
        <ul class="tenant-users__list">
          <li v-for="member in members" :key="member.membership_id">
            <div class="tenant-users__member-main">
              <div class="tenant-users__identity">
                <span class="tenant-users__avatar" aria-hidden="true">{{ member.email.slice(0, 1).toUpperCase() }}</span>
                <div>
                  <strong>{{ member.display_name || member.email }}</strong>
                  <small v-if="member.display_name">{{ member.email }}</small>
                  <span :class="['tenant-users__status', `tenant-users__status--${member.status}`]">
                    {{ membershipStatusLabel(member.status) }}
                  </span>
                </div>
              </div>
              <div class="tenant-users__person-settings">
                <label class="tenant-users__person-link">
                  <span>Profil du planning</span>
                  <select
                    v-model="personSelections[member.membership_id]"
                    :disabled="saving || member.status === 'removed'"
                  >
                    <option value="">Aucun profil lié</option>
                    <option v-for="person in selectablePeople(member)" :key="person.uuid" :value="person.uuid">
                      {{ person.name }}
                    </option>
                  </select>
                </label>
                <button
                  type="button"
                  class="tenant-users__quiet"
                  :disabled="saving || member.status === 'removed' || !hasHouseholdLinkChange(member)"
                  @click="saveHouseholdLink(member)"
                >
                  Enregistrer
                </button>
                <button
                  v-if="!linkedPerson(member) && member.status !== 'removed'"
                  type="button"
                  class="tenant-users__quiet"
                  :disabled="saving"
                  @click="createPersonFor(member)"
                >
                  Créer un profil
                </button>
              </div>
            </div>
            <div class="tenant-users__row-actions">
              <label>
                <span>Rôle</span>
                <select :value="member.role" :disabled="saving || member.status === 'removed'" @change="changeRole(member, $event)">
                  <option v-for="role in roles" :key="role.value" :value="role.value">{{ role.label }}</option>
                </select>
              </label>
              <button
                v-if="member.status === 'active' || member.status === 'disabled'"
                type="button"
                class="tenant-users__quiet"
                :disabled="saving"
                @click="toggleMembership(member)"
              >
                {{ member.status === 'active' ? 'Désactiver' : 'Réactiver' }}
              </button>
              <button
                v-if="member.status !== 'removed'"
                type="button"
                class="tenant-users__danger"
                :disabled="saving"
                @click="removeMembership(member)"
              >
                Retirer
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="tenant-users__panel" aria-labelledby="invitations-heading">
        <div>
          <p class="tenant-users__eyebrow">En attente</p>
          <h3 id="invitations-heading">Invitations</h3>
        </div>
        <p v-if="!invitations.filter((item) => item.status === 'pending').length" class="tenant-users__empty">Aucune invitation en attente.</p>
        <ul v-else class="tenant-users__list">
          <li v-for="invitation in invitations.filter((item) => item.status === 'pending')" :key="invitation.invitation_id">
            <div class="tenant-users__identity">
              <span class="tenant-users__avatar tenant-users__avatar--pending" aria-hidden="true">✉</span>
              <div>
                <strong>{{ invitation.email }}</strong>
                <small>{{ roleLabel(invitation.role) }} · expire le {{ new Date(invitation.expires_at).toLocaleDateString('fr-FR') }}</small>
              </div>
            </div>
            <div class="tenant-users__row-actions">
              <button type="button" class="tenant-users__quiet" :disabled="saving" @click="resend(invitation)">Renvoyer</button>
              <button type="button" class="tenant-users__danger" :disabled="saving" @click="cancel(invitation)">Annuler</button>
            </div>
          </li>
        </ul>
        <form class="tenant-users__invite" aria-labelledby="invite-heading" @submit.prevent="invite">
          <div class="tenant-users__invite-title">
            <p class="tenant-users__eyebrow">Nouvel accès</p>
            <h4 id="invite-heading">Inviter une personne</h4>
          </div>
          <label>
            <span>Adresse e-mail</span>
            <input v-model="inviteEmail" type="email" autocomplete="email" required placeholder="prenom@exemple.fr" />
          </label>
          <label>
            <span>Rôle</span>
            <select v-model="inviteRole">
              <option v-for="role in roles" :key="role.value" :value="role.value">{{ role.label }}</option>
            </select>
          </label>
          <button type="submit" :disabled="saving || !inviteEmail.trim()">Envoyer l’invitation</button>
        </form>
      </section>
    </template>

    <HouseholdMemberFormModal
      v-if="membershipAwaitingPerson"
      default-member-type="resident"
      @close="membershipAwaitingPerson = null"
      @saved="personCreated"
    />
  </main>
</template>

<style scoped>
.tenant-users {
  max-width: 1080px;
  margin: 0 auto;
  padding: clamp(24px, 4vw, 48px) var(--page-gutter) 72px;
}

.tenant-users__section-title,
.tenant-users__list li,
.tenant-users__row-actions,
.tenant-users__identity,
.tenant-users__person-settings,
.tenant-users__invite {
  display: flex;
  align-items: center;
}

.tenant-users__tenant {
  margin: 18px 0 24px;
  color: var(--color-text-secondary);
}

.tenant-users h2,
.tenant-users h3,
.tenant-users p {
  margin-top: 0;
}

.tenant-users__eyebrow {
  margin-bottom: 5px;
  color: var(--color-primary);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.tenant-users__panel {
  margin-top: 16px;
  padding: 22px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.tenant-users__invite {
  align-items: end;
  display: grid;
  grid-template-columns: minmax(150px, 0.8fr) minmax(220px, 1fr) minmax(150px, 0.7fr) auto;
  gap: 12px;
  margin-top: 22px;
  padding-top: 20px;
  border-top: 1px solid var(--color-border);
}

.tenant-users__invite-title h4 { margin: 0; }

.tenant-users label {
  display: grid;
  flex: 1;
  gap: 6px;
  color: var(--color-text-secondary);
  font-size: 0.78rem;
  font-weight: 650;
}

.tenant-users input,
.tenant-users select,
.tenant-users button {
  min-height: 40px;
  border-radius: var(--radius-md);
  font: inherit;
}

.tenant-users input,
.tenant-users select {
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text-primary);
}

.tenant-users button {
  padding: 8px 14px;
  border: 0;
  background: var(--color-primary);
  color: white;
  font-weight: 700;
  cursor: pointer;
}

.tenant-users button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.tenant-users__section-title {
  justify-content: space-between;
}

.tenant-users__list {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.tenant-users__list li {
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid var(--color-border);
}

.tenant-users__member-main {
  min-width: 0;
  display: grid;
  flex: 1 1 520px;
  gap: 14px;
}

.tenant-users__identity,
.tenant-users__row-actions {
  flex-wrap: wrap;
  gap: 10px;
}

.tenant-users__person-link {
  min-width: min(250px, 100%);
}

.tenant-users__person-settings {
  flex-wrap: wrap;
  gap: 10px;
  align-items: end;
}

.tenant-users__identity > div {
  display: grid;
  gap: 3px;
}

.tenant-users__identity small,
.tenant-users__empty {
  color: var(--color-text-tertiary);
}

.tenant-users__avatar {
  width: 42px;
  height: 42px;
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  background: var(--color-accent-soft);
  color: var(--color-primary-dark);
  font-weight: 800;
}

.tenant-users__avatar--pending {
  background: color-mix(in srgb, #b97819 16%, var(--color-surface));
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.tenant-users__status {
  width: fit-content;
  color: var(--color-text-secondary);
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: capitalize;
}

.tenant-users__status--active {
  color: var(--color-success);
}

.tenant-users button.tenant-users__quiet {
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-secondary);
}

.tenant-users button.tenant-users__danger {
  background: color-mix(in srgb, var(--color-danger) 12%, var(--color-surface));
  color: var(--color-danger);
}

.tenant-users__message {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
}

.tenant-users__message--error {
  background: color-mix(in srgb, var(--color-danger) 10%, var(--color-surface));
  color: var(--color-danger);
}

.tenant-users__message--success {
  background: color-mix(in srgb, var(--color-success) 10%, var(--color-surface));
  color: var(--color-success);
}

@media (max-width: 720px) {
  .tenant-users {
    padding-inline: 12px;
  }

  .tenant-users__invite,
  .tenant-users__list li {
    align-items: stretch;
    flex-direction: column;
  }

  .tenant-users__row-actions {
    width: 100%;
  }

  .tenant-users__invite { display: flex; }

  .tenant-users__row-actions label,
  .tenant-users__row-actions select,
  .tenant-users__row-actions button {
    flex: 1;
  }
}
</style>
