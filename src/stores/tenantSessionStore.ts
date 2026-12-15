import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { appConfig } from '@/config/env'
import { setActiveTenantId } from '@/services/tenantContext'
import { tenantAccessService } from '@/services/tenantAccessService'
import type { TenantSummary } from '@/types/tenantAccess'

const STORAGE_KEY = 'rekipe.active_tenant_id'

export const useTenantSessionStore = defineStore('tenantSession', () => {
  const tenants = ref<TenantSummary[]>([])
  const activeTenantId = ref(appConfig.tenantId)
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
      if (!available.length && window.location.pathname.startsWith('/invitations')) {
        tenants.value = []
        return
      }
      if (!available.length) throw new Error('Aucun foyer actif n’est associé à ce compte.')
      tenants.value = available
      const stored = window.localStorage.getItem(STORAGE_KEY)
      const selected = available.find((tenant) => tenant.tenant_id === stored) ?? available[0]!
      activeTenantId.value = selected.tenant_id
      setActiveTenantId(selected.tenant_id)
      window.localStorage.setItem(STORAGE_KEY, selected.tenant_id)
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

  return {
    tenants,
    activeTenantId,
    activeTenant,
    isAdmin,
    loading,
    error,
    initialize,
    switchTenant,
  }
})
