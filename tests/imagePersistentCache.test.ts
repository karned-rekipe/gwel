import assert from 'node:assert/strict'
import test from 'node:test'
import { imageCacheKey, imageCacheLifetime, imagePersistentCache } from '../src/services/imagePersistentCache.ts'

test('separates cached images by account and household and requires both', () => {
  const key = imageCacheKey('user-a', 'home-a', '/image')
  assert.notEqual(key, imageCacheKey('user-a', 'home-b', '/image'))
  assert.notEqual(key, imageCacheKey('user-b', 'home-a', '/image'))
  assert.equal(imageCacheKey(null, 'home-a', '/image'), null)
  assert.equal(imageCacheKey('user-a', null, '/image'), null)
})

test('honors server cache directives and bounds the lifetime', () => {
  assert.equal(imageCacheLifetime('private, max-age=31536000, immutable'), 3_600_000)
  assert.equal(imageCacheLifetime('private, max-age=60'), 60_000)
  assert.equal(imageCacheLifetime('private, max-age=60, no-store'), 0)
  assert.equal(imageCacheLifetime('no-cache'), 0)
  assert.equal(imageCacheLifetime(null), 0)
})

test('works without durable storage when IndexedDB is unavailable', async () => {
  assert.equal(await imagePersistentCache.read('image'), null)
  await imagePersistentCache.write('image', new Blob(['image']), 1000)
  await imagePersistentCache.clear()
})
