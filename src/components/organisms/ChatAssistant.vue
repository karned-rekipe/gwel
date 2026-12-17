<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '@/components/atoms/AppButton.vue'
import { appConfig } from '@/config/env'
import { getActiveTenantId } from '@/services/tenantContext'
import { recipeKeys } from '@/composables/useRecipeQueries'
import { chatService } from '@/services/chatService'
import { useMealPlanStore } from '@/stores/mealPlanStore'
import { useRecipeCatalogStore } from '@/stores/recipeCatalogStore'
import type { ChatEvent, ChatMessage, ChatSession, MutationProposal } from '@/types/chat'
import { appliedPlanningPatchFrom } from '@/utils/chatPlanningPatch'
import {
  createdRecipeUuid,
  recipeCreationMessage,
  shouldRefreshRecipeCatalog,
} from '@/utils/chatRecipeCreation'
import {
  chatStreamErrorMessage,
  chatUserFacingMessage,
  proposalFailureMessage,
} from '@/utils/chatErrorMessage'
import { proposalReplyIntent } from '@/utils/chatProposalReply'
import { createClientUuid } from '@/utils/clientUuid'

type UiState = 'idle' | 'initializing' | 'streaming' | 'confirming' | 'cancelling' | 'error'

const storageKey = `rekipe.chat.session.${getActiveTenantId() ?? appConfig.tenantId}`
const mealPlanStore = useMealPlanStore()
const recipeCatalog = useRecipeCatalogStore()
const queryClient = useQueryClient()
const route = useRoute()
const router = useRouter()
const isOpen = ref(false)
const state = ref<UiState>('idle')
const session = ref<ChatSession | null>(null)
const messages = ref<ChatMessage[]>([])
const draft = ref('')
const progress = ref('Prêt à vous aider')
const errorMessage = ref('')
const activeProposal = ref<MutationProposal | null>(null)
const scrollArea = ref<HTMLElement | null>(null)
const launcherButton = ref<HTMLButtonElement | null>(null)
const composerInput = ref<HTMLTextAreaElement | null>(null)
const pendingAssistantId = ref<string | null>(null)
let streamController: AbortController | null = null

const isBusy = computed(() => ['initializing', 'streaming', 'confirming', 'cancelling'].includes(state.value))
const canSend = computed(() => draft.value.trim().length > 0 && !isBusy.value)
const canActOnProposal = computed(() => activeProposal.value?.status === 'pending' && !isBusy.value)

const isPendingProposalMessage = (message: ChatMessage): boolean => (
  activeProposal.value?.status === 'pending'
  && message.proposal_id === activeProposal.value.uuid
)

const scrollToBottom = async (): Promise<void> => {
  await nextTick()
  if (scrollArea.value) scrollArea.value.scrollTop = scrollArea.value.scrollHeight
}

const focusComposer = async (): Promise<void> => {
  await nextTick()
  if (isOpen.value && !isBusy.value) {
    composerInput.value?.focus({ preventScroll: true })
  }
}

const restoreProposal = async (): Promise<void> => {
  const proposalId = [...messages.value]
    .reverse()
    .find((message) => message.proposal_id)?.proposal_id
  if (!proposalId) return
  try {
    const restored = await chatService.getProposal(proposalId)
    activeProposal.value = restored.status === 'pending' ? restored : null
  } catch {
    activeProposal.value = null
  }
}

const createSession = async (): Promise<ChatSession> => {
  const created = await chatService.createSession()
  window.localStorage.setItem(storageKey, created.uuid)
  return created
}

const newConversation = async (): Promise<void> => {
  if (isBusy.value) return
  state.value = 'initializing'
  errorMessage.value = ''
  progress.value = 'Nouvelle conversation…'
  try {
    const created = await createSession()
    session.value = created
    messages.value = []
    activeProposal.value = null
    draft.value = ''
    pendingAssistantId.value = null
    state.value = 'idle'
    progress.value = 'Prêt à vous aider'
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error
      ? error.message
      : 'La nouvelle conversation n’a pas pu être créée'
  }
  await focusComposer()
}

