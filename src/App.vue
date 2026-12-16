<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import PlanningSettingsModal, {
  type PlanningSettingsSection,
} from '@/components/planning/PlanningSettingsModal.vue'
import ChatAssistant from '@/components/organisms/ChatAssistant.vue'
import AccountMenu from '@/components/organisms/AccountMenu.vue'
import { changeAccount, getCurrentIdentity, logout, observeRemoteLogout } from '@/services/auth'
import { useTenantSessionStore } from '@/stores/tenantSessionStore'

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const tenantSession = useTenantSessionStore()
const accountIdentity = getCurrentIdentity()
const isMenuOpen = ref(false)
const planningSettingsSections: PlanningSettingsSection[] = ['hub', 'people', 'vacations', 'attendance', 'meals']

const isPlanningRoute = computed(() => String(route.name).startsWith('planning-'))
const settingsLabel = computed(() => (isPlanningRoute.value ? 'Configuration planning' : 'Réglages'))
const planningSettingsSection = computed<PlanningSettingsSection | null>(() => {
  const value = String(route.query.settings ?? '')
  return isPlanningRoute.value && planningSettingsSections.includes(value as PlanningSettingsSection)
    ? value as PlanningSettingsSection
    : null
})
const isSettingsRoute = computed(() => (
  isPlanningRoute.value
    ? planningSettingsSection.value !== null
    : String(route.name).startsWith('settings-')
      || ['ingredient-settings', 'tags-home', 'tags-detail'].includes(String(route.name))
))

const setPlanningSettingsSection = (section: PlanningSettingsSection | null): void => {
  const query = { ...route.query }
  if (section) query.settings = section
  else delete query.settings
  void router.push({ query })
}

const closeMenu = (): void => {
  isMenuOpen.value = false
}

const toggleMenu = (): void => {
  isMenuOpen.value = !isMenuOpen.value
}

const switchTenant = (event: Event): void => {
  const tenantId = (event.target as HTMLSelectElement).value
  if (!tenantId || tenantId === tenantSession.activeTenantId) return
  tenantSession.switchTenant(tenantId)
  queryClient.clear()
  window.location.assign('/')
}

const purgeUserState = (): void => {
  queryClient.clear()
  tenantSession.clearSession()
}

const handleLogout = (): void => {
  purgeUserState()
  void logout()
}

const handleChangeAccount = (): void => {
  purgeUserState()
  void changeAccount()
}

let stopLogoutObservation: (() => void) | null = null
onMounted(() => {
  stopLogoutObservation = observeRemoteLogout(() => {
    purgeUserState()
    window.location.replace('/')
  })
})
onBeforeUnmount(() => stopLogoutObservation?.())

watch(
  () => route.fullPath,
  () => {
    closeMenu()
  },
)

</script>

<template>
  <div class="app-shell">
    <header class="app-shell__header">
      <nav class="app-shell__nav" aria-label="Navigation principale">
        <button
          type="button"
          class="app-shell__menu-button"
          :aria-expanded="isMenuOpen"
          :aria-label="isMenuOpen ? 'Fermer la navigation' : 'Ouvrir la navigation'"
          aria-controls="app-navigation"
          :class="{ 'app-shell__menu-button--active': isMenuOpen }"
          @click="toggleMenu"
        >
          <span aria-hidden="true"></span>
          <span aria-hidden="true"></span>
          <span aria-hidden="true"></span>
        </button>

        <div class="app-shell__brand">
          <RouterLink to="/" class="app-shell__logo">
            <span class="app-shell__logo-mark">R</span>
            <span>
              <span class="app-shell__logo-title">Rekipe</span>
            </span>
          </RouterLink>
        </div>

        <div
          v-if="tenantSession.activeTenantId"
          id="app-navigation"
          :class="['app-shell__links', { 'app-shell__links--open': isMenuOpen }]"
        >
          <RouterLink
            to="/"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Aujourd’hui
          </RouterLink>
          <RouterLink
            to="/recipes"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Recettes
          </RouterLink>
          <RouterLink
            to="/planning"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Planning
          </RouterLink>
          <RouterLink
            to="/planning/preparations"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            À préparer
          </RouterLink>
          <RouterLink
            to="/ingredients"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Ingrédients
          </RouterLink>
          <RouterLink
            to="/equipment"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Équipements
          </RouterLink>
          <RouterLink
            to="/shopping"
            class="app-shell__link"
            active-class="app-shell__link--active"
            @click="closeMenu"
          >
            Courses
          </RouterLink>
        </div>

        <div
          v-if="tenantSession.activeTenantId || accountIdentity"
          class="app-shell__actions"
        >
          <label v-if="tenantSession.tenants.length > 1" class="app-shell__tenant-selector">
            <span>Foyer</span>
            <select
              :value="tenantSession.activeTenantId"
              aria-label="Changer de foyer"
              @change="switchTenant"
            >
              <option
                v-for="tenant in tenantSession.tenants"
                :key="tenant.tenant_id"
                :value="tenant.tenant_id"
              >
                {{ tenant.name }}
              </option>
            </select>
          </label>
          <button
            v-if="tenantSession.activeTenantId && isPlanningRoute"
            type="button"
            :class="['app-shell__icon-link', { 'app-shell__icon-link--active': isSettingsRoute }]"
            :aria-label="settingsLabel"
            :title="settingsLabel"
            @click="setPlanningSettingsSection('hub')"
          >
            <span aria-hidden="true">⚙</span>
          </button>
          <RouterLink
            v-else-if="tenantSession.activeTenantId"
            :to="{ name: 'settings-home' }"
            :class="['app-shell__icon-link', { 'app-shell__icon-link--active': isSettingsRoute }]"
            :aria-label="settingsLabel"
            :title="settingsLabel"
          >
            <span aria-hidden="true">⚙</span>
          </RouterLink>
          <AccountMenu
            v-if="accountIdentity"
            :identity="accountIdentity"
            :tenant-name="tenantSession.activeTenant?.name ?? null"
            :roles="tenantSession.activeTenant?.roles ?? []"
            @change-account="handleChangeAccount"
            @logout="handleLogout"
          />
        </div>
      </nav>
      <button
        v-if="isMenuOpen"
        type="button"
        class="app-shell__menu-backdrop"
        aria-label="Fermer la navigation"
        @click="closeMenu"
      ></button>
    </header>

    <RouterView />
    <PlanningSettingsModal
      v-if="tenantSession.activeTenantId && planningSettingsSection"
      :section="planningSettingsSection"
      @close="setPlanningSettingsSection(null)"
      @navigate="setPlanningSettingsSection"
    />
    <ChatAssistant v-if="tenantSession.activeTenantId" />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  background: transparent;
}

