import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin, type VueQueryPluginOptions } from '@tanstack/vue-query'

import App from './App.vue'
import { appConfig } from './config/env'
import { authenticatedImage } from './directives/authenticatedImage'
import router from './router'
import { scheduleServiceWorkerRegistration } from './pwa'
import { initializeAuth } from './services/auth'
import { useTenantSessionStore } from './stores/tenantSessionStore'

// Configuration de Vue Query
const vueQueryOptions: VueQueryPluginOptions = {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000, // 5 minutes - données considérées fraîches
        gcTime: 10 * 60 * 1000, // 10 minutes - durée de cache (anciennement cacheTime)
        refetchOnWindowFocus: true, // Rafraîchir au focus de la fenêtre
        retry: 1 // 1 seule tentative en cas d'échec
      },
      mutations: {
        retry: 0 // Pas de retry pour les mutations
      }
    }
  }
}

const bootstrap = async (): Promise<void> => {
  if (
    !appConfig.authDisabled
    && import.meta.env.PROD
    && !appConfig.keycloak.baseUrl.startsWith('https://')
  ) {
    throw new Error('La configuration OIDC partagée doit utiliser une URL Keycloak HTTPS.')
  }
  await initializeAuth()

  const app = createApp(App)
  const pinia = createPinia()
  app.use(pinia)
  const tenantSession = useTenantSessionStore(pinia)
  await tenantSession.initialize()
  app.use(VueQueryPlugin, vueQueryOptions)
  app.use(router)
  if (!tenantSession.tenants.length && router.currentRoute.value.name !== 'invitations') {
    await router.replace({ name: 'invitations' })
  }
  app.directive('auth-src', authenticatedImage)
  app.mount('#app')

  if (import.meta.env.PROD) scheduleServiceWorkerRegistration()
}

void bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Impossible d'initialiser l'application"
  const root = document.querySelector<HTMLDivElement>('#app')
  if (root) {
    root.textContent = message
  }
})
