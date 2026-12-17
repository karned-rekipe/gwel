<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppButton from '@/components/atoms/AppButton.vue'
import { chatService } from '@/services/chatService'
import type { OnboardingProgress } from '@/types/chat'
import {
  canContinueOnboarding,
  groupOnboardingEvidence,
  onboardingCompletedCount,
  onboardingLevelLabels,
  onboardingStatusLabels,
} from '@/utils/onboarding'

const progress = ref<OnboardingProgress | null>(null)
const loading = ref(true)
const error = ref('')

const readiness = computed(() => progress.value?.readiness ?? null)
const groups = computed(() => readiness.value ? groupOnboardingEvidence(readiness.value) : [])
const completed = computed(() => readiness.value ? onboardingCompletedCount(readiness.value) : 0)
const canContinue = computed(() => (
  progress.value ? canContinueOnboarding(progress.value.status) : false
))
const statusMessage = computed(() => (
  progress.value ? onboardingStatusLabels[progress.value.status] : ''
))

const load = async (): Promise<void> => {
  loading.value = true
  error.value = ''
  try {
    progress.value = await chatService.startOnboarding()
  } catch {
    error.value = 'La vérification de votre foyer est momentanément indisponible.'
  } finally {
    loading.value = false
  }
}

const refresh = async (): Promise<void> => {
  if (!progress.value) {
    await load()
    return
  }
  try {
    progress.value = await chatService.refreshOnboarding(progress.value.session.uuid)
    error.value = ''
  } catch {
    error.value = 'La vérification de votre foyer est momentanément indisponible.'
  }
}

const start = (): void => {
  if (!progress.value || !canContinue.value) return
  window.dispatchEvent(new CustomEvent('rekipe:start-onboarding', {
    detail: {
      sessionId: progress.value.session.uuid,
      prompt: 'Reprends la configuration de mon foyer. Vérifie ce qui est déjà prêt et pose-moi uniquement la prochaine question utile.',
    },
  }))
}

const cancel = async (): Promise<void> => {
  if (!progress.value) return
  loading.value = true
  error.value = ''
  try {
    progress.value = await chatService.cancelOnboarding(progress.value.session.uuid)
  } catch {
    error.value = 'Le parcours n’a pas pu être annulé. Aucune donnée n’a été modifiée.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
  window.addEventListener('rekipe:onboarding-refresh', refresh)
})
onBeforeUnmount(() => window.removeEventListener('rekipe:onboarding-refresh', refresh))
</script>

<template>
  <main class="onboarding-page">
    <header class="onboarding-page__hero">
      <p>Bienvenue dans Rekipe</p>
      <h1>Préparons votre foyer</h1>
      <span v-if="readiness && !readiness.ready">
        Il reste environ {{ readiness.estimated_minutes }} minutes. Vous pourrez reprendre plus tard.
      </span>
      <span v-else-if="readiness?.ready">Votre foyer est prêt.</span>
      <strong v-if="progress" class="onboarding-page__workflow-status" aria-live="polite">
        {{ statusMessage }}
      </strong>
    </header>

    <p v-if="loading" class="onboarding-page__status">Vérification en cours…</p>
    <section v-else-if="error" class="onboarding-page__notice" role="alert">
      <p>{{ error }}</p>
      <AppButton type="button" @click="load">Réessayer</AppButton>
    </section>

    <template v-else-if="readiness">
      <section class="onboarding-page__summary" aria-label="Progression">
        <strong>{{ completed }} / {{ readiness.evidence.length }}</strong>
        <span>éléments configurés</span>
      </section>

      <section
        v-for="group in groups"
        :key="group.level"
        class="onboarding-page__group"
        :aria-labelledby="`onboarding-${group.level}`"
      >
        <h2 :id="`onboarding-${group.level}`">{{ onboardingLevelLabels[group.level] }}</h2>
        <ul>
          <li v-for="item in group.items" :key="item.key" :class="`is-${item.state}`">
            <span class="onboarding-page__state" aria-hidden="true">
              {{ item.state === 'complete' ? '✓' : item.state === 'unavailable' ? '!' : '○' }}
            </span>
            <div>
              <strong>{{ item.message }}</strong>
              <small v-if="item.key === 'localized_defaults' && item.state === 'complete'">
                Français · Europe/Paris · unités métriques
              </small>
            </div>
          </li>
        </ul>
      </section>

      <footer class="onboarding-page__actions">
        <AppButton v-if="canContinue" type="button" @click="start">
          Continuer avec l’assistant
        </AppButton>
        <AppButton
          v-else-if="progress?.status === 'blocked'"
          type="button"
          @click="refresh"
        >
          Réessayer la vérification
        </AppButton>
        <AppButton
          v-else-if="progress?.status === 'cancelled'"
          type="button"
          @click="load"
        >
          Recommencer
        </AppButton>
        <AppButton
          v-else-if="progress?.status === 'applying'"
          type="button"
          disabled
        >
          Vérification en cours…
        </AppButton>
        <RouterLink v-else-if="readiness.ready" to="/recipes">Voir mes recettes</RouterLink>
        <RouterLink to="/">Plus tard</RouterLink>
        <button
          v-if="!readiness.ready && progress?.status !== 'cancelled'"
          type="button"
          class="onboarding-page__cancel"
          @click="cancel"
        >
          Annuler le parcours
        </button>
      </footer>
    </template>
  </main>