.app-shell__header {
  position: sticky;
  top: 0;
  z-index: 100;
  background: color-mix(in srgb, var(--color-background) 86%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--color-primary) 14%, var(--color-border));
  backdrop-filter: saturate(180%) blur(20px);
}

.app-shell__nav {
  position: relative;
  z-index: 130;
  max-width: 1320px;
  margin: 0 auto;
  padding: 10px clamp(16px, 4vw, 24px);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
}

.app-shell__brand {
  grid-column: 1;
  min-width: 0;
}

.app-shell__logo {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--color-text-primary);
  text-decoration: none;
}

.app-shell__logo:hover {
  color: var(--color-text-primary);
  text-decoration: none;
}

.app-shell__logo-mark {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border));
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-primary-dark);
  font-size: 0.9rem;
  font-weight: 800;
  box-shadow: var(--shadow-sm);
}

.app-shell__logo-title {
  display: block;
  font-size: 1.05rem;
  font-weight: 750;
  letter-spacing: -0.025em;
}

.app-shell__links {
  grid-column: 2;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.app-shell__actions {
  grid-column: 3;
  display: flex;
  align-items: center;
  justify-self: end;
  gap: 8px;
}

.app-shell__tenant-selector {
  display: grid;
  gap: 2px;
  color: var(--color-text-tertiary);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.app-shell__tenant-selector select {
  max-width: 180px;
  min-height: 34px;
  padding: 5px 28px 5px 9px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 650;
  letter-spacing: normal;
  text-transform: none;
}

.app-shell__link {
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  font-size: 0.92rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: color var(--transition-base), background var(--transition-base);
}

.app-shell__link {
  color: var(--color-text-secondary);
  background: transparent;
}

.app-shell__link:hover,
.app-shell__link--active {
  color: var(--color-primary-dark);
  background: var(--color-accent-soft);
  text-decoration: none;
}

.app-shell__icon-link,
.app-shell__menu-button {
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  background: transparent;
  font: inherit;
  padding: 0;
  text-decoration: none;
  transition: color var(--transition-base), background var(--transition-base), border-color var(--transition-base);
}

.app-shell__icon-link:hover,
.app-shell__icon-link--active,
.app-shell__menu-button:hover,
.app-shell__menu-button--active {
  color: var(--color-primary-dark);
  background: var(--color-accent-soft);
  text-decoration: none;
}

.app-shell__link:focus-visible,
.app-shell__icon-link:focus-visible,
.app-shell__menu-button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.app-shell__menu-button {
  grid-column: 1;
  display: none;
  cursor: pointer;
}

.app-shell__menu-button span {
  width: 16px;
  height: 2px;
  display: block;
  border-radius: 999px;
  background: currentColor;
}

.app-shell__menu-button {
  flex-direction: column;
  gap: 4px;
}

.app-shell__menu-backdrop {
  display: none;
}

@media (max-width: 820px) {
  .app-shell__nav {
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 10px 12px;
  }

  .app-shell__brand {
    grid-column: 2;
    grid-row: 1;
  }

  .app-shell__actions {
    grid-column: 3;
    grid-row: 1;
  }

  .app-shell__links {
    position: absolute;
    z-index: 120;
    top: calc(100% + 8px);
    left: clamp(16px, 4vw, 24px);
    right: clamp(16px, 4vw, 24px);
    display: none;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    padding: 8px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: var(--shadow-lg);
  }

  .app-shell__links--open {
    display: flex;
  }

  .app-shell__link {
    justify-content: flex-start;
    min-height: 42px;
  }

  .app-shell__menu-button {
    grid-row: 1;
    display: inline-flex;
  }

  .app-shell__menu-backdrop {
    position: fixed;
    z-index: 90;
    inset: 0;
    display: block;
    border: 0;
    background: transparent;
    cursor: default;
  }
}

@media (min-width: 821px) {
  .app-shell__links {
    display: flex !important;
  }
}

@media (max-width: 360px) {
  .app-shell__logo-title {
    display: none;
  }
}
</style>
