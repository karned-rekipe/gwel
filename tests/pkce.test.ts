import assert from 'node:assert/strict'
import test from 'node:test'

import { createPkceCodeChallenge, sha256Fallback } from '../src/services/pkce.ts'

const hex = (bytes: Uint8Array): string => (
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
)

test('computes SHA-256 without SubtleCrypto', () => {
  assert.equal(
    hex(sha256Fallback(new TextEncoder().encode('abc'))),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})

test('computes the RFC 7636 PKCE S256 challenge without SubtleCrypto', async () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'

  assert.equal(
    await createPkceCodeChallenge(verifier, null),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  )
})

test('prefers SubtleCrypto when it is available', async () => {
  let called = false
  const subtle = {
    async digest(algorithm: AlgorithmIdentifier, data: BufferSource): Promise<ArrayBuffer> {
      called = algorithm === 'SHA-256'
      return sha256Fallback(new Uint8Array(data as ArrayBuffer)).buffer
    },
  } as SubtleCrypto

  await createPkceCodeChallenge('verifier', subtle)

  assert.equal(called, true)
})
