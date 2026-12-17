import { appConfig } from '@/config/env'
import { consumeChatSse } from '@/services/chatSse'
import { ApiClientError, buildAuthorizedHeaders, createHttpClient } from '@/services/http'
import type {
  ChatEvent,
  ChatSession,
  MutationProposal,
  OnboardingProgress,
  OnboardingReadiness,
} from '@/types/chat'

const baseUrl = appConfig.services.chatAgentApiBaseUrl.replace(/\/$/, '')
const chatApi = createHttpClient(baseUrl, 300_000)
const chatStreamIdleTimeoutMs = 45_000

const chatHeaders = (): Promise<Record<string, string>> =>
  buildAuthorizedHeaders({ includeLocalUserId: true })

const readError = async (response: Response): Promise<string> => {
  try {
    const payload = await response.json() as { error?: { message?: string } }
    return payload.error?.message || `Erreur chat (${response.status})`
  } catch {
    return `Erreur chat (${response.status})`
  }
}

export const chatService = {
  async getOnboardingReadiness(): Promise<OnboardingReadiness> {
    const response = await chatApi.get<OnboardingReadiness>('/v1/onboarding/readiness', {
      headers: await chatHeaders(),
    })
    return response.data
  },

  async startOnboarding(): Promise<OnboardingProgress> {
    const response = await chatApi.post<OnboardingProgress>(
      '/v1/onboarding/sessions',
      undefined,
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async getCurrentOnboarding(): Promise<OnboardingProgress> {
    const response = await chatApi.get<OnboardingProgress>(
      '/v1/onboarding/sessions/current',
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async refreshOnboarding(sessionId: string): Promise<OnboardingProgress> {
    const response = await chatApi.post<OnboardingProgress>(
      `/v1/onboarding/sessions/${encodeURIComponent(sessionId)}/refresh`,
      undefined,
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async cancelOnboarding(sessionId: string): Promise<OnboardingProgress> {
    const response = await chatApi.post<OnboardingProgress>(
      `/v1/onboarding/sessions/${encodeURIComponent(sessionId)}/cancel`,
      undefined,
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async createSession(): Promise<ChatSession> {
    const response = await chatApi.post<ChatSession>('/v1/chat/sessions', undefined, {
      headers: await chatHeaders(),
    })
    return response.data
  },

  async getSession(sessionId: string): Promise<ChatSession> {
    const response = await chatApi.get<ChatSession>(`/v1/chat/sessions/${sessionId}`, {
      headers: await chatHeaders(),
    })
    return response.data
  },

  async streamMessage(
    sessionId: string,
    content: string,
    onEvent: (event: ChatEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const headers = await chatHeaders()
    const streamController = new AbortController()
    let timedOut = false
    let idleTimer: number | undefined

    const abortFromCaller = (): void => streamController.abort(signal?.reason)
    const armIdleTimeout = (): void => {
      window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => {
        timedOut = true
        streamController.abort()
      }, chatStreamIdleTimeoutMs)
    }

    if (signal?.aborted) abortFromCaller()
    else signal?.addEventListener('abort', abortFromCaller, { once: true })
    armIdleTimeout()

    try {
      const response = await window.fetch(
        `${baseUrl}/v1/chat/sessions/${encodeURIComponent(sessionId)}/messages/stream`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ content }),
          signal: streamController.signal,
        },
      )
      if (!response.ok) throw new ApiClientError(await readError(response), response.status)
      if (!response.body) throw new ApiClientError('Le flux du chat est indisponible')
      await consumeChatSse(response.body, (event) => {
        armIdleTimeout()
        onEvent(event)
      })
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'Rekipe met trop de temps à répondre. Vous pouvez réessayer.',
        )
      }
      throw error
    } finally {
      window.clearTimeout(idleTimer)
      signal?.removeEventListener('abort', abortFromCaller)
    }
  },

  async confirmProposal(proposal: MutationProposal): Promise<MutationProposal> {
    const response = await chatApi.post<MutationProposal>(
      `/v1/chat/proposals/${proposal.uuid}/confirm`,
      { confirmation_digest: proposal.confirmation_digest },
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async getProposal(proposalId: string): Promise<MutationProposal> {
    const response = await chatApi.get<MutationProposal>(
      `/v1/chat/proposals/${proposalId}`,
      { headers: await chatHeaders() },
    )
    return response.data
  },

  async cancelProposal(proposalId: string): Promise<MutationProposal> {
    const response = await chatApi.post<MutationProposal>(
      `/v1/chat/proposals/${proposalId}/cancel`,
      undefined,
      { headers: await chatHeaders() },
    )
    return response.data
  },
}
