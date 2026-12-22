<script setup lang="ts">
import AppButton from '@/components/atoms/AppButton.vue'
import AppLoader from '@/components/atoms/AppLoader.vue'
import { changeAccount } from '@/services/auth'

defineProps<{ failure?: 'network' | 'access' | 'service' }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <main class="startup">
    <section>
      <img src="/brand/karned-icon.svg" width="48" height="48" alt="Rekipe">
      <template v-if="failure">
        <div role="alert">
          <h1>Impossible de charger vos foyers</h1>
          <p v-if="failure === 'network'">
            La connexion a été interrompue. Vérifiez votre réseau ou votre VPN, puis réessayez.
          </p>
          <p v-else-if="failure === 'access'">
            L’accès a été refusé. Reconnectez-vous avec un compte autorisé.
          </p>
          <p v-else>Le service des foyers est indisponible. Réessayez dans un instant.</p>
        </div>
        <AppButton v-if="failure === 'access'" @click="changeAccount">Se reconnecter</AppButton>
        <AppButton v-else @click="$emit('retry')">Réessayer</AppButton>
      </template>
      <template v-else>
        <AppLoader />
        <p>Chargement de vos foyers…</p>
      </template>
    </section>
  </main>
</template>

<style scoped>
.startup {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: var(--spacing-lg);
  text-align: center;
}

section {
  max-width: 26rem;
}

h1 {
  margin: var(--spacing-md) 0;
  font: 700 1.75rem/1.2 var(--font-editorial);
}

p {
  margin: 0 0 var(--spacing-lg);
  color: var(--color-text-secondary);
}
</style>
