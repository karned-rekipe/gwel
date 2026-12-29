import assert from 'node:assert/strict'
import test from 'node:test'
import { portabilityCanConfirm, portabilityExternalSigner, portabilityFailureMessage, portabilityPreview, portabilityPreviewComplete, portabilityRecovery, portabilityReferenceAudit, portabilityRetentionDate, portabilitySignerConfirmed } from '../src/services/portabilityPresentation.ts'
import { portabilityGrantHeaders, trustedPortabilityDownloadUrl } from '../src/services/portabilityUrl.ts'

const origin = 'https://rekipe.example.test'
const base = '/api/tenant-portability'

test('formats a valid retention deadline and hides invalid dates', () => {
  assert.match(portabilityRetentionDate('2026-12-28T13:24:25Z') ?? '', /décembre 2026/)
  assert.equal(portabilityRetentionDate('not-a-date'), null)
})

test('describes verified, uncertain and unstarted import domains', () => {
  const report = { apply: { recipe: { verified: true }, shopping: { verified: false } },
    in_progress_domain: 'shopping', not_started_domains: ['media'] }
  assert.deepEqual(portabilityRecovery(report), {
    verified: ['Recettes'], uncertain: 'Courses', notStarted: ['Médias'],
  })
  assert.deepEqual(portabilityRecovery({}), { verified: [], uncertain: null, notStarted: [] })
  assert.deepEqual(portabilityRecovery({ previous_apply: report.apply,
    previous_in_progress_domain: report.in_progress_domain,
    previous_not_started_domains: report.not_started_domains }, true), portabilityRecovery(report))
})

test('explains failures without exposing internal error codes', () => {
  assert.match(portabilityFailureMessage('invitation_delivery_unknown'), /invitation est incertain/)
  assert.match(portabilityFailureMessage('preview_changed'), /Analys.*à nouveau/)
  assert.match(portabilityFailureMessage('membership_reference_missing'), /compte associé à une personne/)
  assert.match(portabilityFailureMessage('membership_validation_unavailable'), /vérification des comptes/)
  assert.match(portabilityFailureMessage('membership_remap_unavailable'), /comptes de ce fichier/)
  assert.match(portabilityFailureMessage('duplicate_membership_link'), /même compte/)
  assert.match(portabilityFailureMessage('import_conflicts'), /choisissez la fusion/)
  assert.match(portabilityFailureMessage('reference_missing'), /élément introuvable/)
  assert.match(portabilityFailureMessage('reference_missing'), /substitutions/)
  assert.match(portabilityFailureMessage('recipe_reference_cycle'), /en boucle/)
  assert.match(portabilityFailureMessage('archive_invalid'), /fichier ne peut pas être vérifié/)
  assert.match(portabilityFailureMessage('archive_too_large'), /taille autorisée/)
  assert.match(portabilityFailureMessage('worker_interrupted_possible_writes'), /interrompue/)
  assert.doesNotMatch(portabilityFailureMessage('unexpected_internal_detail'), /unexpected_internal_detail/)
})

test('allows only the configured origin and path for authenticated downloads', () => {
  const url = `${origin}${base}/v1/exports/id/download`
  assert.equal(trustedPortabilityDownloadUrl(url, base, origin), url)
  for (const bad of [
    'https://other.example.test/api/tenant-portability/v1/exports/id/download',
    'http://rekipe.example.test/api/tenant-portability/v1/exports/id/download',
    `${origin}/api/tenant-portability-evil/v1/exports/id/download`,
    `${origin}/api/tenant-portability/../other`,
    'https://attacker:secret@rekipe.example.test/api/tenant-portability/v1/exports/id/download',
    `${origin}/api/tenant-portability/v1/exports/id/download#fragment`,
    `${origin}/api/tenant-portability/v1/exports/id/download?signature=secret`,
  ]) assert.throws(() => trustedPortabilityDownloadUrl(bad, base, origin))
})

test('sends the signed download grant in headers', () => {
  const signature = 'a'.repeat(64)
  assert.deepEqual(portabilityGrantHeaders({ expires: 10, signature }), {
    'X-Download-Expires': '10', 'X-Download-Signature': signature,
  })
  assert.throws(() => portabilityGrantHeaders({ expires: 0, signature }))
  assert.throws(() => portabilityGrantHeaders({ expires: 10, signature: 'invalid' }))
})