const ensureSession = async (): Promise<void> => {
  if (session.value) return
  state.value = 'initializing'
  errorMessage.value = ''
  const storedId = window.localStorage.getItem(storageKey)
  try {
    session.value = storedId ? await chatService.getSession(storedId) : await createSession()
  } catch {
    window.localStorage.removeItem(storageKey)
    session.value = await createSession()
  }
  messages.value = [...session.value.messages]
  await restoreProposal()
  state.value = 'idle'
  await scrollToBottom()
}

const open = async (): Promise<void> => {
  isOpen.value = true
  try {
    await ensureSession()
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : 'Le chat est indisponible'
  }
  await focusComposer()
}

const close = (): void => {
  isOpen.value = false
  void nextTick(() => launcherButton.value?.focus())
}

const toggle = (): void => {
  if (isOpen.value) close()
  else void open()
}

const handleKeydown = (event: KeyboardEvent): void => {
  if (event.key === 'Escape' && isOpen.value) close()
}

const handleStartOnboarding = async (event: Event): Promise<void> => {
  const prompt = event instanceof CustomEvent && typeof event.detail?.prompt === 'string'
    ? event.detail.prompt
    : 'Reprends la configuration de mon foyer.'
  const requestedSessionId = event instanceof CustomEvent && typeof event.detail?.sessionId === 'string'
    ? event.detail.sessionId
    : null
  if (isBusy.value) return
  isOpen.value = true
  state.value = 'initializing'
  errorMessage.value = ''
  progress.value = 'Reprise de votre configuration…'
  try {
    const restored = requestedSessionId
      ? await chatService.getSession(requestedSessionId)
      : (await chatService.startOnboarding()).session
    session.value = restored
    messages.value = [...restored.messages]
    activeProposal.value = null
    pendingAssistantId.value = null
    window.localStorage.setItem(storageKey, restored.uuid)
    await restoreProposal()
    state.value = 'idle'
    draft.value = prompt
    await send()
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error
      ? chatUserFacingMessage(error.message)
      : 'Le parcours de configuration est indisponible'
  }
  await focusComposer()
}

const temporaryMessage = (role: 'user' | 'assistant', content: string): ChatMessage => ({
  uuid: `local-${createClientUuid()}`,
  role,
  content,
  proposal_id: null,
  created_at: new Date().toISOString(),
})

const refreshSession = async (): Promise<void> => {
  if (!session.value) return
  session.value = await chatService.getSession(session.value.uuid)
  messages.value = [...session.value.messages]
  await scrollToBottom()
}

const refreshAppliedDomain = (proposal: MutationProposal): void => {
  if (shouldRefreshRecipeCatalog(proposal)) {
    recipeCatalog.markStale()
    void recipeCatalog.refresh({ force: true, foreground: false })
    void queryClient.invalidateQueries({ queryKey: recipeKeys.all })
  }
  if (proposal.status === 'applied' && proposal.tool.name.startsWith('planning_')) {
    const planningPatch = appliedPlanningPatchFrom(proposal)
    if (planningPatch) {
      mealPlanStore.reflectExternalCalendarPatch(
        planningPatch.planUuid,
        planningPatch.operations,
      )
    }
    mealPlanStore.notifyPlanningChanged()
  }
  if (proposal.status === 'applied') {
    window.dispatchEvent(new Event('rekipe:onboarding-refresh'))
  }
}

