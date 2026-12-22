import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiClientError } from '../src/services/apiClientError.ts'
import { discoverTenants } from '../src/services/tenantDiscovery.ts'
import type { TenantSummary } from '../src/types/tenantAccess.ts'

const tenants: TenantSummary[] = [
  { tenant_id: 'one', name: 'Foyer', roles: ['member'], status: 'active', version: 1 },
]

test('a successful empty list is final and allows the invitation flow', async () => {
  let calls = 0
  assert.deepEqual(await discoverTenants(async () => {
    calls++
    return []
  }), [])
  assert.equal(calls, 1)
})

test('recovers once with fetch when the first tenant request loses its connection', async () => {
  const calls: unknown[] = []
  const result = await discoverTenants(async adapter => {
    calls.push(adapter)
    if (calls.length === 1) throw new ApiClientError('Network Error', undefined, 'ERR_NETWORK')
    return tenants
  })
  assert.deepEqual(calls, [undefined, 'fetch'])
  assert.equal(result, tenants)
})

test('a second timeout stops discovery without a fallback household', async () => {
  let calls = 0
  const timeout = new ApiClientError('timeout', undefined, 'ETIMEDOUT')
  await assert.rejects(discoverTenants(async () => {
    calls++
    throw calls === 1 ? new ApiClientError('timeout', undefined, 'ECONNABORTED') : timeout
  }), error => error === timeout)
  assert.equal(calls, 2)
})

test('never retries HTTP responses, cancellations or unrelated errors', async () => {
  for (const failure of [
    new ApiClientError('Unauthorized', 401),
    new ApiClientError('Forbidden', 403),
    new ApiClientError('Server error', 503),
    new ApiClientError('Cancelled', undefined, 'ERR_CANCELED'),
    new Error('Network Error'),
  ]) {
    let calls = 0
    await assert.rejects(discoverTenants(async () => {
      calls++
      throw failure
    }), error => error === failure)
    assert.equal(calls, 1)
  }
})
