import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const readSource = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('refreshes supplier reads after a supplier mutation', async () => {
  const [service, settings] = await Promise.all([
    readSource('../src/services/shoppingService.ts'),
    readSource('../src/views/IngredientSettingsView.vue'),
  ])

  assert.match(service, /'Cache-Control': 'no-cache'/)
  assert.match(service, /_cache: Date\.now\(\)/)
  assert.match(service, /async listAllSuppliers\(\): Promise<Supplier\[\]>/)
  assert.match(settings, /invalidateQueries\(\{ queryKey: supplierKeys\.all \}\)/)
})

test('connects ingredient supplier display and editing to the existing supplier UUID fields', async () => {
  const [detail, editor, layer, route] = await Promise.all([
    readSource('../src/components/ingredients/IngredientDetailPanel.vue'),
    readSource('../src/components/ingredients/IngredientProfileEditor.vue'),
    readSource('../src/components/ingredients/IngredientLayer.vue'),
    readSource('../src/views/IngredientDetailView.vue'),
  ])

  assert.doesNotMatch(detail, /<strong>À venir<\/strong>/)
  assert.match(detail, /mainSupplierLabel/)
  assert.match(detail, /secondarySupplierLabel/)
  assert.match(editor, /main_supplier_uuid: form\.mainSupplierUuid \|\| null/)
  assert.match(editor, /secondary_supplier_uuids: form\.secondarySupplierUuids/)
  assert.match(editor, /id="ingredient-suppliers"/)
  assert.match(layer, /:suppliers="suppliers \?\? \[\]"/)
  assert.match(route, /:suppliers="suppliers \?\? \[\]"/)
})
