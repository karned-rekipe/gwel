<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppButton from '@/components/atoms/AppButton.vue'
import { appConfig } from '@/config/env'
import { chatService } from '@/services/chatService'
import { useMealPlanStore } from '@/stores/mealPlanStore'
import type { ChatEvent, ChatMessage, ChatSession, MutationProposal } from '@/types/chat'
import { appliedPlanningPatchFrom } from '@/utils/chatPlanningPatch'
import { proposalReplyIntent } from '@/utils/chatProposalReply'
import { createClientUuid } from '@/utils/clientUuid'

type UiState = 'idle' | 'initializing' | 'streaming' | 'confirming' | 'cancelling' | 'error'

const storageKey = `rekipe.chat.session.${appConfig.tenantUri}`
const mealPlanStore = useMealPlanStore()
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
const proposalStatusLabel = computed(() => {
  switch (activeProposal.value?.status) {
    case 'applied': return 'C’est fait.'
    case 'cancelled': return 'D’accord, cette action a été annulée.'
    case 'stale': return 'Les données ont changé. Reformulez simplement votre demande.'
    case 'expired': return 'Cette proposition a expiré. Reformulez simplement votre demande.'
    case 'in_doubt': return 'Je n’ai pas pu vérifier le résultat.'
    case 'executing': return 'Je m’en occupe…'
    case 'failed': return 'Je n’ai pas pu appliquer cette action.'
    default: return 'Répondez simplement « oui » ou « OK » pour confirmer, « non » pour annuler.'
  }
})

const toolLabels: Record<string, string> = {
  recipe_create_recipe: 'Créer une recette',
  recipe_update_recipe: 'Remplacer une recette',
  recipe_patch_recipe: 'Modifier une recette',
  recipe_patch_ingredient_catalog_assignment: 'Classer un ingrédient',
  planning_create_meal_plan: 'Créer un planning',
  planning_update_meal_plan: 'Remplacer un planning',
  planning_patch_meal_plan_slots: 'Modifier des repas',
  planning_transition_meal_plan_status: 'Changer le statut du planning',
  shopping_create_shopping_list: 'Créer une liste de courses',
  shopping_generate_shopping_list_from_meal_plan: 'Générer les courses du planning',
  shopping_generate_shopping_list_from_period: 'Générer les courses de la période',
  shopping_update_shopping_list: 'Renommer la liste de courses',
  shopping_add_manual_shopping_item: 'Ajouter un article',
  shopping_set_shopping_item_checked: 'Modifier un article coché',
}

const scrollToBottom = async (): Promise<void> => {
  await nextTick()
  if (scrollArea.value) scrollArea.value.scrollTop = scrollArea.value.scrollHeight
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
    await nextTick()
    composerInput.value?.focus()
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error
      ? error.message
      : 'La nouvelle conversation n’a pas pu être créée'
  }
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
    await nextTick()
    composerInput.value?.focus()
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : 'Le chat est indisponible'
  }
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
}

const handleEvent = (event: ChatEvent, assistant: ChatMessage): void => {
  switch (event.event) {
    case 'progress':
      progress.value = String(event.data.message ?? 'Analyse en cours')
      break
    case 'tool_started':
      progress.value = 'Consultation de Rekipe…'
      break
    case 'tool_finished':
      progress.value = 'Préparation de la réponse…'
      break
    case 'text_delta':
      assistant.content += String(event.data.text ?? '')
      void scrollToBottom()
      break
    case 'proposal':
      {
        const proposal = event.data.proposal as MutationProposal
        assistant.proposal_id = proposal.uuid
        if (proposal.status === 'applied') {
          activeProposal.value = null
          progress.value = 'Planning mis à jour'
          refreshAppliedDomain(proposal)
        } else {
          activeProposal.value = proposal
          progress.value = 'Confirmation requise'
        }
      }
      break
    case 'error':
      state.value = 'error'
      errorMessage.value = String(event.data.message ?? 'Le chat a rencontré une erreur')
      if (!assistant.content) {
        assistant.content = `Je n’ai pas pu répondre. ${errorMessage.value}`
      }
      break
    case 'completed':
      progress.value = activeProposal.value?.status === 'pending'
        ? 'Confirmation requise'
        : 'Réponse terminée'
      break
  }
}

