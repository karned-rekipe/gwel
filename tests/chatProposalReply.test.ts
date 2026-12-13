import assert from 'node:assert/strict'
import test from 'node:test'

import { proposalReplyIntent } from '../src/utils/chatProposalReply.ts'


test('understands short natural confirmations', () => {
  assert.equal(proposalReplyIntent('oui'), 'confirm')
  assert.equal(proposalReplyIntent('OK !'), 'confirm')
  assert.equal(proposalReplyIntent("D'accord"), 'confirm')
  assert.equal(proposalReplyIntent('je confirme.'), 'confirm')
})


test('understands refusal without treating a new request as confirmation', () => {
  assert.equal(proposalReplyIntent('Non'), 'cancel')
  assert.equal(proposalReplyIntent('annule'), 'cancel')
  assert.equal(proposalReplyIntent('oui, mais ajoute aussi des cookies'), null)
  assert.equal(proposalReplyIntent('montre-moi le planning'), null)
})
