import assert from 'node:assert/strict'
import test from 'node:test'

import { createAsyncQueue } from '../src/utils/asyncQueue.ts'

test('runs asynchronous operations in invocation order', async () => {
  const enqueue = createAsyncQueue()
  const events: string[] = []
  let releaseFirst = (): void => undefined
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve
  })

  const first = enqueue(async () => {
    events.push('first:start')
    await firstGate
    events.push('first:end')
    return 'first'
  })
  const second = enqueue(async () => {
    events.push('second:start')
    return 'second'
  })

  await Promise.resolve()
  assert.deepEqual(events, ['first:start'])
  releaseFirst()
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second'])
  assert.deepEqual(events, ['first:start', 'first:end', 'second:start'])
})

test('continues the queue after a rejected operation', async () => {
  const enqueue = createAsyncQueue()
  const rejected = enqueue(async () => {
    throw new Error('expected failure')
  })
  const recovered = enqueue(async () => 'recovered')

  await assert.rejects(rejected, /expected failure/)
  assert.equal(await recovered, 'recovered')
})