</template>

<style scoped>
.onboarding-page { max-width: 900px; margin: 0 auto; padding: 52px 24px 96px; }
.onboarding-page__hero { max-width: 680px; margin-bottom: 30px; }
.onboarding-page__hero p { margin: 0 0 8px; color: var(--color-primary-dark); font-weight: 800; text-transform: uppercase; letter-spacing: .08em; }
.onboarding-page__hero h1 { margin: 0 0 10px; color: var(--color-text-primary); font-size: clamp(2.2rem, 7vw, 4.2rem); line-height: .96; letter-spacing: -.055em; }
.onboarding-page__hero span, .onboarding-page__status { color: var(--color-text-secondary); }
.onboarding-page__workflow-status { display: block; margin-top: 8px; color: var(--color-primary-dark); }
.onboarding-page__summary { display: flex; align-items: baseline; gap: 8px; margin-bottom: 28px; }
.onboarding-page__summary strong { font-size: 1.5rem; color: var(--color-primary-dark); }
.onboarding-page__summary span { color: var(--color-text-secondary); }
.onboarding-page__group { margin-top: 26px; }
.onboarding-page__group h2 { margin: 0 0 10px; font-size: 1rem; color: var(--color-text-secondary); }
.onboarding-page__group ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.onboarding-page__group li { display: flex; gap: 14px; align-items: flex-start; padding: 16px 18px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); }
.onboarding-page__group li.is-complete { border-color: color-mix(in srgb, var(--color-success) 35%, var(--color-border)); }
.onboarding-page__group li.is-unavailable { border-color: color-mix(in srgb, var(--color-danger) 35%, var(--color-border)); }
.onboarding-page__state { width: 26px; height: 26px; display: grid; place-items: center; flex: 0 0 auto; border-radius: 50%; background: var(--color-background); color: var(--color-primary-dark); font-weight: 900; }
.onboarding-page__group div { display: grid; gap: 4px; }
.onboarding-page__group strong { color: var(--color-text-primary); }
.onboarding-page__group small { color: var(--color-text-secondary); }
.onboarding-page__actions { display: flex; align-items: center; gap: 18px; margin-top: 34px; }
.onboarding-page__actions a { color: var(--color-primary-dark); font-weight: 700; }
.onboarding-page__cancel { border: 0; background: transparent; color: var(--color-danger); font: inherit; font-weight: 700; cursor: pointer; }
.onboarding-page__notice { padding: 20px; border: 1px solid var(--color-danger); border-radius: var(--radius-lg); }

@media (max-width: 640px) {
  .onboarding-page { padding: 34px 16px 90px; }
  .onboarding-page__actions { align-items: stretch; flex-direction: column; }
}
</style>
