import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { resolveRecipeDocumentMediaType } from '../src/utils/recipeDocument.ts'

test('recognizes HEIC and HEIF even when iOS does not expose a MIME type', () => {
  assert.equal(resolveRecipeDocumentMediaType({ name: 'photo.heic', type: '' }), 'image/heic')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'PHOTO.HEIF', type: '' }), 'image/heif')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'photo', type: 'image/heic' }), 'image/heic')
})

test('keeps the documented recipe formats and rejects unrelated files', () => {
  assert.equal(resolveRecipeDocumentMediaType({ name: 'recette.pdf', type: '' }), 'application/pdf')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'recette.jpg', type: '' }), 'image/jpeg')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'photo.avif', type: '' }), 'image/avif')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'scan.tiff', type: '' }), 'image/tiff')
  assert.equal(resolveRecipeDocumentMediaType({ name: 'notes.txt', type: 'text/plain' }), null)
})

test('offers HEIC and HEIF from the recipe document picker', async () => {
  const form = await readFile(
    new URL('../src/components/organisms/RecipeFormAI.vue', import.meta.url),
    'utf8',
  )

  assert.match(form, /image\/heic,\.heic/)
  assert.match(form, /image\/heif,\.heif/)
  assert.match(form, /image\/avif,\.avif/)
  assert.match(form, /prepareRecipeDocument\(file\)/)
})
