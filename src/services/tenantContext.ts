import { appConfig } from '@/config/env'

let activeTenantId: string | null = appConfig.tenantId

export const getActiveTenantId = (): string | null => activeTenantId

export const setActiveTenantId = (tenantId: string | null): void => {
  activeTenantId = tenantId
}
