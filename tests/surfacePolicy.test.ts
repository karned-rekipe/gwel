import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

interface SurfacePolicy {
  default: string
  shell: { business_data: boolean; bootstrap: string }
  routes: Array<{ path: string; access: string }>
  proxies: Array<{ path: string; access: string }>
}

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

const extract = (value: string, expression: RegExp): string[] =>
  [...value.matchAll(expression)].map((match) => match[1]!).sort()

test('classifies every Gwel route and proxy with deny by default', async () => {
  const [router, vite, rawPolicy] = await Promise.all([
    source('../src/router/index.ts'),
    source('../vite.config.ts'),
    source('../security/surface-policy.json'),
  ])
  const policy = JSON.parse(rawPolicy) as SurfacePolicy

  assert.equal(policy.default, 'deny')
  assert.equal(policy.shell.business_data, false)
  assert.equal(policy.shell.bootstrap, 'oidc-before-app-mount')
  assert.deepEqual(
    policy.routes.map((surface) => surface.path).sort(),
    extract(router, /path: '([^']+)'/g),
  )
  assert.deepEqual(
    policy.proxies.map((surface) => surface.path).sort(),
    extract(vite, /'(\/api\/[^']+)': \{/g),
  )
  assert.ok(policy.routes.every((surface) => surface.access !== 'anonymous'))
  assert.ok(
    policy.proxies.every((surface) => (
      ['bearer', 'oauth-resource', 'oidc-public-client'].includes(surface.access)
    )),
  )
  assert.deepEqual(
    policy.proxies
      .filter((surface) => surface.access === 'oidc-public-client')
      .map((surface) => surface.path),
    ['/api/keycloak-token'],
  )
  assert.doesNotMatch(vite, /KEYCLOAK_TOKEN_PROXY_TLS_VERIFY/)
  assert.doesNotMatch(vite, /secure:\s*false/)
  assert.match(vite, /KEYCLOAK_TOKEN_PROXY_CA_FILE/)
  assert.match(vite, /readFileSync\(keycloakTokenProxyCaFile, 'utf8'\)/)
  assert.ok(
    policy.proxies
      .filter((surface) => surface.path.endsWith('-mcp') || surface.path === '/api/mcp-gateway')
      .every((surface) => surface.access === 'oauth-resource'),
  )
})

test('authenticates and resolves memberships before mounting the app', async () => {
  const [main, config, tenantStore, router] = await Promise.all([
    source('../src/main.ts'),
    source('../src/config/env.ts'),
    source('../src/stores/tenantSessionStore.ts'),
    source('../src/router/index.ts'),
  ])

  assert.match(config, /VITE_AUTH_DISABLED, false/)
  assert.match(main, /await initializeAuth\(\)[\s\S]*?initialize\(\)[\s\S]*?app\.mount/)
  assert.match(tenantStore, /await tenantAccessService\.listTenants\(\)/)
  assert.match(tenantStore, /if \(!appConfig\.authDisabled\) throw reason/)
  assert.match(tenantStore, /selectInitialTenantId\(available, stored\)/)
  assert.match(main, /await router\.isReady\(\)[\s\S]*?app\.mount/)
  assert.match(router, /name: 'tenant-selection', query: \{ redirect: to\.fullPath \}/)
})
