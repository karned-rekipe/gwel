import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('exposes one grouped configuration home with dedicated module pages', async () => {
  const [router, settings, app, ingredients, equipment] = await Promise.all([
    source('../src/router/index.ts'),
    source('../src/views/SettingsHomeView.vue'),
    source('../src/App.vue'),
    source('../src/views/IngredientListView.vue'),
    source('../src/views/EquipmentListView.vue'),
  ])

  assert.match(router, /path: '\/settings',[\s\S]*?name: 'settings-home'/)
  assert.match(router, /path: '\/settings\/groups',[\s\S]*?props: \{ section: 'groups' \}/)
  assert.match(router, /path: '\/settings\/users',[\s\S]*?requiresTenantAdmin: true/)
  assert.match(router, /path: '\/settings\/rayons',[\s\S]*?props: \{ section: 'rayons' \}/)
  assert.match(router, /path: '\/settings\/suppliers',[\s\S]*?props: \{ section: 'suppliers' \}/)
  assert.match(router, /path: '\/settings\/maintenance',[\s\S]*?props: \{ section: 'maintenance' \}/)
  assert.match(router, /path: '\/settings\/tags',[\s\S]*?name: 'tags-home'/)
  assert.match(router, /path: '\/settings\/ingredients',[\s\S]*?redirect: \{ name: 'settings-home' \}/)
  assert.match(router, /path: '\/settings\/planning\/people',[\s\S]*?name: 'planning-settings-people'/)
  assert.match(router, /path: '\/settings\/planning\/habits',[\s\S]*?name: 'planning-settings-habits'/)
  assert.match(router, /path: '\/settings\/planning\/attendance',[\s\S]*?name: 'planning-settings-attendance'/)
  for (const title of ['Compte', 'Recettes', 'Planning', 'Courses']) {
    assert.match(settings, new RegExp(`title: '${title}'`))
  }
  assert.match(settings, /title: 'Comptes et accès'/)
  assert.match(settings, /title: 'Habitudes'/)
  assert.doesNotMatch(app, /to="\/ingredients"/)
  assert.doesNotMatch(app, /to="\/equipment"/)
  assert.doesNotMatch(app, /PlanningSettingsModal/)
  assert.match(ingredients, /SettingsNavigation title="Ingrédients"/)
  assert.match(equipment, /SettingsNavigation title="Équipements"/)
})

test('keeps destructive group and rayon actions inside the edit form', async () => {
  const settings = await source('../src/views/IngredientSettingsView.vue')

  assert.match(settings, /v-if="editingUuid" variant="danger"[\s\S]*?removeEditingRow/)
  assert.doesNotMatch(settings, /IconActionButton label="Supprimer"/)
  assert.match(settings, /const targetUuid = duplicateTargets\[group\.normalized_name\]/)
  assert.doesNotMatch(settings, /duplicateTargets\[group\.normalized_name\] \|\| group\.items\[0\]/)
})

test('aligns groups, rayons and suppliers with the searchable tags list', async () => {
  const settings = await source('../src/views/IngredientSettingsView.vue')

  assert.match(settings, /import ResourceSearchBar from '@\/components\/resources\/ResourceSearchBar\.vue'/)
  assert.match(settings, /useIngredientGroups\(groupSearchTerm\)/)
  assert.match(settings, /useIngredientRayons\(rayonSearchTerm\)/)
  assert.match(settings, /groups: 'Rechercher un groupe'/)
  assert.match(settings, /rayons: 'Rechercher un rayon'/)
  assert.match(settings, /suppliers: 'Rechercher un fournisseur'/)
  assert.equal((settings.match(/<template #toolbar>/g) ?? []).length, 2)
  assert.equal((settings.match(/class="settings-view__row-actions"/g) ?? []).length, 2)
  assert.match(settings, /\.settings-view__row-actions \{[\s\S]*?grid-column: 2 !important;[\s\S]*?grid-row: 1;/)
  assert.match(settings, /name: supplierSearchTerm\.value\.trim\(\) \|\| undefined/)
  assert.match(settings, /@load-more="loadMoreSuppliers"/)
  assert.match(settings, /@load-remaining="loadRemainingSuppliers"/)
})
