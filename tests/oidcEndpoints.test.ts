import assert from 'node:assert/strict'
import test from 'node:test'

import { buildOidcEndpoint, buildOidcIssuer } from '../src/services/oidcEndpoints.ts'

const publicConfig = {
  baseUrl: 'https://keycloak.amazone.lan/',
  realm: 'rekipe',
}

test('keeps authorization and issuer on the public Keycloak origin', () => {
  assert.equal(
    buildOidcEndpoint(publicConfig, 'auth'),
    'https://keycloak.amazone.lan/realms/rekipe/protocol/openid-connect/auth',
  )
  assert.equal(
    buildOidcIssuer(publicConfig),
    'https://keycloak.amazone.lan/realms/rekipe',
  )
})

test('uses a same-origin token endpoint when development config provides one', () => {
  const config = {
    ...publicConfig,
    tokenUrl: '/api/keycloak-token',
  }

  assert.equal(buildOidcEndpoint(config, 'token'), '/api/keycloak-token')
  assert.equal(
    buildOidcEndpoint(config, 'auth'),
    'https://keycloak.amazone.lan/realms/rekipe/protocol/openid-connect/auth',
  )
})

test('falls back to the public token endpoint outside development', () => {
  assert.equal(
    buildOidcEndpoint({ ...publicConfig, tokenUrl: '  ' }, 'token'),
    'https://keycloak.amazone.lan/realms/rekipe/protocol/openid-connect/token',
  )
})

test('only the exact local proxy path can receive the code or refresh token', () => {
  for (const tokenUrl of ['https://example.org/token', '//example.org/token', '/api/keycloak-token/other']) {
    assert.throws(() => buildOidcEndpoint({ ...publicConfig, tokenUrl }, 'token'), /relais/)
  }
})
