export const portabilityStatus: Record<string, string> = {
  queued: 'En attente', inventory: 'Préparation', building: 'Création en cours',
  validating: 'Analyse en cours', dry_run_ready: 'Analyse terminée',
  confirmation_required: 'Votre confirmation est nécessaire', applying: 'Import en cours',
  completed: 'Terminé', failed: 'Échec', cancelled: 'Annulé', deleting: 'Suppression', deleted: 'Supprimé',
}

export const portabilityFailureMessage = (code: string | null): string => {
  switch (code) {
    case 'invitation_delivery_unknown':
      return 'L’envoi d’une invitation est incertain. Vérifiez sa réception dans les comptes du foyer avant de reprendre l’import.'
    case 'membership_reference_missing':
      return 'Un compte associé à une personne n’est pas disponible dans ce foyer. Vérifiez les comptes et leurs associations avant de réessayer.'
    case 'reference_audit_unavailable':
      return 'Les données ont été importées mais la vérification des liens est momentanément indisponible. Analysez à nouveau avant de reprendre.'
    case 'membership_validation_unavailable':
      return 'La vérification des comptes est momentanément indisponible. Réessayez plus tard.'
    case 'membership_remap_unavailable':
      return 'Les comptes de ce fichier doivent être rapprochés de ceux du foyer. Choisissez un foyer neuf si les conditions sont réunies.'
    case 'empty_import_preflight_failed':
      return 'Ce foyer ne peut pas recevoir cet import. Vérifiez son contenu et analysez à nouveau le fichier.'
    case 'duplicate_membership_link':
      return 'Plusieurs personnes sont associées au même compte. Corrigez leurs associations avant de réessayer.'
    case 'import_conflicts':
      return 'Des données existent déjà dans le foyer. Analysez à nouveau le fichier puis choisissez la fusion si vous souhaitez les modifier.'
    case 'reference_missing':
      return 'Une recette ou un ingrédient fait référence à un élément introuvable. Vérifiez les ingrédients, leurs substitutions, les équipements, étiquettes et sous-recettes du fichier.'
    case 'recipe_reference_cycle':
      return 'Des sous-recettes se référencent en boucle. Corrigez leurs liens avant de réessayer.'
    case 'preview_changed':
      return 'Les données du foyer ont changé depuis l’analyse. Analysez à nouveau le fichier avant de confirmer.'
    case 'archive_too_large':
    case 'archive_entry_too_large':
    case 'archive_expanded_too_large':
      return 'Ce fichier dépasse la taille autorisée.'
    case 'archive_too_many_entries':
      return 'Ce fichier contient trop d’éléments pour être importé.'
    case 'archive_invalid':
    case 'archive_invalid_entry':
    case 'archive_hostile_entry':
    case 'archive_duplicate_entry':
    case 'archive_manifest_missing':
    case 'archive_manifest_invalid':
    case 'archive_inventory_mismatch':
    case 'archive_checksum_invalid':
    case 'archive_signature_invalid':
    case 'archive_entry_size_mismatch':
    case 'archive_changed':
      return 'Ce fichier ne peut pas être vérifié. Utilisez un export compatible de cette installation.'
    case 'archive_incomplete':
      return 'Cet export est incomplet. Créez un nouvel export avant de réessayer.'
    case 'worker_interrupted':
    case 'worker_interrupted_possible_writes':
      return 'L’opération a été interrompue. Réessayez pour reprendre.'
    default:
      return 'L’opération n’a pas abouti. Vérifiez le fichier ou réessayez.'
  }
}

const names: Record<string, string> = {
  'tenant-access': 'Foyer', recipe: 'Recettes', 'meal-planner': 'Planning', shopping: 'Courses', media: 'Médias',
}
const expectedDomains = Object.keys(names)
export const portabilityDomainName = (domain: string): string => names[domain] ?? domain

export const portabilityRetentionDate = (value: string): string | null => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(date)
}