test('requires complete, consistent counts for every domain before confirmation', () => {
  const plan = { object_count: 3, planned: { create: 1, update: 1, unchanged: 1 }, collisions: [{}], warnings: [], target_state_sha256: 'a'.repeat(64) }
  const report = { dry_run: {
    'tenant-access': { target_version: 1, name_change: false, membership_updates: [], invitations_to_create: [], warnings: [] },
    recipe: plan, 'meal-planner': plan, shopping: plan, media: plan,
  } }
  const preview = portabilityPreview(report)
  assert.equal(portabilityPreviewComplete(preview), true)
  assert.equal(portabilityCanConfirm(preview, report), true)
  assert.equal(portabilityCanConfirm(preview, { ...report, membership_remap_required: true }), false)
  const ready = { ...report, membership_remap_required: true,
    empty_import_preflight: { domains_ready: true, blocked_domains: [] } }
  assert.equal(portabilityCanConfirm(preview, ready, 'replace_empty_tenant'), true)
  assert.equal(portabilityCanConfirm(preview, ready, 'merge'), false)
  assert.equal(portabilityCanConfirm(preview, { ...ready, empty_import_preflight: { domains_ready: true, blocked_domains: ['media'] } }, 'replace_empty_tenant'), false)
  assert.equal(portabilityCanConfirm(preview, report, 'replace_empty_tenant'), false)
  assert.deepEqual(preview[1]?.planned, { create: 1, update: 1, unchanged: 1 })
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { recipe: plan } })), false)
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { ...report.dry_run, media: { ...plan, collisions: [] } } })), false)
  assert.equal(portabilityPreviewComplete(portabilityPreview({ dry_run: { ...report.dry_run, recipe: { object_count: 3 } } })), false)
  assert.deepEqual(portabilityPreview({}), [])
})


test('shows the full collision count for a bounded, consistent sample', () => {
  const sample = Array.from({ length: 100 }, () => ({}))
  const media = { object_count: 150, planned: { create: 0, update: 150, unchanged: 0 },
    collisions: sample, collision_count: 150, collisions_truncated: true,
    warnings: ['Liste limitée'], target_state_sha256: 'a'.repeat(64) }
  const preview = portabilityPreview({ dry_run: { media } })[0]!
  assert.equal(preview.conflicts, 150)
  assert.equal(preview.complete, true)
  assert.deepEqual(preview.warnings, ['Liste limitée'])
  assert.equal(portabilityPreview({ dry_run: { media: { ...media, collisions_truncated: false } } })[0]?.complete, false)
  assert.equal(portabilityPreview({ dry_run: { media: { ...media, collision_count: 99 } } })[0]?.complete, false)
  assert.equal(portabilityPreview({ dry_run: { media: { ...media, collisions: [] } } })[0]?.complete, false)
})


test('requires a valid fingerprint for an explicitly trusted external signer', () => {
  const fingerprint = 'a'.repeat(64)
  assert.deepEqual(portabilityExternalSigner({ signature: { algorithm: 'Ed25519', external: true, fingerprint } }),
    { external: true, fingerprint })
  assert.deepEqual(portabilityExternalSigner({ signature: { algorithm: 'Ed25519', external: true, fingerprint: 'invalid' } }),
    { external: true, fingerprint: null })
  assert.deepEqual(portabilityExternalSigner({ signature: { algorithm: 'HMAC-SHA256', external: false } }),
    { external: false, fingerprint: null })
  const external = { signature: { algorithm: 'Ed25519', external: true, fingerprint } }
  assert.equal(portabilitySignerConfirmed(external, false), false)
  assert.equal(portabilitySignerConfirmed(external, true), true)
  assert.equal(portabilitySignerConfirmed({ signature: { ...external.signature, fingerprint: 'invalid' } }, true), false)
  assert.equal(portabilitySignerConfirmed({}, false), true)
})


test('shows verified or unresolved target reference audit without inventing results', () => {
  assert.equal(portabilityReferenceAudit({ reference_audit: { status: 'verified' } }), 'verified')
  assert.equal(portabilityReferenceAudit({ reference_audit: { status: 'unresolved' } }), 'unresolved')
  assert.equal(portabilityReferenceAudit({ reference_audit: { status: 'other' } }), null)
  assert.equal(portabilityReferenceAudit({}), null)
})


test('explains that a failed reference check may follow an import', () => {
  assert.match(portabilityFailureMessage('reference_audit_unavailable'), /données ont été importées/)
})
