import type { TenantSummary } from '../types/tenantAccess'

export const selectInitialTenantId = (
  tenants: TenantSummary[],
  storedTenantId: string | null,
): string | null => {
  if (tenants.length === 1) return tenants[0]!.tenant_id
  if (!storedTenantId) return null
  return tenants.some((tenant) => tenant.tenant_id === storedTenantId)
    ? storedTenantId
    : null
}
