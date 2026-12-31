import assert from 'node:assert/strict'
import test from 'node:test'

import { ImageRequestPool } from '../src/utils/imageRequestPool.ts'

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((accept) => { resolve = accept })
  return { promise, resolve }
}

test('shares concurrent requests while respecting the concurrency limit', async () => {
  const pool = new ImageRequestPool(2)
  const first = deferred<Blob>()
  const second = deferred<Blob>()
  const started: string[] = []
  const one = pool.acquire('tenant-a:image-1', async () => { started.push('one'); return first.promise })
  const duplicate = pool.acquire('tenant-a:image-1', async () => { throw new Error('duplicate fetch') })
  const two = pool.acquire('tenant-a:image-2', async () => { started.push('two'); return second.promise })
  const otherTenant = pool.acquire('tenant-b:image-1', async () => { started.push('other'); return new Blob(['other']) })
  await Promise.resolve()
  assert.deepEqual(started, ['one', 'two'])
  first.resolve(new Blob(['first']))
  assert.equal(await (await one.promise).text(), 'first')
  assert.equal(await (await duplicate.promise).text(), 'first')
  await otherTenant.promise
  assert.deepEqual(started, ['one', 'two', 'other'])
  second.resolve(new Blob(['second']))
  await two.promise
  one.release(); duplicate.release(); two.release(); otherTenant.release()
})

test('cancels a queued request only after its last consumer leaves', async () => {
  const pool = new ImageRequestPool(1)
  const pending = deferred<Blob>()
  const first = pool.acquire('first', () => pending.promise)
  let called = false
  const queued = pool.acquire('queued', async () => { called = true; return new Blob() })
  const duplicate = pool.acquire('queued', async () => { throw new Error('duplicate fetch') })
  const rejected = assert.rejects(queued.promise, { name: 'AbortError' })
  queued.release()
  assert.equal(called, false)
  duplicate.release()
  await rejected
  pending.resolve(new Blob())
  await first.promise
  first.release()
  await Promise.resolve()
  assert.equal(called, false)
})