export interface PortabilityPreview {
  key: string
  domain: string
  objects: number | null
  conflicts: number | null
  planned: { create: number; update: number; unchanged: number } | null
  household: { nameChange: boolean; membershipUpdates: number; invitations: number } | null
  warnings: string[]
  complete: boolean
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null

const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null

export const portabilityExternalSigner = (report: Record<string, unknown>): { external: boolean, fingerprint: string | null } => {
  const signature = record(report.signature)
  if (signature?.external !== true) return { external: false, fingerprint: null }
  const fingerprint = signature.algorithm === 'Ed25519' && typeof signature.fingerprint === 'string'
    && /^[0-9a-f]{64}$/.test(signature.fingerprint) ? signature.fingerprint : null
  return { external: true, fingerprint }
}

export const portabilitySignerConfirmed = (report: Record<string, unknown>, acknowledged: boolean): boolean => {
  const signer = portabilityExternalSigner(report)
  return !signer.external || (signer.fingerprint !== null && acknowledged)
}

export const portabilityReferenceAudit = (report: Record<string, unknown>): 'verified' | 'unresolved' | null => {
  const audit = record(report.reference_audit)
  return audit?.status === 'verified' || audit?.status === 'unresolved' ? audit.status : null
}

export const portabilityRecovery = (report: Record<string, unknown>, previous = false) => {
  const prefix = previous ? 'previous_' : ''
  const applied = record(report[`${prefix}apply`]) ?? {}
  const current = report[`${prefix}in_progress_domain`]
  const pending = report[`${prefix}not_started_domains`]
  return {
    verified: Object.entries(applied).filter(([, result]) => record(result)?.verified === true)
      .map(([domain]) => portabilityDomainName(domain)),
    uncertain: typeof current === 'string' ? portabilityDomainName(current) : null,
    notStarted: Array.isArray(pending)
      ? pending.filter((domain): domain is string => typeof domain === 'string').map(portabilityDomainName)
      : [],
  }
}

export const portabilityPreview = (report: Record<string, unknown>): PortabilityPreview[] => {
  const dryRun = record(report.dry_run)
  if (!dryRun) return []
  return Object.entries(dryRun).map(([domain, raw]) => {
    const item = record(raw) ?? {}
    const rawPlan = record(item.planned)
    const create = count(rawPlan?.create)
    const update = count(rawPlan?.update)
    const unchanged = count(rawPlan?.unchanged)
    const objects = count(item.object_count)
    const collisionSample = Array.isArray(item.collisions) ? item.collisions.length : null
    const hasCollisionTotal = item.collision_count != null || item.collisions_truncated != null
    const total = hasCollisionTotal ? count(item.collision_count) : collisionSample
    const conflicts = collisionSample !== null && total !== null
      && (!hasCollisionTotal || (typeof item.collisions_truncated === 'boolean'
        && item.collisions_truncated === (total > collisionSample)
        && total >= collisionSample && (!item.collisions_truncated || collisionSample > 0)))
      ? total : null
    const planned = create !== null && update !== null && unchanged !== null
      ? { create, update, unchanged } : null
    const household = domain === 'tenant-access' && typeof item.name_change === 'boolean'
      && Array.isArray(item.membership_updates) && Array.isArray(item.invitations_to_create)
      && count(item.target_version) !== null && count(item.target_version)! > 0
      ? { nameChange: item.name_change, membershipUpdates: item.membership_updates.length, invitations: item.invitations_to_create.length }
      : null
    const complete = household !== null || (planned !== null && objects !== null && conflicts !== null
      && typeof item.target_state_sha256 === 'string' && /^[0-9a-f]{64}$/.test(item.target_state_sha256)
      && create! + update! + unchanged! === objects && update === conflicts)
    return {
      key: domain, domain: portabilityDomainName(domain), objects, conflicts, planned, household, complete,
      warnings: Array.isArray(item.warnings) ? item.warnings.map((warning): string => {
        if (typeof warning === 'string') return warning
        const detail = record(warning)
        return typeof detail?.message === 'string' ? detail.message : 'Une alerte nécessite votre attention.'
      }) : [],
    }
  })
}

export const portabilityPreviewComplete = (preview: PortabilityPreview[]): boolean =>
  preview.length === expectedDomains.length
  && expectedDomains.every((name) => preview.some((entry) => entry.key === name && entry.complete))

export const portabilityEmptyImportReady = (report: Record<string, unknown>): boolean => {
  const preflight = record(report.empty_import_preflight)
  return preflight?.domains_ready === true && Array.isArray(preflight.blocked_domains)
    && preflight.blocked_domains.length === 0
}

export const portabilityCanConfirm = (
  preview: PortabilityPreview[], report: Record<string, unknown>, strategy = 'reject',
): boolean => portabilityPreviewComplete(preview) && (strategy === 'replace_empty_tenant'
  ? portabilityEmptyImportReady(report)
  : report.membership_remap_required !== true)
