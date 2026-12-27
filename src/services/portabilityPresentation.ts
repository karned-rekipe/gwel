export const portabilityStatus: Record<string, string> = {
  queued: 'En attente', inventory: 'Préparation', building: 'Création en cours',
  validating: 'Analyse en cours', dry_run_ready: 'Analyse terminée',
  confirmation_required: 'Votre confirmation est nécessaire', applying: 'Import en cours',
  completed: 'Terminé', failed: 'Échec', cancelled: 'Annulé', deleting: 'Suppression', deleted: 'Supprimé',
}

const names: Record<string, string> = {
  'tenant-access': 'Foyer', recipe: 'Recettes', 'meal-planner': 'Planning', shopping: 'Courses', media: 'Médias',
}

export const portabilityDomainName = (domain: string): string => names[domain] ?? domain

export interface PortabilityPreview {
  domain: string
  objects: number | null
  conflicts: number | null
  warnings: string[]
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null

export const portabilityPreview = (report: Record<string, unknown>): PortabilityPreview[] => {
  const dryRun = record(report.dry_run)
  if (!dryRun) return []
  return Object.entries(dryRun).map(([domain, raw]) => {
    const item = record(raw) ?? {}
    return {
      domain: portabilityDomainName(domain),
      objects: typeof item.object_count === 'number' ? item.object_count : null,
      conflicts: Array.isArray(item.collisions) ? item.collisions.length : null,
      warnings: Array.isArray(item.warnings) ? item.warnings.map((warning): string => {
        if (typeof warning === 'string') return warning
        const detail = record(warning)
        return typeof detail?.message === 'string' ? detail.message : 'Une alerte nécessite votre attention.'
      }) : [],
    }
  })
}
