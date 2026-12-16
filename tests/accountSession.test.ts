import assert from 'node:assert/strict'
import test from 'node:test'

import {
  accountIdentityFromToken,
  accountInitials,
} from '../src/services/accountIdentity.ts'
import { buildEndSessionUrl } from '../src/services/oidcLogout.ts'
import { clearUserScopedStorage } from '../src/services/userScopedStorage.ts'

class MemoryStorage {
  private values = new Map<string, string>()

  get length(): number {
    return this.values.size
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const token = (claims: Record<string, unknown>): string => (
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`
)

test('derives a minimal account identity without exposing raw claims', () => {
  const identity = accountIdentityFromToken(token({
    sub: 'stable-subject',
    name: 'Jeanne Martin',
    preferred_username: 'jeanne',
    email: 'jeanne@example.test',
    rekipe_tenants: { sensitive: 'not-returned' },
  }))

  assert.deepEqual(identity, {
    subject: 'stable-subject',
    displayName: 'Jeanne Martin',
    email: 'jeanne@example.test',
    preferredUsername: 'jeanne',
    initials: 'JM',
  })
  assert.equal(accountIdentityFromToken('malformed'), null)
  assert.equal(accountInitials('jeanne@example.test'), 'JT')
})

test('builds a bounded Keycloak end-session URL', () => {
  const url = new URL(buildEndSessionUrl({
    baseUrl: 'https://keycloak.amazone.lan/',
    realm: 'rekipe',
    clientId: 'gwel',
    postLogoutRedirectUri: 'https://rekipe.amazone.lan/',
    idToken: 'id-token',
  }))

  assert.equal(
    url.origin + url.pathname,
    'https://keycloak.amazone.lan/realms/rekipe/protocol/openid-connect/logout',
  )
  assert.equal(url.searchParams.get('client_id'), 'gwel')
  assert.equal(url.searchParams.get('id_token_hint'), 'id-token')
  assert.equal(url.searchParams.get('post_logout_redirect_uri'), 'https://rekipe.amazone.lan/')
  assert.equal(url.searchParams.has('refresh_token'), false)

  const loggedOut = new URL(buildEndSessionUrl({
    baseUrl: 'https://keycloak.amazone.lan/',
    realm: 'rekipe',
    clientId: 'gwel',
    idToken: 'id-token',
  }))
  assert.equal(loggedOut.searchParams.has('post_logout_redirect_uri'), false)
})

test('purges tenant-scoped browser data while preserving unrelated state', () => {
  const storage = new MemoryStorage()
  storage.setItem('rekipe.active_tenant_id', 'tenant-a')
  storage.setItem('rekipe.chat.session.tenant-a', 'chat-id')
  storage.setItem('rekipe:recipe-catalog:v1', 'private-catalog')
  storage.setItem('rekipe.oidc_transaction.state', 'transaction')
  storage.setItem('rekipe.logout_at', 'broadcast-marker')
  storage.setItem('unrelated.preference', 'preserved')

  clearUserScopedStorage(storage)

  assert.equal(storage.getItem('rekipe.active_tenant_id'), null)
  assert.equal(storage.getItem('rekipe.chat.session.tenant-a'), null)
  assert.equal(storage.getItem('rekipe:recipe-catalog:v1'), null)
  assert.equal(storage.getItem('rekipe.oidc_transaction.state'), null)
  assert.equal(storage.getItem('rekipe.logout_at'), 'broadcast-marker')
  assert.equal(storage.getItem('unrelated.preference'), 'preserved')
})