const send = async (): Promise<void> => {
  const content = draft.value.trim()
  if (!content || !canSend.value) return
  let assistant: ChatMessage | null = null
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
    progress.value = 'Rekipe prépare sa réponse…'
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
      (event) => handleEvent(event, assistantMessage),
      streamController.signal,
    )
    if (!errorMessage.value) {
      state.value = 'idle'
      await refreshSession()
    }
  } catch (error) {
    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : 'Le chat est indisponible'
    if (assistant && !assistant.content) assistant.content = 'Je n’ai pas pu terminer cette demande.'
  } finally {
    streamController = null
    pendingAssistantId.value = null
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

const planningSuccessMessage = (proposal: MutationProposal): string | null => {
  if (proposal.tool.name !== 'planning_patch_meal_plan_slots') return null
  const payload = asRecord(proposal.tool.arguments.payload)
  const operations = payload?.operations
  if (!Array.isArray(operations) || operations.length !== 1) return null
  const operation = asRecord(operations[0])
  const item = asRecord(operation?.item)
  const snapshot = asRecord(item?.recipe_snapshot)
  const title = typeof snapshot?.title === 'string' ? snapshot.title.trim() : ''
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
    activeProposal.value = null
    progress.value = 'Action terminée'
    state.value = 'idle'
  } catch {
    let rereadStatus = proposal.status
    try {
      activeProposal.value = await chatService.getProposal(proposal.uuid)
      rereadStatus = activeProposal.value.status
    } catch {
      // Keep the last known status and explain the outcome in plain language.
    }
    const message = rereadStatus === 'in_doubt'
      ? 'Je n’ai pas pu vérifier si l’action a abouti. Je ne l’ai pas rejouée pour éviter un doublon.'
      : 'Je n’ai pas pu appliquer cette action. Vous pouvez reformuler votre demande et réessayer.'
    messages.value.push(temporaryMessage('assistant', message))
    progress.value = 'Action non terminée'
    state.value = 'idle'
  }
  await scrollToBottom()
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
}

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) return 'Aucune donnée existante'
  return JSON.stringify(value, null, 2)
}

const toolLabel = (name: string): string => toolLabels[name] ?? 'Action Rekipe'

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => {
  streamController?.abort()
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <button
    ref="launcherButton"
    type="button"
    :class="['chat-launcher', { 'chat-launcher--active': isOpen }]"
    :aria-label="isOpen ? 'Fermer l’assistant Rekipe' : 'Ouvrir l’assistant Rekipe'"
    :aria-expanded="isOpen"
    :title="isOpen ? 'Fermer l’assistant Rekipe' : 'Ouvrir l’assistant Rekipe'"
    aria-controls="chat-panel"
    @click="toggle"
  >
    <svg v-if="!isOpen" class="chat-launcher__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5.75A2.75 2.75 0 0 1 6.75 3h10.5A2.75 2.75 0 0 1 20 5.75v7.5A2.75 2.75 0 0 1 17.25 16H10l-4.9 4.08A.68.68 0 0 1 4 19.56V5.75Z" />
      <path d="M8 8.5h8M8 11.5h5" />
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
          <div>
            <p class="chat-panel__eyebrow">Rekipe</p>
            <h2 id="chat-title">Assistant culinaire</h2>
          </div>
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
            <span>Je peux consulter vos recettes, votre planning et vos courses. Un ajout clair est appliqué directement ; je vous demande de choisir en cas d’ambiguïté.</span>
          </div>

          <article
            v-for="message in messages"
            :key="message.uuid"
            :class="['chat-message', `chat-message--${message.role}`]"
          >
            <span class="chat-message__author">{{ message.role === 'user' ? 'Vous' : 'Rekipe' }}</span>
            <div
              v-if="message.uuid === pendingAssistantId && !message.content"
              class="chat-message__bubble chat-typing"
              role="status"
              aria-label="Rekipe prépare sa réponse"
            >
              <span aria-hidden="true"></span>
              <span aria-hidden="true"></span>
              <span aria-hidden="true"></span>
            </div>
            <p v-else class="chat-message__bubble">{{ message.content }}</p>
          </article>

          <article v-if="activeProposal" class="chat-proposal" aria-labelledby="chat-proposal-title">
            <div class="chat-proposal__heading">
              <span aria-hidden="true">✓</span>
              <div>
                <p class="chat-proposal__eyebrow">Action proposée</p>
                <h3 id="chat-proposal-title">{{ toolLabel(activeProposal.tool.name) }}</h3>
              </div>
            </div>
            <p class="chat-proposal__status">{{ proposalStatusLabel }}</p>
            <ul v-if="activeProposal.warnings.length" class="chat-proposal__warnings">
              <li v-for="warning in activeProposal.warnings" :key="warning">{{ warning }}</li>
            </ul>
            <details class="chat-proposal__technical">
              <summary>Voir les détails techniques</summary>
              <div class="chat-proposal__diff">
                <section>
                  <strong>Avant</strong>
                  <pre>{{ formatValue(activeProposal.before) }}</pre>
                </section>
                <section>
                  <strong>Après</strong>
                  <pre>{{ formatValue(activeProposal.after) }}</pre>
                </section>
              </div>
            </details>
            <div v-if="activeProposal.status === 'pending'" class="chat-proposal__actions">
              <AppButton variant="secondary" :disabled="!canActOnProposal" @click="cancelProposal()">
                Non
              </AppButton>
              <AppButton :disabled="!canActOnProposal" @click="confirmProposal()">
                Oui, confirmer
              </AppButton>
            </div>
          </article>

          <p v-if="errorMessage" class="chat-error" role="alert">{{ errorMessage }}</p>
        </div>

        <footer class="chat-composer">
          <p class="chat-composer__status">
            <span v-if="isBusy && state !== 'streaming'" class="chat-spinner" aria-hidden="true"></span>
            {{ isBusy ? progress : activeProposal?.status === 'pending' ? 'Répondez oui, OK ou non.' : 'Les ajouts clairs sont appliqués directement.' }}
          </p>
          <form class="chat-composer__form" @submit.prevent="send">
            <label class="visually-hidden" for="chat-input">Votre message</label>
            <textarea
              id="chat-input"
              ref="composerInput"
              v-model="draft"
              rows="2"
              maxlength="12000"
              placeholder="Demandez une recette, un planning, une liste…"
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

.chat-panel__header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 20px; border-bottom: 1px solid var(--color-border); }
.chat-panel__header h2 { margin: 0; font: 700 1.25rem/1.2 var(--font-editorial); }
.chat-panel__eyebrow, .chat-proposal__eyebrow { margin: 0 0 3px; color: var(--color-primary); font-size: .72rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
.chat-panel__actions { display: flex; align-items: center; gap: 4px; }
.chat-panel__new { min-height: 38px; display: inline-flex; align-items: center; gap: 4px; padding: 0 9px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-primary-dark); font-size: .78rem; font-weight: 760; cursor: pointer; }
.chat-panel__new:hover:not(:disabled) { background: var(--color-accent-soft); }
.chat-panel__new:disabled { opacity: .45; cursor: not-allowed; }
.chat-panel__close { width: 42px; height: 42px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); font-size: 1.65rem; cursor: pointer; }
.chat-panel__close:hover { background: var(--color-accent-soft); color: var(--color-primary-dark); }

