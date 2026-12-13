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


test('keeps mutation confirmation visible and responsive', async () => {
  const component = await readFile(
    new URL('../src/components/organisms/ChatAssistant.vue', import.meta.url),
    'utf8',
  )
  const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
  const vite = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8')

  assert.match(component, /Votre confirmation est requise/)
  assert.match(component, /Annuler/)
  assert.match(component, /Confirmer/)
  assert.match(component, /activeProposal\.before/)
  assert.match(component, /activeProposal\.after/)
  assert.match(component, /@media \(max-width: 620px\)/)
  assert.match(component, /aria-live="polite"/)
  assert.match(component, /aria-controls="chat-panel"/)
  assert.match(component, /:aria-expanded="isOpen"/)
  assert.match(component, /pointer-events: none/)
  assert.match(component, /bottom: max\(88px/)
  assert.match(component, /height: min\(72dvh, 620px\)/)
  assert.doesNotMatch(component, /chat-layer__backdrop/)
  assert.doesNotMatch(component, /aria-modal="true"/)
  assert.match(app, /<ChatAssistant \/>/)
  assert.match(vite, /'\/api\/chat'/)
})