const handleEvent = (event: ChatEvent, assistant: ChatMessage): boolean => {
  switch (event.event) {
    case 'progress':
      progress.value = String(event.data.message ?? 'Analyse en cours')
      return false
    case 'tool_started':
      progress.value = 'Consultation de Rekipe…'
      return false
    case 'tool_finished':
      progress.value = 'Préparation de la réponse…'
      return false
    case 'text_delta':
      assistant.content += String(event.data.text ?? '')
      void scrollToBottom()
      return false
    case 'proposal':
      {
        const proposal = event.data.proposal as MutationProposal
        assistant.proposal_id = proposal.uuid
        if (proposal.status === 'applied') {
          activeProposal.value = null
          progress.value = 'Planning mis à jour'
          refreshAppliedDomain(proposal)
        } else if (proposal.status === 'pending') {
          activeProposal.value = proposal
          progress.value = 'Confirmation requise'
        } else {
          activeProposal.value = null
        }
      }
      return false
    case 'error':
      errorMessage.value = ''
      if (!assistant.content) assistant.content = chatStreamErrorMessage(event)
      progress.value = 'Demande non terminée'
      return true
    case 'completed':
      progress.value = activeProposal.value?.status === 'pending'
        ? 'Confirmation requise'
        : 'Réponse terminée'
      return false
  }
  return false
}

const send = async (): Promise<void> => {
  const content = draft.value.trim()
  if (!content || !canSend.value) return
  let assistant: ChatMessage | null = null
  let streamFailed = false
  try {
    await ensureSession()
    if (!session.value) throw new Error('La conversation n’a pas pu être ouverte')

    const replyIntent = activeProposal.value?.status === 'pending'
      ? proposalReplyIntent(content)
      : null
    draft.value = ''
    errorMessage.value = ''
    if (replyIntent) {
      messages.value.push(temporaryMessage('user', content))
      await scrollToBottom()
      if (replyIntent === 'confirm') await confirmProposal(false)
      else await cancelProposal(false)
      return
    }

    activeProposal.value = null
    state.value = 'streaming'
    progress.value = 'Le chatbot prépare sa réponse…'
    const user = temporaryMessage('user', content)
    const assistantMessage = temporaryMessage('assistant', '')
    assistant = assistantMessage
    pendingAssistantId.value = assistantMessage.uuid
    messages.value.push(user, assistantMessage)
    await scrollToBottom()

    streamController = new AbortController()
    await chatService.streamMessage(
      session.value.uuid,
      content,
      (event) => {
        streamFailed = handleEvent(event, assistantMessage) || streamFailed
      },
      streamController.signal,
    )
    state.value = 'idle'
    if (!streamFailed) await refreshSession()
  } catch (error) {
    const message = error instanceof Error ? chatUserFacingMessage(error.message) : 'Le chat est indisponible'
    if (assistant) {
      if (!assistant.content) assistant.content = message
      errorMessage.value = ''
      state.value = 'idle'
    } else {
      state.value = 'error'
      errorMessage.value = message
    }
  } finally {
    streamController = null
    pendingAssistantId.value = null
    await focusComposer()
  }
}

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
)

const formatProposalDate = (value: unknown): string | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

const planningOperationTitle = (operation: Record<string, unknown> | null): string => {
  const item = asRecord(operation?.item)
  const snapshot = asRecord(item?.recipe_snapshot)
  return typeof snapshot?.title === 'string' ? snapshot.title.trim() : ''
}