.chat-panel__messages { overflow-y: auto; padding: 18px; background: linear-gradient(180deg, var(--color-accent-softer), var(--color-surface) 180px); }
.chat-empty { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 36px 20px; color: var(--color-text-secondary); text-align: center; }
.chat-empty strong { color: var(--color-text-primary); font: 700 1.18rem/1.25 var(--font-editorial); }
.chat-empty__icon { width: 52px; height: 52px; display: grid; place-items: center; border-radius: 18px; background: var(--color-accent-soft); color: var(--color-primary); font-size: 1.4rem; }
.chat-message { max-width: 88%; margin: 0 0 14px; }
.chat-message__author { display: block; margin: 0 8px 4px; color: var(--color-text-tertiary); font-size: .72rem; font-weight: 720; }
.chat-message__bubble { margin: 0; padding: 11px 13px; border: 1px solid var(--color-border); border-radius: 4px 16px 16px; background: var(--color-surface); white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-message--user { margin-left: auto; }
.chat-message--user .chat-message__author { text-align: right; }
.chat-message--user .chat-message__bubble { border-color: var(--color-primary); border-radius: 16px 4px 16px 16px; background: var(--color-primary); color: #fff; }
.chat-typing { width: fit-content; min-width: 56px; display: flex; align-items: center; justify-content: center; gap: 5px; }
.chat-typing span { width: 7px; height: 7px; border-radius: 50%; background: var(--color-primary); animation: chat-dot 1.15s ease-in-out infinite; }
.chat-typing span:nth-child(2) { animation-delay: 150ms; }
.chat-typing span:nth-child(3) { animation-delay: 300ms; }

.chat-proposal { margin: 18px 0; padding: 16px; border: 1px solid color-mix(in srgb, var(--color-primary) 32%, var(--color-border)); border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: var(--shadow-sm); }
.chat-proposal__heading { display: flex; gap: 10px; align-items: center; }
.chat-proposal__heading > span { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px; background: var(--color-accent-soft); color: var(--color-primary-dark); font-weight: 800; }
.chat-proposal h3 { margin: 0; font-size: 1rem; }
.chat-proposal__status { margin: 12px 0; color: var(--color-text-secondary); font-size: .86rem; }
.chat-proposal__technical { margin-top: 12px; }
.chat-proposal__diff { display: grid; gap: 10px; padding: 0 11px 11px; }
.chat-proposal__diff section { min-width: 0; }
.chat-proposal__diff strong { display: block; margin-bottom: 4px; color: var(--color-text-secondary); font-size: .76rem; }
.chat-proposal details { border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-accent-softer); }
.chat-proposal summary { padding: 9px 11px; cursor: pointer; font-size: .82rem; font-weight: 750; }
.chat-proposal pre { max-height: 180px; margin: 0; overflow: auto; color: var(--color-text-secondary); font: 500 .74rem/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre-wrap; }
.chat-proposal__warnings { margin: 12px 0 0; padding-left: 20px; color: var(--color-danger-dark); font-size: .82rem; }
.chat-proposal__actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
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
