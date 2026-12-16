import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { appConfig } from '@/config/env'
import { setActiveTenantId } from '@/services/tenantContext'
import { tenantAccessService } from '@/services/tenantAccessService'
import type { TenantSummary } from '@/types/tenantAccess'
import { selectInitialTenantId } from './tenantSelection'

const STORAGE_KEY = 'rekipe.active_tenant_id'

export const useTenantSessionStore = defineStore('tenantSession', () => {
  const tenants = ref<TenantSummary[]>([])
  const activeTenantId = ref<string | null>(
    appConfig.authDisabled ? appConfig.tenantId : null,
  )
  const loading = ref(false)
  const error = ref<string | null>(null)

  const activeTenant = computed(
    () => tenants.value.find((tenant) => tenant.tenant_id === activeTenantId.value) ?? null,
  )
  const isAdmin = computed(() => activeTenant.value?.roles.includes('admin') ?? false)

  async function initialize(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const available = await tenantAccessService.listTenants()
      if (!available.length) {
        tenants.value = []
        activeTenantId.value = null
        setActiveTenantId(null)
        window.localStorage.removeItem(STORAGE_KEY)
        return
      }
      tenants.value = available
      const stored = window.localStorage.getItem(STORAGE_KEY)
      const selectedTenantId = selectInitialTenantId(available, stored)
      activeTenantId.value = selectedTenantId
      setActiveTenantId(selectedTenantId)
      if (selectedTenantId) {
        window.localStorage.setItem(STORAGE_KEY, selectedTenantId)
      } else {
        window.localStorage.removeItem(STORAGE_KEY)
      }
    } catch (reason) {
      if (!appConfig.authDisabled) throw reason
      tenants.value = [{
        tenant_id: appConfig.tenantId,
        name: 'Foyer de développement',
        status: 'active',
        version: 1,
        roles: ['admin'],
      }]
      activeTenantId.value = appConfig.tenantId
      setActiveTenantId(appConfig.tenantId)
      error.value = reason instanceof Error ? reason.message : 'Tenant Access indisponible'
    } finally {
      loading.value = false
    }
  }

  function switchTenant(tenantId: string): void {
    if (!tenants.value.some((tenant) => tenant.tenant_id === tenantId)) return
    activeTenantId.value = tenantId
    setActiveTenantId(tenantId)
    window.localStorage.setItem(STORAGE_KEY, tenantId)
  }

  function clearSession(): void {
    tenants.value = []
    activeTenantId.value = null
    error.value = null
    setActiveTenantId(null)
    window.localStorage.removeItem(STORAGE_KEY)
  }

  return {
    tenants,
    activeTenantId,
    activeTenant,
    isAdmin,
    loading,
    error,
    initialize,
    switchTenant,
    clearSession,
  }
})
