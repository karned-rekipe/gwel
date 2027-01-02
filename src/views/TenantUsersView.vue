<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import HouseholdMemberFormModal from '@/components/planning/HouseholdMemberFormModal.vue'
import SettingsNavigation from '@/components/settings/SettingsNavigation.vue'
import { householdLinkMatches } from '@/components/settings/householdLinkResult'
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
const profileMembership = ref<TenantMembership | null>(null)
const selectedPersonId = ref('')
const roleMembership = ref<TenantMembership | null>(null)
const selectedRole = ref<TenantRole>('member')

const tenantId = computed(() => tenantSession.activeTenantId ?? '')
const visibleMembers = computed(() => members.value.filter(
  (membership) => membership.status !== 'invited' && membership.status !== 'removed',
))
const pendingInvitations = computed(() => invitations.value.filter((invitation) => invitation.status === 'pending'))
const roles: Array<{ value: TenantRole; label: string; description: string }> = [
  { value: 'admin', label: 'Administrateur', description: 'Gère les comptes et la configuration du foyer.' },
  { value: 'member', label: 'Membre', description: 'Utilise les fonctionnalités du foyer.' },
  { value: 'child', label: 'Enfant', description: 'Dispose d’un accès adapté à un enfant.' },
  { value: 'guest', label: 'Invité', description: 'Dispose d’un accès limité au foyer.' },
]

const messageForError = (reason: unknown): string => {
  if (reason instanceof ApiClientError) {
    if (reason.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
    if (reason.status === 403) return 'Vous n’avez pas la permission de gérer les utilisateurs.'
    if (reason.status === 409) return reason.message || 'Cette action créerait un conflit.'
    if (reason.status === 412) return 'La liste a changé. Elle va être rechargée.'
    if (reason.status === 503 && reason.message.includes("L'envoi est incertain")) {
      return 'L’envoi de l’invitation est incertain. Vérifiez sa réception avant de la renvoyer.'
    }
    if (reason.status === 503) return 'La liaison du compte est temporairement indisponible. Réessayez dans quelques instants.'
  }
  return reason instanceof Error ? reason.message : 'Une erreur inattendue est survenue.'
}

const load = async (): Promise<boolean> => {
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
    return true
  } catch (reason) {
    error.value = messageForError(reason)
    return false
  } finally {
    loading.value = false
  }
}

