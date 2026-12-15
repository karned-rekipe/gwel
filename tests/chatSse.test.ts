import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { consumeChatSse, parseChatSseBlock } from '../src/services/chatSse.ts'


test('parses one typed chat SSE event', () => {
  const event = parseChatSseBlock([
    'event: text_delta',
    'data: {"event":"text_delta","session_id":"s","turn_id":"t","request_id":"r","data":{"text":"Bonjour"}}',
  ].join('\n'))

  assert.equal(event?.event, 'text_delta')
  assert.equal(event?.data.text, 'Bonjour')
  assert.equal(parseChatSseBlock('event: unknown\ndata: {}'), null)
})


test('consumes events split across network chunks', async () => {
  const encoder = new TextEncoder()
  const chunks = [
    'event: started\ndata: {"event":"started","session_id":"s",',
    '"turn_id":"t","request_id":"r","data":{}}\n\n',
    'event: completed\ndata: {"event":"completed","session_id":"s","turn_id":"t","request_id":"r","data":{}}\n\n',
  ]
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)))
      controller.close()
    },
  })
  const names: string[] = []
  await consumeChatSse(stream, (event) => names.push(event.event))
  assert.deepEqual(names, ['started', 'completed'])
})


test('stops reading as soon as a terminal event is received', async () => {
  const encoder = new TextEncoder()
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(
        'event: error\ndata: {"event":"error","session_id":"s","turn_id":"t","request_id":"r","data":{"message":"indisponible"}}\n\n',
      ))
    },
    cancel() {
      cancelled = true
    },
  })
  const names: string[] = []
  await consumeChatSse(stream, (event) => names.push(event.event))

  assert.deepEqual(names, ['error'])
  assert.equal(cancelled, true)
})


test('keeps mutation confirmation inside the assistant question', async () => {
  const component = await readFile(
    new URL('../src/components/organisms/ChatAssistant.vue', import.meta.url),
    'utf8',
  )
  const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
  const vite = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8')
  const service = await readFile(new URL('../src/services/chatService.ts', import.meta.url), 'utf8')

  assert.match(component, /isPendingProposalMessage\(message\)/)
  assert.match(component, /class="chat-message__choices"/)
  assert.match(component, /aria-label="Répondre à la question du chatbot"/)
  assert.match(component, />\s*Non\s*</)
  assert.match(component, />\s*Oui\s*</)
  assert.doesNotMatch(component, /Action proposée/)
  assert.doesNotMatch(component, />Confirmation</)
  assert.doesNotMatch(component, /chat-proposal/)
  assert.doesNotMatch(component, /Répondez oui, OK ou non/)
  assert.doesNotMatch(component, /Répondez simplement/)
  assert.match(component, /proposalReplyIntent/)
  assert.doesNotMatch(component, /activeProposal\.before/)
  assert.doesNotMatch(component, /activeProposal\.after/)
  assert.doesNotMatch(component, /Voir les détails techniques/)
  assert.doesNotMatch(component, /<details/)
  assert.match(component, /@media \(max-width: 620px\)/)
  assert.match(component, /aria-live="polite"/)
  assert.match(component, /aria-controls="chat-panel"/)
  assert.match(component, /:aria-expanded="isOpen"/)
  assert.match(component, /pointer-events: none/)
  assert.match(component, /bottom: max\(88px/)
  assert.match(component, /height: min\(72dvh, 620px\)/)
  assert.match(component, /class="chat-message__bubble chat-typing"/)
  assert.match(component, /Le chatbot prépare sa réponse/)
  assert.match(component, /pendingAssistantId/)
  assert.match(component, /@keyframes chat-dot/)
  assert.match(component, /Démarrer une nouvelle conversation/)
  assert.match(component, /@click="newConversation"/)
  assert.match(component, /composerInput\.value\?\.focus\(\{ preventScroll: true \}\)/)
  assert.equal(component.match(/await focusComposer\(\)/g)?.length, 5)
  assert.match(component, /mealPlanStore\.notifyPlanningChanged\(\)/)
  assert.match(component, /mealPlanStore\.reflectExternalCalendarPatch/)
  assert.match(component, /appliedPlanningPatchFrom\(proposal\)/)
  assert.match(component, /proposal\.status === 'applied'/)
  assert.doesNotMatch(component, /Les ajouts clairs sont appliqués directement/)
  assert.doesNotMatch(component, /Assistant culinaire/)
  assert.match(component, />Chatbot</)
  assert.doesNotMatch(component, /chat-message__author/)
  assert.doesNotMatch(component, />Vous</)
  assert.match(component, /'Votre message' : 'Réponse du chatbot'/)
  assert.match(component, /placeholder="Ajoutez une recette ou planifiez là !"/)
  assert.match(component, /min-height: 52px/)
  assert.match(component, /Ouvrir le chatbot Rekipe/)
  assert.match(component, /chatUserFacingMessage\(message\.content\)/)
  assert.match(component, /chatStreamErrorMessage\(event\)/)
  assert.match(component, /proposalFailureMessage/)
  assert.doesNotMatch(component, /Je n’ai pas pu terminer cette demande/)
  assert.doesNotMatch(component, /Les actions demandent toujours votre confirmation/)
  assert.match(component, /createClientUuid/)
  assert.doesNotMatch(component, /crypto\.randomUUID/)
  assert.doesNotMatch(component, /chat-layer__backdrop/)
  assert.doesNotMatch(component, /aria-modal="true"/)
  assert.match(app, /<ChatAssistant v-if="tenantSession\.activeTenantId" \/>/)
  assert.match(vite, /'\/api\/chat'/)
  assert.match(service, /chatStreamIdleTimeoutMs = 45_000/)
})
