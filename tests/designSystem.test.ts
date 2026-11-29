import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'


const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')


test('defines the warm editorial design tokens shared by the whole app', async () => {
  const css = await source('../src/assets/main.css')

  assert.match(css, /--color-primary: #93603d;/)
  assert.match(css, /--color-background: #fbf8f1;/)
  assert.match(css, /--color-accent-soft: #f4e9dc;/)
  assert.match(css, /--font-editorial: Georgia/)
  assert.match(css, /--radius-lg: 18px;/)
  assert.match(css, /--page-max-width: 1240px;/)
})


test('applies the shared visual language to navigation and controls', async () => {
  const [app, button, input, search] = await Promise.all([
    source('../src/App.vue'),
    source('../src/components/atoms/AppButton.vue'),
    source('../src/components/atoms/AppInput.vue'),
    source('../src/components/resources/ResourceSearchBar.vue'),
  ])

  assert.match(app, /background: var\(--color-accent-soft\)/)
  assert.match(button, /background: var\(--color-primary\)/)
  assert.match(button, /background: var\(--color-accent-soft\)/)
  assert.match(input, /color-mix\(in srgb, var\(--color-primary\) 15%, transparent\)/)
  assert.match(search, /border-radius: var\(--radius-md\)/)
})


test('keeps settings, catalogues and planning on the same responsive system', async () => {
  const [settingsHome, settings, settingsNavigation, ingredients, equipment, dailyMenu] = await Promise.all([
    source('../src/views/SettingsHomeView.vue'),
    source('../src/views/IngredientSettingsView.vue'),
    source('../src/components/settings/SettingsNavigation.vue'),
    source('../src/views/IngredientListView.vue'),
    source('../src/views/EquipmentListView.vue'),
    source('../src/views/planning/DailyMenuView.vue'),
  ])

  assert.match(settingsHome, /Groupes/)
  assert.match(settingsHome, /Rayons/)
  assert.match(settingsHome, /Fournisseurs/)
  assert.match(settingsHome, /Maintenance/)
  assert.match(settingsHome, /Tags/)
  assert.match(settingsHome, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(settings, /max-width: var\(--page-max-width\)/)
  assert.doesNotMatch(settings, /settings-view__tabs/)
  assert.match(settings, /IconActionButton label="Modifier" icon="✎"/)
  assert.match(settings, /Conserver cette fiche/)
  assert.match(settingsNavigation, /background: var\(--color-accent-soft\)/)
  assert.match(ingredients, /\.ingredient-page__toolbar \{[\s\S]*?position: sticky;[\s\S]*?border-radius: var\(--radius-lg\)/)
  assert.match(equipment, /\.equipment-page__toolbar \{[\s\S]*?position: sticky;[\s\S]*?border-radius: var\(--radius-lg\)/)
  assert.match(dailyMenu, /font-family: var\(--font-editorial\)/)
})


test('stacks tag metadata without horizontal overflow on mobile', async () => {
  const tags = await source('../src/views/TagListView.vue')

  assert.match(tags, /@media \(max-width: 720px\)/)
  assert.match(tags, /:deep\(\.resource-row\) \{\s+grid-template-columns: minmax\(0, 1fr\) auto !important;/)
  assert.match(tags, /\.resource-page__row-actions \{\s+grid-column: 2;\s+grid-row: 1;/)
  assert.doesNotMatch(tags, /label="Supprimer"/)
})


test('loads a small first recipe page and continues with infinite scrolling', async () => {
  const [recipes, app] = await Promise.all([
    source('../src/components/organisms/RecipeList.vue'),
    source('../src/App.vue'),
  ])

  assert.match(recipes, /const PER_PAGE = 18/)
  assert.match(recipes, /loadMoreSentinel/)
  assert.match(recipes, /IntersectionObserver/)
  assert.doesNotMatch(app, /recipeCatalog\.warmup\(\)/)
})