const planningSuccessMessage = (proposal: MutationProposal): string | null => {
  if (!['planning_patch_calendar', 'planning_patch_meal_plan_slots'].includes(proposal.tool.name)) return null
  const payload = asRecord(proposal.tool.arguments.payload)
  const operations = payload?.operations
  if (!Array.isArray(operations)) return null
  if (operations.length === 2) {
    const removal = operations.map(asRecord).find((operation) => operation?.op === 'remove_item')
    const addition = operations.map(asRecord).find((operation) => operation?.op === 'add_item')
    const title = planningOperationTitle(addition ?? null)
    const plannedDate = formatProposalDate(addition?.slot_date)
    const slotLabels: Record<string, string> = {
      breakfast: 'petit-déjeuner',
      lunch: 'déjeuner',
      gouter: 'goûter',
      dinner: 'dîner',
    }
    const slotCode = typeof addition?.slot_code === 'string' ? addition.slot_code : ''
    const slot = slotLabels[slotCode] ?? slotCode
    if (removal && addition && title && plannedDate && slot) {
      return `C’est fait : « ${title.charAt(0).toLocaleUpperCase('fr-FR')}${title.slice(1)} » a été déplacée au ${slot} du ${plannedDate}.`
    }
  }
  if (operations.length !== 1) return null
  const operation = asRecord(operations[0])
  const item = asRecord(operation?.item)
  const title = planningOperationTitle(operation)
  const plannedDate = formatProposalDate(operation?.slot_date)
  const slotLabels: Record<string, string> = {
    breakfast: 'petit-déjeuner',
    lunch: 'déjeuner',
    gouter: 'goûter',
    dinner: 'dîner',
  }
  const slotCode = typeof operation?.slot_code === 'string' ? operation.slot_code : ''
  const slot = slotLabels[slotCode] ?? slotCode
  const headcount = typeof item?.headcount === 'number' ? item.headcount : null
  if (!title || !plannedDate || !slot) return null
  const people = headcount ? ` pour ${headcount} personnes` : ''
  return `C’est fait : « ${title.charAt(0).toLocaleUpperCase('fr-FR')}${title.slice(1)} » a été ajoutée au ${slot} du ${plannedDate}${people}.`
}

const actionSuccessMessage = (proposal: MutationProposal): string => {
  const recipeCreation = recipeCreationMessage(proposal)
  if (recipeCreation) return recipeCreation
  const planningMessage = planningSuccessMessage(proposal)
  if (planningMessage) return planningMessage
  if (proposal.tool.name.startsWith('planning_')) {
    return 'C’est fait. Votre planning a été mis à jour dans Rekipe.'
  }
  if (proposal.tool.name.startsWith('shopping_')) {
    return 'C’est fait. Vos courses ont été mises à jour dans Rekipe.'
  }
  if (proposal.tool.name.startsWith('recipe_')) {
    return 'C’est fait. Votre recette a été mise à jour dans Rekipe.'
  }
  return 'C’est fait. La modification a été appliquée dans Rekipe.'
}

const confirmProposal = async (appendReply = true): Promise<void> => {
  if (!activeProposal.value || !canActOnProposal.value) return
  const proposal = activeProposal.value
  if (appendReply) messages.value.push(temporaryMessage('user', 'Oui'))
  state.value = 'confirming'
  errorMessage.value = ''
  progress.value = 'Application dans Rekipe…'
  try {
    const appliedProposal = await chatService.confirmProposal(proposal)
    refreshAppliedDomain(appliedProposal)
    messages.value.push(temporaryMessage('assistant', actionSuccessMessage(appliedProposal)))
    const recipeUuid = createdRecipeUuid(appliedProposal)
    if (route.name === 'onboarding' && recipeUuid) {
      await router.push({ name: 'recipes-detail', params: { id: recipeUuid } })
    }
    activeProposal.value = null
    progress.value = 'Action terminée'
    state.value = 'idle'
  } catch (error) {
    let rereadStatus = proposal.status
    try {
      const reread = await chatService.getProposal(proposal.uuid)
      rereadStatus = reread.status
      activeProposal.value = reread.status === 'pending' ? reread : null
    } catch {
      // Keep the last known status and explain the outcome in plain language.
    }
    const message = proposalFailureMessage(
      rereadStatus,
      error instanceof Error ? error.message : '',
    )
    messages.value.push(temporaryMessage('assistant', message))
    progress.value = 'Action non terminée'
    state.value = 'idle'
  }
  await scrollToBottom()
  await focusComposer()
}

