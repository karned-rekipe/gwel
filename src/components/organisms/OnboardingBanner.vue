<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { chatService } from '@/services/chatService'
import type { OnboardingReadiness } from '@/types/chat'

const route = useRoute()
const readiness = ref<OnboardingReadiness | null>(null)

const refresh = async (): Promise<void> => {
  try {
    readiness.value = await chatService.getOnboardingReadiness()
  } catch {
    readiness.value = null
  }
}

onMounted(() => {
  void refresh()
  window.addEventListener('rekipe:onboarding-refresh', refresh)
})
onBeforeUnmount(() => window.removeEventListener('rekipe:onboarding-refresh', refresh))
</script>

<template>
  <aside
    v-if="readiness && !readiness.ready && route.name !== 'onboarding'"
    class="onboarding-banner"
    aria-label="Configuration initiale"
  >
    <div>
      <strong>Terminons la configuration de votre foyer</strong>
      <span>Environ {{ readiness.estimated_minutes }} minutes, avec l’aide de Rekipe.</span>
    </div>
    <RouterLink :to="{ name: 'onboarding' }">Continuer</RouterLink>
  </aside>
</template>

<style scoped>
.onboarding-banner {
  max-width: 1280px;
  margin: 14px auto 0;
  padding: 14px clamp(16px, 3vw, 22px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, var(--color-border));
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-surface));
  box-shadow: var(--shadow-sm);
}

.onboarding-banner div { display: grid; gap: 3px; }
.onboarding-banner strong { color: var(--color-text-primary); }
.onboarding-banner span { color: var(--color-text-secondary); font-size: 0.9rem; }
.onboarding-banner a {
  flex: 0 0 auto;
  padding: 9px 16px;
  border-radius: 999px;
  background: var(--color-primary);
  color: white;
  font-weight: 750;
  text-decoration: none;
}

@media (max-width: 640px) {
  .onboarding-banner { margin-inline: 12px; align-items: flex-start; }
}
</style>
