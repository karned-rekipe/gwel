import assert from 'node:assert/strict'
import test from 'node:test'

import { parseRuntimeConfig } from '../src/config/runtimeConfig.ts'

test('reads the public runtime configuration used by the deployment', () => {
  assert.deepEqual(
    parseRuntimeConfig({
      tenantId: 'fc880718-cfc4-57e4-b7c5-2ceaad4199af',
      keycloak: {
        baseUrl: 'https://iam.karned.bzh',
        realm: 'rekipe',
        clientId: 'gwel',
      },
    }),
    {
      tenantId: 'fc880718-cfc4-57e4-b7c5-2ceaad4199af',
      keycloak: {
        baseUrl: 'https://iam.karned.bzh',
        realm: 'rekipe',
        clientId: 'gwel',
      },
    },
  )
})

test('ignores malformed and blank runtime configuration values', () => {
  assert.deepEqual(parseRuntimeConfig(null), {})
  assert.deepEqual(
    parseRuntimeConfig({
      tenantId: '   ',
      keycloak: {
        baseUrl: 42,
        realm: '  ',
        clientId: 'gwel',
      },
    }),
    {
      keycloak: {
        clientId: 'gwel',
      },
    },
  )
})
