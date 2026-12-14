import assert from 'node:assert/strict'
import test from 'node:test'

import {
  chatStreamErrorMessage,
  proposalFailureMessage,
  uncertainResultMessage,
} from '../src/utils/chatErrorMessage.ts'
import type { ChatEvent } from '../src/types/chat.ts'

const errorEvent = (code: string, message: string): ChatEvent => ({
  event: 'error',
  session_id: 'session',
  turn_id: 'turn',
  request_id: 'request',
  data: { code, message },
})

test('shows the sanitized explanation returned by the chat agent', () => {
  const message = chatStreamErrorMessage(errorEvent(
    'internal_error',
    'Je n’ai pas pu préparer ce déplacement. Rien n’a été modifié. Précisez les deux créneaux.',
  ))

  assert.match(message, /préparer ce déplacement/)
  assert.match(message, /Précisez les deux créneaux/)
})

test('replaces legacy technical errors with an actionable explanation', () => {
  const message = chatStreamErrorMessage(errorEvent(
    'internal_error',
    'Le tour conversationnel a échoué',
  ))

  assert.match(message, /avant la confirmation/)
  assert.match(message, /recette, le jour et le repas/)
  assert.doesNotMatch(message, /tour conversationnel/)
  assert.doesNotMatch(message, /vous pouvez réessayer/)
})

test('explains expired and stale confirmations without technical details', () => {
  assert.match(proposalFailureMessage('expired'), /trop longtemps et a expiré/)
  assert.match(proposalFailureMessage('expired'), /nouvelle confirmation/)
  assert.match(proposalFailureMessage('stale'), /planning a changé/)
  assert.match(proposalFailureMessage('stale'), /planning actuel/)
})

test('keeps an uncertain write distinct from a safe failure', () => {
  assert.equal(
    chatStreamErrorMessage(errorEvent('execution_in_doubt', 'Résultat MCP incertain')),
    uncertainResultMessage,
  )
  assert.match(proposalFailureMessage('in_doubt'), /éviter un doublon/)
})