const runMutation = async (action: () => Promise<void>, message: string, confirmed?: () => boolean): Promise<boolean> => {
  saving.value = true
  error.value = null
  success.value = null
  try {
    await action()
    if (!await load()) {
      error.value = 'La modification a été envoyée, mais son résultat ne peut pas être vérifié. Actualisez la page.'
      return false
    }
    if (confirmed && !confirmed()) {
      error.value = 'L’association affichée ne correspond pas à la demande. Actualisez avant de réessayer.'
      return false
    }
    success.value = message
    return true
  } catch (reason) {
    const message = messageForError(reason)
    if (reason instanceof ApiClientError && (reason.status === 412 || reason.status === 503 || reason.isNetworkFailure)) await load()
    error.value = reason instanceof ApiClientError && reason.status === 412
      ? 'La liste a changé. Actualisez et réessayez.'
      : message
    return false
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

const openRoleModal = (member: TenantMembership): void => {
  roleMembership.value = member
  selectedRole.value = member.role
}

const closeRoleModal = (): void => {
  roleMembership.value = null
}

const saveRole = async (): Promise<void> => {
  const member = roleMembership.value
  if (!member) return
  if (selectedRole.value === member.role) {
    closeRoleModal()
    return
  }
  const updated = await runMutation(
    () => tenantAccessService.updateMembership(
      tenantId.value,
      member.membership_id,
      etag.value,
      { role: selectedRole.value },
    ),
    `Rôle de ${member.email} mis à jour.`,
  )
  if (updated) closeRoleModal()
}

const reactivateMembership = (member: TenantMembership): void => {
  void runMutation(
    () => tenantAccessService.updateMembership(
      tenantId.value,
      member.membership_id,
      etag.value,
      { status: 'active' },
    ),
    `${member.email} a été réactivé.`,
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
  if (invitation.delivery_state === 'unknown' && !window.confirm('L’envoi précédent est incertain. Vérifiez sa réception : renvoyer peut produire une deuxième notification. Continuer ?')) return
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

const householdMemberTypeLabel = (member: HouseholdMember): string =>
  member.member_type === 'resident' ? 'Membre du foyer' : 'Invité récurrent'

const openProfileModal = (membership: TenantMembership): void => {
  profileMembership.value = membership
  selectedPersonId.value = linkedPerson(membership)?.uuid ?? ''
}

const closeProfileModal = (): void => {
  profileMembership.value = null
  selectedPersonId.value = ''
}

const saveHouseholdLink = async (): Promise<void> => {
  const membership = profileMembership.value
  if (!membership) return
  const personId = selectedPersonId.value
  const current = linkedPerson(membership)
  if (current?.uuid === personId || (!current && !personId)) {
    closeProfileModal()
    return
  }

  if (!personId) {
    if (!current) return
    const updated = await runMutation(
      () => householdMembers.linkMembership(current.uuid, null, null).then(() => undefined),
      `${membership.email} n’est plus lié à une personne du foyer.`,
      () => householdLinkMatches(householdMembers.members, membership.membership_id, null),
    )
    if (updated) closeProfileModal()
    return
  }

  const person = householdMembers.members.find((item) => item.uuid === personId)
  if (!person) return
  const updated = await runMutation(async () => {
    const linkGrant = await tenantAccessService.createHouseholdLinkGrant(
      tenantId.value,
      membership.membership_id,
    )
    if (current) await householdMembers.linkMembership(current.uuid, null, null)
    try {
      await householdMembers.linkMembership(person.uuid, membership.membership_id, linkGrant.grant)
    } catch (reason) {
      if (current) {
        try {
          const rollbackGrant = await tenantAccessService.createHouseholdLinkGrant(
            tenantId.value,
            membership.membership_id,
          )
          await householdMembers.linkMembership(current.uuid, membership.membership_id, rollbackGrant.grant)
        } catch {
          throw new Error('L’association a échoué et son état n’a pas pu être rétabli. Actualisez pour vérifier le profil associé.')
        }
      }
      throw reason
    }
  }, `${membership.email} est maintenant lié à ${person.name}.`, () => householdLinkMatches(householdMembers.members, membership.membership_id, person.uuid))
  if (updated) closeProfileModal()
}

const createPersonFor = (membership: TenantMembership): void => {
  closeProfileModal()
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
  }, `${person.name} a été créé et lié à ${membership.email}.`, () => householdLinkMatches(householdMembers.members, membership.membership_id, person.uuid))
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
            <p class="tenant-users__eyebrow">{{ visibleMembers.length }} accès</p>
            <h3 id="members-heading">Comptes du foyer</h3>
          </div>
          <button type="button" class="tenant-users__quiet" :disabled="loading" @click="load">Actualiser</button>
        </div>
        <p v-if="!visibleMembers.length" class="tenant-users__empty">Aucun compte actif dans ce foyer.</p>
        <ul class="tenant-users__list">
          <li v-for="member in visibleMembers" :key="member.membership_id" class="tenant-users__member">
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

            <div class="tenant-users__member-settings">
              <div class="tenant-users__setting">
                <span>Profil du planning</span>
                <strong>{{ linkedPerson(member)?.name ?? 'Aucun profil associé' }}</strong>
                <button
                  type="button"
                  class="tenant-users__text-action"
                  :disabled="saving"
                  @click="openProfileModal(member)"
                >
                  {{ linkedPerson(member) ? 'Changer' : 'Associer' }}
                </button>
              </div>

              <div class="tenant-users__setting">
                <span>Rôle</span>
                <strong>{{ roleLabel(member.role) }}</strong>
                <button
                  type="button"
                  class="tenant-users__text-action"
                  :disabled="saving"
                  @click="openRoleModal(member)"
                >
                  Modifier
                </button>
              </div>
            </div>

            <div class="tenant-users__row-actions">
              <button
                v-if="member.status === 'disabled'"
                type="button"
                class="tenant-users__quiet"
                :disabled="saving"
                @click="reactivateMembership(member)"
              >
                Réactiver
              </button>
              <button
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
        <p v-if="!pendingInvitations.length" class="tenant-users__empty">Aucune invitation en attente.</p>
        <ul v-else class="tenant-users__list">
          <li v-for="invitation in pendingInvitations" :key="invitation.invitation_id">
            <div class="tenant-users__identity">
              <span class="tenant-users__avatar tenant-users__avatar--pending" aria-hidden="true">✉</span>
              <div>
                <strong>{{ invitation.email }}</strong>
                <small>{{ roleLabel(invitation.role) }} · expire le {{ new Date(invitation.expires_at).toLocaleDateString('fr-FR') }}</small>
                <small v-if="invitation.delivery_state === 'unknown'">Envoi incertain : vérifiez la réception avant de renvoyer.</small>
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

    <Teleport to="body">
      <div
        v-if="profileMembership"
        class="tenant-users__modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        tabindex="-1"
        @click.self="closeProfileModal"
        @keydown.esc.stop="closeProfileModal"
      >
        <section class="tenant-users__modal-panel">
          <header class="tenant-users__modal-header">
            <div>
              <p class="tenant-users__eyebrow">Profil du planning</p>
              <h2 id="profile-modal-title">Associer un profil</h2>
            </div>
            <button type="button" class="tenant-users__modal-close" aria-label="Fermer" @click="closeProfileModal">×</button>
          </header>
          <p class="tenant-users__modal-description">
            Choisissez le profil qui correspond à <strong>{{ profileMembership.email }}</strong>.
          </p>
          <p v-if="error" class="tenant-users__message tenant-users__message--error" role="alert">{{ error }}</p>
          <div v-if="selectablePeople(profileMembership).length" class="tenant-users__choices">
            <button
              v-for="person in selectablePeople(profileMembership)"
              :key="person.uuid"
              type="button"
              :class="['tenant-users__choice', { 'tenant-users__choice--selected': selectedPersonId === person.uuid }]"
              :aria-pressed="selectedPersonId === person.uuid"
              @click="selectedPersonId = person.uuid"
            >
              <span class="tenant-users__profile-avatar" :style="{ backgroundColor: person.color }" aria-hidden="true">
                {{ person.name.slice(0, 1).toLocaleUpperCase('fr-FR') }}
              </span>
              <span>
                <strong>{{ person.name }}</strong>
                <small>{{ householdMemberTypeLabel(person) }}</small>
              </span>
              <span v-if="selectedPersonId === person.uuid" class="tenant-users__choice-check" aria-hidden="true">✓</span>
            </button>
          </div>
          <p v-else class="tenant-users__empty">Tous les profils sont déjà associés à un compte.</p>
          <button type="button" class="tenant-users__create-profile" @click="createPersonFor(profileMembership)">
            <span aria-hidden="true">＋</span>
            Créer un nouveau profil
          </button>
          <footer class="tenant-users__modal-actions">
            <button
              v-if="linkedPerson(profileMembership)"
              type="button"
              class="tenant-users__danger tenant-users__modal-unlink"
              :disabled="saving"
              @click="selectedPersonId = ''; saveHouseholdLink()"
            >
              Dissocier
            </button>
            <span v-else></span>
            <div>
              <button type="button" class="tenant-users__quiet" @click="closeProfileModal">Annuler</button>
              <button
                type="button"
                :disabled="saving || !selectedPersonId || selectedPersonId === linkedPerson(profileMembership)?.uuid"
                @click="saveHouseholdLink"
              >
                {{ saving ? 'Association…' : 'Associer' }}
              </button>
            </div>
          </footer>
        </section>
      </div>

      <div
        v-if="roleMembership"
        class="tenant-users__modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-modal-title"
        tabindex="-1"
        @click.self="closeRoleModal"
        @keydown.esc.stop="closeRoleModal"
      >
        <section class="tenant-users__modal-panel tenant-users__modal-panel--role">
          <header class="tenant-users__modal-header">
            <div>
              <p class="tenant-users__eyebrow">Droits d’accès</p>
              <h2 id="role-modal-title">Choisir un rôle</h2>
            </div>
            <button type="button" class="tenant-users__modal-close" aria-label="Fermer" @click="closeRoleModal">×</button>
          </header>
          <p class="tenant-users__modal-description">
            Définissez ce que <strong>{{ roleMembership.email }}</strong> peut faire dans ce foyer.
          </p>
          <div class="tenant-users__choices">
            <button
              v-for="role in roles"
              :key="role.value"
              type="button"
              :class="['tenant-users__choice', { 'tenant-users__choice--selected': selectedRole === role.value }]"
              :aria-pressed="selectedRole === role.value"
              @click="selectedRole = role.value"
            >
              <span>
                <strong>{{ role.label }}</strong>
                <small>{{ role.description }}</small>
              </span>
              <span v-if="selectedRole === role.value" class="tenant-users__choice-check" aria-hidden="true">✓</span>
            </button>
          </div>
          <footer class="tenant-users__modal-actions tenant-users__modal-actions--end">
            <button type="button" class="tenant-users__quiet" @click="closeRoleModal">Annuler</button>
            <button type="button" :disabled="saving" @click="saveRole">
              {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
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

.tenant-users__list li.tenant-users__member {
  display: grid;
  grid-template-columns: minmax(220px, 1.15fr) minmax(330px, 1.6fr) auto;
  padding-block: 18px;
}

.tenant-users__identity,
.tenant-users__row-actions {
  flex-wrap: wrap;
  gap: 10px;
}

.tenant-users__identity {
  min-width: 0;
}

.tenant-users__identity strong,
.tenant-users__identity small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tenant-users__identity > div {
  min-width: 0;
  display: grid;
  gap: 3px;
}

.tenant-users__member-settings {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(170px, 1fr) minmax(130px, 0.7fr);
  gap: 12px;
}

.tenant-users__setting {
  min-width: 0;
  display: grid;
  align-content: center;
  gap: 3px;
  padding-left: 16px;
  border-left: 1px solid var(--color-border);
}

.tenant-users__setting > span {
  color: var(--color-text-tertiary);
  font-size: 0.72rem;
  font-weight: 650;
}

.tenant-users__setting > strong {
  overflow: hidden;
  color: var(--color-text-primary);
  font-size: 0.9rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tenant-users button.tenant-users__text-action {
  width: fit-content;
  min-height: auto;
  padding: 2px 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 0.78rem;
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

button.tenant-users__quiet {
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-secondary);
}

button.tenant-users__danger {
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

.tenant-users__modal {
  position: fixed;
  inset: 0;
  z-index: 250;
  overflow: auto;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.46);
}

.tenant-users__modal-panel {
  width: min(560px, 100%);
  display: grid;
  gap: 18px;
  padding: 24px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
}

.tenant-users__modal-panel--role {
  width: min(520px, 100%);
}

.tenant-users__modal-header,
.tenant-users__modal-actions,
.tenant-users__modal-actions > div {
  display: flex;
  align-items: center;
}

.tenant-users__modal-header,
.tenant-users__modal-actions {
  justify-content: space-between;
  gap: 16px;
}

.tenant-users__modal-header h2,
.tenant-users__modal-header p,
.tenant-users__modal-description {
  margin: 0;
}

.tenant-users__modal-header h2 {
  font-size: 1.35rem;
}

.tenant-users__modal-description {
  color: var(--color-text-secondary);
  line-height: 1.5;
}

.tenant-users__modal button {
  min-height: 40px;
  padding: 8px 14px;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: white;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.tenant-users__modal button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.tenant-users__modal button.tenant-users__modal-close {
  width: 40px;
  padding: 0;
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-primary);
  font-size: 1.35rem;
}

.tenant-users__choices {
  display: grid;
  gap: 8px;
}

.tenant-users__modal button.tenant-users__choice {
  width: 100%;
  min-height: 64px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 13px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text-primary);
  text-align: left;
}

.tenant-users__modal button.tenant-users__choice:hover,
.tenant-users__modal button.tenant-users__choice--selected {
  border-color: var(--color-primary);
  background: var(--color-accent-soft);
}

.tenant-users__choice > span:nth-child(2):not(.tenant-users__choice-check),
.tenant-users__choice > span:first-child:not(.tenant-users__profile-avatar) {
  min-width: 0;
  display: grid;
  flex: 1;
  gap: 3px;
}

.tenant-users__choice small {
  color: var(--color-text-secondary);
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.35;
}

.tenant-users__profile-avatar {
  width: 40px;
  height: 40px;
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: white;
  font-weight: 800;
}

.tenant-users__choice-check {
  width: 24px;
  height: 24px;
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  background: var(--color-primary);
  color: white;
}

.tenant-users__modal button.tenant-users__create-profile {
  justify-self: start;
  padding-inline: 0;
  background: transparent;
  color: var(--color-primary);
}

.tenant-users__modal-actions {
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}

.tenant-users__modal-actions > div {
  gap: 10px;
}

.tenant-users__modal-actions--end {
  justify-content: flex-end;
}

@media (max-width: 900px) {
  .tenant-users__list li.tenant-users__member {
    grid-template-columns: minmax(220px, 1fr) minmax(300px, 1.4fr);
  }

  .tenant-users__member > .tenant-users__row-actions {
    grid-column: 2;
    justify-content: flex-end;
  }
}

@media (max-width: 720px) {
  .tenant-users {
    padding-inline: 12px;
  }

  .tenant-users__invite,
  .tenant-users__list li,
  .tenant-users__list li.tenant-users__member {
    align-items: stretch;
    display: flex;
    flex-direction: column;
  }

  .tenant-users__member-settings {
    grid-template-columns: 1fr;
  }

  .tenant-users__setting {
    padding: 10px 0 0;
    border-top: 1px solid var(--color-border);
    border-left: 0;
  }

  .tenant-users__row-actions {
    width: 100%;
  }

  .tenant-users__invite { display: flex; }

  .tenant-users__row-actions button {
    flex: 1;
  }

  .tenant-users__member > .tenant-users__row-actions {
    justify-content: stretch;
  }

  .tenant-users__modal {
    align-items: end;
    padding: 12px;
  }

  .tenant-users__modal-panel {
    max-height: calc(100dvh - 24px);
    overflow: auto;
    padding: 20px 16px;
  }

  .tenant-users__modal-actions,
  .tenant-users__modal-actions > div {
    align-items: stretch;
    flex-direction: column-reverse;
  }

  .tenant-users__modal-actions > div,
  .tenant-users__modal-actions button {
    width: 100%;
  }
}
</style>
