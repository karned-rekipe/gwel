import type {
  OnboardingReadiness,
  OnboardingStatus,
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

export const onboardingStatusLabels: Record<OnboardingStatus, string> = {
  not_started: 'Le parcours peut commencer.',
  collecting: 'La prochaine étape est prête.',
  proposal_ready: 'Une proposition attend votre confirmation.',
  applying: 'La modification confirmée est en cours de vérification.',
  blocked: 'Un service doit être rétabli avant de poursuivre.',
  completed: 'Votre foyer est prêt.',
  cancelled: 'Le parcours a été annulé sans nouvelle modification.',
}

export const canContinueOnboarding = (status: OnboardingStatus): boolean => (
  !['applying', 'blocked', 'completed', 'cancelled'].includes(status)
)
