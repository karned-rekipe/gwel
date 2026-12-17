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
  const [main, router, session, users, people, habits, invitations, tenantApi, householdApi] = await Promise.all([
    source('../src/main.ts'),
    source('../src/router/index.ts'),
    source('../src/stores/tenantSessionStore.ts'),
    source('../src/views/TenantUsersView.vue'),
    source('../src/views/planning/PlanningPeopleView.vue'),
    source('../src/views/planning/PlanningHabitsView.vue'),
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
  assert.match(users, /La liaison du compte est temporairement indisponible/)
  assert.match(users, /Créer un nouveau profil/)
  assert.match(users, /saveHouseholdLink/)
  assert.match(users, /openProfileModal/)
  assert.match(users, /Associer un profil/)
  assert.match(users, /openRoleModal/)
  assert.match(users, /Choisir un rôle/)
  assert.match(users, /membership\.status !== 'invited'/)
  assert.match(users, /v-for="member in visibleMembers"/)
  assert.doesNotMatch(users, /personSelections/)
  assert.doesNotMatch(users, /changeRole/)
  assert.doesNotMatch(users, />\s*Désactiver\s*</)
  assert.match(users, /id="invitations-heading"[\s\S]*?class="tenant-users__invite"/)
  assert.doesNotMatch(users, /Invitez les personnes qui doivent se connecter/)
  assert.doesNotMatch(people, /Compte/)
  assert.match(habits, /PlanningSettingsShell title="Habitudes"/)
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
  assert.match(menu, /Connecté/)
  assert.doesNotMatch(menu, /Changer de compte/)
  assert.match(menu, /Se déconnecter/)
  assert.match(auth, /export const changeAccount/)
  assert.match(auth, /ID_TOKEN_STORAGE_KEY/)
  assert.match(auth, /buildEndSessionUrl/)
  assert.match(auth, /observeRemoteLogout/)
  assert.match(auth, /clearUserScopedStorage/)
  assert.doesNotMatch(auth, /refresh_token.*searchParams\.set/)
  assert.match(tenantStore, /function clearSession\(\)/)
})

test('presents invitations with user-facing account recovery actions', async () => {
  const [router, invitations] = await Promise.all([
    source('../src/router/index.ts'),
    source('../src/views/InvitationAcceptanceView.vue'),
  ])

  assert.match(router, /title: 'Invitation'/)
  assert.match(invitations, /<h1>Invitation<\/h1>/)
  assert.match(invitations, /Vous n'avez pas d'invitation pour le moment !/)
  assert.match(invitations, /Vous pouvez vous connecter avec votre adresse e-mail\./)
  assert.match(invitations, /Changer de compte/)
  assert.doesNotMatch(invitations, /Votre mot de passe reste géré/)
  assert.doesNotMatch(invitations, /invitation-page__eyebrow/)
})
