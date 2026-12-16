<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { changeAccount, refreshAuthentication } from '@/services/auth'
import { tenantAccessService } from '@/services/tenantAccessService'
import type { PendingTenantInvitation } from '@/types/tenantAccess'

const invitations = ref<PendingTenantInvitation[]>([])
const loading = ref(true)
const accepting = ref<string | null>(null)
const error = ref<string | null>(null)

const load = async (): Promise<void> => {
  loading.value = true
  error.value = null
  try {
    invitations.value = await tenantAccessService.listPendingInvitations()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Chargement des invitations impossible.'
  } finally {
    loading.value = false
  }
}

const accept = async (invitation: PendingTenantInvitation): Promise<void> => {
  accepting.value = invitation.invitation_id
  error.value = null
  try {
    await tenantAccessService.acceptInvitation(invitation.invitation_id)
    await refreshAuthentication()
    window.location.assign('/')
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Acceptation de l’invitation impossible.'
    await load()
  } finally {
    accepting.value = null
  }
}

const handleChangeAccount = (): void => {
  void changeAccount()
}

onMounted(load)
</script>

<template>
  <main class="invitation-page">
    <section class="invitation-page__card">
      <h1>Invitation</h1>

      <p v-if="error" class="invitation-page__error" role="alert">{{ error }}</p>
      <p v-if="loading">Recherche des invitations…</p>
      <div v-else-if="!invitations.length" class="invitation-page__empty">
        <p>Vous n'avez pas d'invitation pour le moment !</p>
        <p>Vous pouvez vous connecter avec votre adresse e-mail.</p>
        <button type="button" class="invitation-page__secondary" @click="handleChangeAccount">
          Changer de compte
        </button>
      </div>
      <ul v-else>
        <li v-for="invitation in invitations" :key="invitation.invitation_id">
          <div>
            <strong>{{ invitation.tenant_name }}</strong>
            <span>Rôle {{ invitation.role }} · valable jusqu’au {{ new Date(invitation.expires_at).toLocaleDateString('fr-FR') }}</span>
          </div>
          <button type="button" :disabled="accepting !== null" @click="accept(invitation)">
            {{ accepting === invitation.invitation_id ? 'Acceptation…' : 'Rejoindre ce foyer' }}
          </button>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.invitation-page {
  min-height: calc(100dvh - 72px);
  display: grid;
  place-items: center;
  padding: 24px var(--page-gutter);
}

.invitation-page__card {
  width: min(100%, 680px);
  padding: clamp(22px, 5vw, 42px);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-md);
}

.invitation-page__card h1,
.invitation-page__card p {
  margin-top: 0;
}

.invitation-page__card ul {
  display: grid;
  gap: 12px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}

.invitation-page__card li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.invitation-page__card li div {
  display: grid;
  gap: 4px;
}

.invitation-page__card li span,
.invitation-page__empty p {
  color: var(--color-text-secondary);
}

.invitation-page__empty {
  display: grid;
  justify-items: start;
  gap: 10px;
}

.invitation-page__empty p {
  margin-bottom: 0;
}

.invitation-page__card button {
  min-height: 42px;
  padding: 9px 14px;
  border: 0;
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: white;
  font: inherit;
  font-weight: 750;
}

.invitation-page__card .invitation-page__secondary {
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-primary);
}

.invitation-page__card .invitation-page__secondary:hover {
  background: var(--color-accent-soft);
}

.invitation-page__error {
  color: var(--color-danger);
}

@media (max-width: 560px) {
  .invitation-page__card li {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
