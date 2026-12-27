import assert from 'node:assert/strict'
import test from 'node:test'
import { portabilityPreview, portabilityPreviewComplete } from '../src/services/portabilityPresentation.ts'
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

test('requires complete, consistent counts for every domain before confirmation', () => {
  const plan = { object_count: 3, planned: { create: 1, update: 1, unchanged: 1 }, collisions: [{}], warnings: [], target_state_sha256: 'a'.repeat(64) }
  const report = { dry_run: {
    'tenant-access': { target_version: 1, name_change: false, membership_updates: [], invitations_to_create: [], warnings: [] },
    recipe: plan, 'meal-planner': plan, shopping: plan, media: plan,
  } }
  const preview = portabilityPreview(report)
  assert.equal(portabilityPreviewComplete(preview), true)
  assert.deepEqual(preview[1]?.planned, { create: 1, update: 1, unchanged: 1 })
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { recipe: plan } })), false)
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { ...report.dry_run, media: { ...plan, collisions: [] } } })), false)
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { ...report.dry_run, recipe: { object_count: 3 } } })), false)
  assert.deepEqual(portabilityPreview({}), [])
})
