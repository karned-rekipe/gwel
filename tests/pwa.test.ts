import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

interface ManifestIcon {
  sizes?: string
  purpose?: string
  src?: string
}

interface RekipeManifest {
  display?: string
  icons?: ManifestIcon[]
  name?: string
  scope?: string
  start_url?: string
}

test('ships the published mark in each installable icon size', async () => {
  const manifest = JSON.parse(
    await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'),
  ) as RekipeManifest
  for (const icon of manifest.icons ?? []) {
    assert.ok(icon.src?.startsWith('/icons/karned-'))
    const bytes = await readFile(new URL(`../public${icon.src}`, import.meta.url))
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    const expectedSize = Number(icon.sizes?.split('x')[0])
    assert.equal(bytes.readUInt32BE(16), expectedSize)
    assert.equal(bytes.readUInt32BE(20), expectedSize)
  }
  const svg = await readFile(new URL('../public/brand/karned-icon.svg', import.meta.url), 'utf8')
  assert.match(svg, /Icône Karned/)
  assert.match(svg, /#F9DE44/)
})

test('ships the charter fonts locally without third-party requests', async () => {
  const css = await readFile(new URL('../public/brand/fonts.css', import.meta.url), 'utf8')
  for (const family of ['Manrope', 'Fraunces', 'DM Mono']) assert.ok(css.includes(family))
  assert.doesNotMatch(css, /https?:\/\//)
  const paths = [...css.matchAll(/url\(\.\/([^)]+\.woff2)\)/g)]
  assert.ok(paths.length > 0)
  for (const [, path] of paths) {
    const bytes = await readFile(new URL(`../public/brand/${path}`, import.meta.url))
    assert.equal(bytes.subarray(0, 4).toString(), 'wOF2')
  }
})

test('provides the metadata and icons required for an installable PWA', async () => {
  const manifest = JSON.parse(
    await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'),
  ) as RekipeManifest

  assert.equal(manifest.name, 'Rekipe')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.scope, '/')
  assert.ok(manifest.start_url?.startsWith('/'))
  assert.ok(manifest.icons?.some((icon) => icon.sizes === '192x192'))
  assert.ok(manifest.icons?.some((icon) => icon.sizes === '512x512' && icon.purpose === 'any'))
  assert.ok(manifest.icons?.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'))
})

test('declares PWA metadata in the document and never caches API responses', async () => {
  const [index, serviceWorker] = await Promise.all([
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../public/sw.js', import.meta.url), 'utf8'),
  ])

  assert.match(index, /rel="manifest" href="\/manifest\.webmanifest"/)
  assert.match(index, /rel="apple-touch-icon"/)
  assert.match(serviceWorker, /url\.pathname\.startsWith\('\/api\/'\)/)
  assert.match(serviceWorker, /url\.pathname === '\/runtime-config\.js'/)
})

test('serves the manifest as JSON and always revalidates PWA control files', async () => {
  const nginx = await readFile(new URL('../nginx.conf', import.meta.url), 'utf8')

  assert.match(
    nginx,
    /location = \/manifest\.webmanifest \{[\s\S]*default_type application\/manifest\+json;/,
  )
  assert.match(
    nginx,
    /location = \/manifest\.webmanifest \{[\s\S]*add_header Cache-Control "no-cache";/,
  )
  assert.match(
    nginx,
    /location = \/sw\.js \{[\s\S]*add_header Cache-Control "no-cache";/,
  )
})
