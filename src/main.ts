import './assets/main.css'

import { createApp, h, render } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin, type VueQueryPluginOptions } from '@tanstack/vue-query'

import App from './App.vue'
import { appConfig } from './config/env'
import { authenticatedImage } from './directives/authenticatedImage'
import router from './router'
import { scheduleServiceWorkerRegistration } from './pwa'
import { initializeAuth } from './services/auth'
import { ApiClientError } from './services/http'
import { useTenantSessionStore } from './stores/tenantSessionStore'
import TenantStartupView from './views/TenantStartupView.vue'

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
  const root = document.querySelector<HTMLDivElement>('#app')!
  // Ne monter les vues métier qu'après avoir vérifié les foyers du compte.
  for (;;) {
    render(h(TenantStartupView), root)
    try {
      await tenantSession.initialize()
      break
    } catch (error) {
      if (!(error instanceof ApiClientError)) throw error
      const failure = error.status === 401 || error.status === 403
        ? 'access'
        : error.isNetworkFailure ? 'network' : 'service'
      await new Promise<void>((retry) => {
        render(h(TenantStartupView, { failure, onRetry: retry }), root)
      })
    }
  }
  render(null, root)
  app.use(VueQueryPlugin, vueQueryOptions)
  app.use(router)
  await router.isReady()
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
