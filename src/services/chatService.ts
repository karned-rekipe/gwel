import { appConfig } from '@/config/env'
import { consumeChatSse } from '@/services/chatSse'
import { ApiClientError, buildAuthorizedHeaders, createHttpClient } from '@/services/http'
import type { ChatEvent, ChatSession, MutationProposal } from '@/types/chat'

const baseUrl = appConfig.services.chatAgentApiBaseUrl.replace(/\/$/, '')
const chatApi = createHttpClient(baseUrl, 120_000)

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
    const response = await window.fetch(
      `${baseUrl}/v1/chat/sessions/${encodeURIComponent(sessionId)}/messages/stream`,
      {
        method: 'POST',
        headers: await chatHeaders(),
        body: JSON.stringify({ content }),
        signal,
      },
    )
    if (!response.ok) throw new ApiClientError(await readError(response), response.status)
    if (!response.body) throw new ApiClientError('Le flux du chat est indisponible')
    await consumeChatSse(response.body, onEvent)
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
