import assert from 'node:assert/strict'
import test from 'node:test'

import { selectInitialTenantId } from '../src/stores/tenantSelection.ts'
import type { TenantSummary } from '../src/types/tenantAccess.ts'

const tenant = (tenantId: string): TenantSummary => ({
  tenant_id: tenantId,
  name: `Tenant ${tenantId}`,
  status: 'active' as const,
  version: 1,
  roles: ['member'],
})

test('selects the only available tenant', () => {
  assert.equal(selectInitialTenantId([tenant('one')], null), 'one')
})

test('requires an explicit first choice when several tenants are available', () => {
  assert.equal(selectInitialTenantId([tenant('one'), tenant('two')], null), null)
})

test('restores a valid previous choice', () => {
  assert.equal(
    selectInitialTenantId([tenant('one'), tenant('two')], 'two'),
    'two',
  )
})

test('rejects a stale tenant choice', () => {
  assert.equal(
    selectInitialTenantId([tenant('one'), tenant('two')], 'removed'),
    null,
  )
})
