export type ChatMessageRole = 'user' | 'assistant' | 'system'

export type ChatMessage = {
  uuid: string
  role: ChatMessageRole
  content: string
  proposal_id: string | null
  created_at: string
}

export type ChatSession = {
  uuid: string
  tenant_id: string
  user_id: string
  kind: 'conversation' | 'onboarding'
  onboarding_status: OnboardingStatus | null
  title: string
  messages: ChatMessage[]
  created_at: string
  updated_at: string
  expires_at: string
}

export type ProposalStatus =
  | 'pending'
  | 'executing'
  | 'applied'
  | 'cancelled'
  | 'stale'
  | 'expired'
  | 'in_doubt'
  | 'failed'

export type MutationProposal = {
  uuid: string
  session_id: string
  turn_id: string
  tenant_id: string
  user_id: string
  tool: {
    name: string
    arguments: Record<string, unknown>
  }
  target: Record<string, unknown>
  before: unknown
  after: unknown
  warnings: string[]
  expected_versions: Record<string, number>
  before_digest: string
  confirmation_digest: string
  status: ProposalStatus
  result: unknown
  error_code: string | null
  created_at: string
  updated_at: string
  expires_at: string
  purge_at: string
}

export type ChatEventName =
  | 'started'
  | 'progress'
  | 'text_delta'
  | 'tool_started'
  | 'tool_finished'
  | 'proposal'
  | 'completed'
  | 'error'

export type ChatEvent = {
  event: ChatEventName
  session_id: string
  turn_id: string
  request_id: string
  data: Record<string, unknown>
}

export type ReadinessLevel = 'required' | 'recommended' | 'optional' | 'deferred'
export type ReadinessState = 'complete' | 'missing' | 'unavailable'

export type ReadinessEvidence = {
  key: string
  level: ReadinessLevel
  state: ReadinessState
  owner: string
  read_tool: string
  correction_tools: string[]
  message: string
  details: Record<string, unknown>
}

export type OnboardingReadiness = {
  ready: boolean
  estimated_minutes: number
  evidence: ReadinessEvidence[]
  next_question: string | null
}

export type OnboardingStatus =
  | 'not_started'
  | 'collecting'
  | 'proposal_ready'
  | 'applying'
  | 'blocked'
  | 'completed'
  | 'cancelled'

export type OnboardingProgress = {
  session: ChatSession
  status: OnboardingStatus
  readiness: OnboardingReadiness
}
