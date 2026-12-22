import { appConfig } from '@/config/env'

// En mode authentifié, seul un foyer renvoyé par Tenant Access peut être actif.
let activeTenantId: string | null = appConfig.authDisabled ? appConfig.tenantId : null

export const getActiveTenantId = (): string | null => activeTenantId

export const setActiveTenantId = (tenantId: string | null): void => {
  activeTenantId = tenantId
}
