import type {
  OnboardingReadiness,
  ReadinessEvidence,
  ReadinessLevel,
} from '@/types/chat'

export const onboardingLevelOrder: ReadinessLevel[] = [
  'required',
  'recommended',
  'optional',
  'deferred',
]

export const onboardingLevelLabels: Record<ReadinessLevel, string> = {
  required: 'Indispensable',
  recommended: 'Recommandé',
  optional: 'Facultatif',
  deferred: 'Pour plus tard',
}

export const groupOnboardingEvidence = (
  readiness: OnboardingReadiness,
): Array<{ level: ReadinessLevel; items: ReadinessEvidence[] }> => onboardingLevelOrder
  .map((level) => ({
    level,
    items: readiness.evidence.filter((item) => item.level === level),
  }))
  .filter((group) => group.items.length > 0)

export const onboardingCompletedCount = (readiness: OnboardingReadiness): number => (
  readiness.evidence.filter((item) => item.state === 'complete').length
)