const cancelProposal = async (appendReply = true): Promise<void> => {
  if (!activeProposal.value || !canActOnProposal.value) return
  if (appendReply) messages.value.push(temporaryMessage('user', 'Non'))
  state.value = 'cancelling'
  errorMessage.value = ''
  progress.value = 'Annulation…'
  try {
    await chatService.cancelProposal(activeProposal.value.uuid)
    activeProposal.value = null
    messages.value.push(temporaryMessage('assistant', 'D’accord, je n’ai rien modifié.'))
    progress.value = 'Action annulée'
    state.value = 'idle'
  } catch {
    messages.value.push(temporaryMessage('assistant', 'Je n’ai pas pu annuler cette proposition.'))
    progress.value = 'Annulation non terminée'
    state.value = 'idle'
  }
  await scrollToBottom()
  await focusComposer()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('rekipe:start-onboarding', handleStartOnboarding)
})
onBeforeUnmount(() => {
  streamController?.abort()
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('rekipe:start-onboarding', handleStartOnboarding)
})
</script>

<template>
  <button
    ref="launcherButton"
    type="button"
    :class="['chat-launcher', { 'chat-launcher--active': isOpen }]"
    :aria-label="isOpen ? 'Fermer le chatbot Rekipe' : 'Ouvrir le chatbot Rekipe'"
    :aria-expanded="isOpen"
    :title="isOpen ? 'Fermer le chatbot Rekipe' : 'Ouvrir le chatbot Rekipe'"
    aria-controls="chat-panel"
    @click="toggle"
  >
    <svg v-if="!isOpen" class="chat-launcher__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 7.5h10A2.5 2.5 0 0 1 19.5 10v6A2.5 2.5 0 0 1 17 18.5H7A2.5 2.5 0 0 1 4.5 16v-6A2.5 2.5 0 0 1 7 7.5Z" />
      <path d="M12 4v3.5M10.5 3.5h3M8.5 12h.01M15.5 12h.01M9 15h6M4.5 11H3M21 11h-1.5" />
    </svg>
    <svg v-else class="chat-launcher__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m7 7 10 10M17 7 7 17" />
    </svg>
  </button>

  <Teleport to="body">
    <div v-if="isOpen" class="chat-layer">
      <section
        id="chat-panel"
        class="chat-panel"
        role="dialog"
        aria-labelledby="chat-title"
      >
        <header class="chat-panel__header">
          <h2 id="chat-title" class="chat-panel__eyebrow">Chatbot</h2>
          <div class="chat-panel__actions">
            <button
              type="button"
              class="chat-panel__new"
              :disabled="isBusy"
              aria-label="Démarrer une nouvelle conversation"
              title="Nouvelle conversation"
              @click="newConversation"
            >
              <span aria-hidden="true">＋</span>
              Nouveau
            </button>
            <button type="button" class="chat-panel__close" aria-label="Fermer l’assistant" @click="close">×</button>
          </div>
        </header>

        <div ref="scrollArea" class="chat-panel__messages" aria-live="polite" :aria-busy="state === 'streaming'">
          <div v-if="state === 'initializing'" class="chat-empty">
            <span class="chat-spinner" aria-hidden="true"></span>
            Ouverture de la conversation…
          </div>
          <div v-else-if="messages.length === 0" class="chat-empty">
            <span class="chat-empty__icon" aria-hidden="true">✦</span>
            <strong>Que souhaitez-vous faire ?</strong>
            <span>Je peux consulter vos recettes, votre planning et vos courses.</span>
          </div>

          <article
            v-for="message in messages"
            :key="message.uuid"
            :class="['chat-message', `chat-message--${message.role}`]"
            :aria-label="message.role === 'user' ? 'Votre message' : 'Réponse du chatbot'"
          >
            <div
              v-if="message.uuid === pendingAssistantId && !message.content"
              class="chat-message__bubble chat-typing"
              role="status"
              aria-label="Le chatbot prépare sa réponse"
            >
              <span aria-hidden="true"></span>
              <span aria-hidden="true"></span>
              <span aria-hidden="true"></span>
            </div>
            <div v-else class="chat-message__bubble">
              <p class="chat-message__text">{{ chatUserFacingMessage(message.content) }}</p>
              <div
                v-if="isPendingProposalMessage(message)"
                class="chat-message__choices"
                role="group"
                aria-label="Répondre à la question du chatbot"
              >
                <AppButton variant="secondary" :disabled="!canActOnProposal" @click="cancelProposal()">
                  Non
                </AppButton>
                <AppButton :disabled="!canActOnProposal" @click="confirmProposal()">
                  Oui
                </AppButton>
              </div>
            </div>
          </article>

          <p v-if="errorMessage" class="chat-error" role="alert">{{ errorMessage }}</p>
        </div>

        <footer class="chat-composer">
          <p v-if="isBusy" class="chat-composer__status">
            <span v-if="isBusy && state !== 'streaming'" class="chat-spinner" aria-hidden="true"></span>
            {{ progress }}
          </p>
          <form class="chat-composer__form" @submit.prevent="send">
            <label class="visually-hidden" for="chat-input">Votre message</label>
            <textarea
              id="chat-input"
              ref="composerInput"
              v-model="draft"
              rows="2"
              maxlength="12000"
              placeholder="Ajoutez une recette ou planifiez là !"
              :disabled="isBusy"
              @keydown.enter.exact.prevent="send"
            ></textarea>
            <button type="submit" :disabled="!canSend" aria-label="Envoyer le message">➜</button>
          </form>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.chat-launcher {
  position: fixed;
  z-index: 320;
  right: max(18px, env(safe-area-inset-right));
  bottom: max(18px, env(safe-area-inset-bottom));
  width: 58px;
  height: 58px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--color-primary) 36%, var(--color-border));
  border-radius: 50%;
  background: var(--color-primary);
  color: #fff;
  box-shadow: var(--shadow-lg);
  cursor: pointer;
  transition: transform 160ms ease, background 160ms ease, box-shadow 160ms ease;
}

