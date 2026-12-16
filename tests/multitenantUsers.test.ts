import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('keeps authentication enabled by default and local bypass explicit', async () => {
  const [environment, example] = await Promise.all([
    source('../src/config/env.ts'),
    source('../.env.example'),
  ])

  assert.match(environment, /authDisabled: readBoolean\(import\.meta\.env\.VITE_AUTH_DISABLED, false\)/)
  assert.match(example, /VITE_AUTH_DISABLED=true/)
})

test('covers tenant administration, invitation acceptance and household links', async () => {
  const [main, router, session, users, people, invitations, tenantApi, householdApi] = await Promise.all([
    source('../src/main.ts'),
    source('../src/router/index.ts'),
    source('../src/stores/tenantSessionStore.ts'),
    source('../src/views/TenantUsersView.vue'),
    source('../src/views/planning/PlanningPeopleView.vue'),
    source('../src/views/InvitationAcceptanceView.vue'),
    source('../src/services/tenantAccessService.ts'),
    source('../src/services/householdMemberService.ts'),
  ])

  assert.match(router, /path: '\/invitations'/)
  assert.match(session, /if \(!available\.length\)/)
  assert.match(session, /setActiveTenantId\(null\)/)
  assert.doesNotMatch(session, /Aucun foyer actif/)
  assert.match(main, /await router\.isReady\(\)/)
  assert.match(router, /!tenantSession\.tenants\.length[\s\S]*?name: 'invitations'/)
  assert.match(users, /status: 'removed'/)
  assert.match(users, /createHouseholdLinkGrant/)
  assert.match(users, /Créer une personne/)
  assert.match(people, /Inviter puis lier/)
  assert.match(people, /Compte retiré · liaison historique/)
  assert.match(invitations, /refreshAuthentication/)
  assert.match(tenantApi, /\/v1\/invitations\/pending/)
  assert.match(tenantApi, /household-link-grant/)
  assert.match(householdApi, /\/membership-link/)
})

test('loads tenant-private media through the authenticated image directive', async () => {
  const [main, directive, card, planning] = await Promise.all([
    source('../src/main.ts'),
    source('../src/directives/authenticatedImage.ts'),
    source('../src/components/resources/CatalogCard.vue'),
    source('../src/components/planning/MealSlotCell.vue'),
  ])

  assert.match(main, /app\.directive\('auth-src', authenticatedImage\)/)
  assert.match(directive, /buildAuthorizedHeaders/)
  assert.match(directive, /URL\.revokeObjectURL/)
  assert.match(card, /v-auth-src="cardImageUrl"/)
  assert.doesNotMatch(planning, /:src="recipe\.main_image"/)
})

test('exposes an accessible account menu and performs a complete OIDC logout', async () => {
  const [app, menu, auth, tenantStore] = await Promise.all([
    source('../src/App.vue'),
    source('../src/components/organisms/AccountMenu.vue'),
    source('../src/services/auth.ts'),
    source('../src/stores/tenantSessionStore.ts'),
  ])

  assert.match(app, /<AccountMenu/)
  assert.match(app, /queryClient\.clear\(\)/)
  assert.match(app, /tenantSession\.clearSession\(\)/)
  assert.match(menu, /aria-haspopup="menu"/)
  assert.match(menu, /event\.key === 'Escape'/)
  assert.match(menu, /Se déconnecter/)
  assert.match(auth, /ID_TOKEN_STORAGE_KEY/)
  assert.match(auth, /buildEndSessionUrl/)
  assert.match(auth, /observeRemoteLogout/)
  assert.match(auth, /clearUserScopedStorage/)
  assert.doesNotMatch(auth, /refresh_token.*searchParams\.set/)
  assert.match(tenantStore, /function clearSession\(\)/)
})
