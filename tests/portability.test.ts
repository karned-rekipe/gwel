import assert from 'node:assert/strict'
import test from 'node:test'
import { portabilityPreview } from '../src/services/portabilityPresentation.ts'
import { trustedPortabilityDownloadUrl } from '../src/services/portabilityUrl.ts'

const origin = 'https://rekipe.example.test'
const base = '/api/tenant-portability'

test('allows only the configured origin and path for authenticated downloads', () => {
  const url = `${origin}${base}/v1/exports/id/download?expires=1&signature=abc`
  assert.equal(trustedPortabilityDownloadUrl(url, base, origin), url)
  for (const bad of [
    'https://other.example.test/api/tenant-portability/v1/exports/id/download',
    'http://rekipe.example.test/api/tenant-portability/v1/exports/id/download',
    `${origin}/api/tenant-portability-evil/v1/exports/id/download`,
    `${origin}/api/tenant-portability/../other`,
    'https://attacker:secret@rekipe.example.test/api/tenant-portability/v1/exports/id/download',
    `${origin}/api/tenant-portability/v1/exports/id/download#fragment`,
  ]) assert.throws(() => trustedPortabilityDownloadUrl(bad, base, origin))
})

test('shows domain counts and conflicts without inventing missing counts', () => {
  const preview = portabilityPreview({ dry_run: {
    recipe: { object_count: 7, collisions: [{ uuid: 'x' }], warnings: ['À vérifier'] },
    shopping: { warnings: [] },
  } })
  assert.deepEqual(preview, [
    { domain: 'Recettes', objects: 7, conflicts: 1, warnings: ['À vérifier'] },
    { domain: 'Courses', objects: null, conflicts: null, warnings: [] },
  ])
  assert.deepEqual(portabilityPreview({}), [])
})