.chat-launcher:hover { transform: translateY(-2px); background: var(--color-primary-dark); box-shadow: var(--shadow-xl); }
.chat-launcher--active { background: var(--color-primary-dark); }
.chat-launcher:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 3px; }
.chat-launcher__icon { width: 27px; height: 27px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.chat-launcher__icon path:first-child { fill: color-mix(in srgb, currentColor 12%, transparent); }
.chat-launcher--active .chat-launcher__icon path:first-child { fill: none; }

.chat-layer { position: fixed; z-index: 300; inset: 0; pointer-events: none; }
.chat-panel {
  position: absolute;
  right: max(18px, env(safe-area-inset-right));
  bottom: max(88px, calc(env(safe-area-inset-bottom) + 76px));
  width: min(430px, calc(100vw - 36px));
  height: min(680px, calc(100dvh - 112px));
  max-height: calc(100dvh - 112px);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  box-shadow: var(--shadow-xl);
  pointer-events: auto;
  animation: chat-panel-in 160ms ease-out;
}

.chat-panel__header { display: flex; min-height: 52px; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 12px 6px 16px; border-bottom: 1px solid var(--color-border); }
.chat-panel__header h2.chat-panel__eyebrow { margin: 0; font-family: inherit; }
.chat-panel__eyebrow { margin: 0; color: var(--color-primary); font-size: .72rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
.chat-panel__actions { display: flex; align-items: center; gap: 4px; }
.chat-panel__new { min-height: 40px; display: inline-flex; align-items: center; gap: 4px; padding: 0 8px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-primary-dark); font-size: .78rem; font-weight: 760; cursor: pointer; }
.chat-panel__new:hover:not(:disabled) { background: var(--color-accent-soft); }
.chat-panel__new:disabled { opacity: .45; cursor: not-allowed; }
.chat-panel__close { width: 40px; height: 40px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); font-size: 1.5rem; cursor: pointer; }
.chat-panel__close:hover { background: var(--color-accent-soft); color: var(--color-primary-dark); }

.chat-panel__messages { overflow-y: auto; padding: 18px; background: linear-gradient(180deg, var(--color-accent-softer), var(--color-surface) 180px); }
.chat-empty { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 36px 20px; color: var(--color-text-secondary); text-align: center; }
.chat-empty strong { color: var(--color-text-primary); font: 700 1.18rem/1.25 var(--font-editorial); }
.chat-empty__icon { width: 52px; height: 52px; display: grid; place-items: center; border-radius: 18px; background: var(--color-accent-soft); color: var(--color-primary); font-size: 1.4rem; }
.chat-message { max-width: 88%; margin: 0 0 14px; }
.chat-message__bubble { margin: 0; padding: 11px 13px; border: 1px solid var(--color-border); border-radius: 4px 16px 16px; background: var(--color-surface); }
.chat-message__text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-message__choices { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border); }
.chat-message--user { margin-left: auto; }
.chat-message--user .chat-message__bubble { border-color: var(--color-primary); border-radius: 16px 4px 16px 16px; background: var(--color-primary); color: #fff; }
.chat-typing { width: fit-content; min-width: 56px; display: flex; align-items: center; justify-content: center; gap: 5px; }
.chat-typing span { width: 7px; height: 7px; border-radius: 50%; background: var(--color-primary); animation: chat-dot 1.15s ease-in-out infinite; }
.chat-typing span:nth-child(2) { animation-delay: 150ms; }
.chat-typing span:nth-child(3) { animation-delay: 300ms; }

.chat-error { padding: 11px 13px; border-radius: var(--radius-md); font-size: .86rem; }
.chat-error { background: color-mix(in srgb, var(--color-danger) 10%, var(--color-surface)); color: var(--color-danger-dark); }

.chat-composer { padding: 12px 14px max(14px, env(safe-area-inset-bottom)); border-top: 1px solid var(--color-border); background: var(--color-surface); }
.chat-composer__status { min-height: 20px; display: flex; align-items: center; gap: 7px; margin: 0 2px 8px; color: var(--color-text-tertiary); font-size: .74rem; }
.chat-composer__form { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 8px; }
.chat-composer textarea { width: 100%; min-height: 48px; max-height: 130px; resize: vertical; padding: 11px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-background-alt); color: var(--color-text-primary); }
.chat-composer textarea:focus { border-color: var(--color-focus); outline: 2px solid color-mix(in srgb, var(--color-focus) 24%, transparent); }
.chat-composer button { width: 48px; height: 48px; border: 0; border-radius: var(--radius-md); background: var(--color-primary); color: #fff; font-size: 1.2rem; cursor: pointer; }
.chat-composer button:disabled { opacity: .45; cursor: not-allowed; }
.chat-spinner { width: 14px; height: 14px; display: inline-block; flex: 0 0 auto; border: 2px solid var(--color-secondary-dark); border-top-color: var(--color-primary); border-radius: 50%; animation: chat-spin .8s linear infinite; }
@keyframes chat-spin { to { transform: rotate(360deg); } }
@keyframes chat-dot { 0%, 60%, 100% { opacity: .35; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-4px); } }
@keyframes chat-panel-in { from { opacity: 0; transform: translateY(10px) scale(.98); } }

@media (max-width: 620px) {
  .chat-launcher { right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); width: 54px; height: 54px; }
  .chat-panel {
    right: max(10px, env(safe-area-inset-right));
    bottom: max(78px, calc(env(safe-area-inset-bottom) + 68px));
    left: max(10px, env(safe-area-inset-left));
    width: auto;
    height: min(72dvh, 620px);
    min-height: min(420px, calc(100dvh - 96px));
    max-height: calc(100dvh - 96px);
    border-radius: var(--radius-xl);
  }
  .chat-panel__messages { padding: 14px; }
  .chat-message { max-width: 92%; }
}

@media (prefers-reduced-motion: reduce) {
  .chat-launcher { transition: none; }
  .chat-panel, .chat-spinner, .chat-typing span { animation: none; }
}
</style>
