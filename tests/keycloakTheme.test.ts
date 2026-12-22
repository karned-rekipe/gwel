import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

const luminance = (hex: string): number => {
  const channels = hex.match(/.{2}/g)!.map((value) => Number.parseInt(value, 16) / 255)
  const linear = channels.map((value) => (
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  ))
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}

const contrast = (foreground: string, background: string): number => {
  const light = Math.max(luminance(foreground), luminance(background))
  const dark = Math.min(luminance(foreground), luminance(background))
  return (light + 0.05) / (dark + 0.05)
}

test('inherits Keycloak v2 without copying security-sensitive templates', async () => {
  const properties = await source('../keycloak-theme/theme/rekipe/login/theme.properties')
  const themeFiles = await readdir(
    new URL('../keycloak-theme/theme/rekipe/login/', import.meta.url),
    { recursive: true },
  )

  assert.match(properties, /^parent=keycloak\.v2$/m)
  assert.match(properties, /^styles=css\/styles\.css css\/tokens\.css css\/rekipe\.css$/m)
  assert.equal(themeFiles.some((path) => path.endsWith('.ftl')), false)
})

test('builds the theme on the exact Keycloak version deployed on Kael', async () => {
  const dockerfile = await source('../keycloak-theme/Dockerfile')

  assert.match(
    dockerfile,
    /^FROM quay\.io\/keycloak\/keycloak@sha256:b80a48090594367bd8cf6fe2019466ac4ea49de4d0830fb2a43256eda37b18f5$/m,
  )
  assert.match(dockerfile, /public\/brand\/tokens\.css/)
  assert.match(dockerfile, /public\/brand\/karned-icon\.svg/)
  assert.match(dockerfile, /public\/brand\/manrope-12\.woff2/)
  assert.match(dockerfile, /public\/brand\/fraunces-9\.woff2/)
})

test('keeps every theme asset local and applies the canonical Rekipe tokens', async () => {
  const [css, tokens] = await Promise.all([
    source('../keycloak-theme/theme/rekipe/login/resources/css/rekipe.css'),
    source('../public/brand/tokens.css'),
  ])

  assert.doesNotMatch(css, /https?:\/\//)
  assert.match(css, /var\(--rekipe-color-cobalt\)/)
  assert.match(css, /var\(--rekipe-color-lemon\)/)
  assert.match(tokens, /--rekipe-color-cobalt: #254be6;/)
  assert.match(tokens, /--rekipe-color-lemon: #f9de44;/)
  assert.match(tokens, /--rekipe-font-body: Manrope/)
})

test('retains WCAG AA contrast for the primary authentication combinations', () => {
  assert.ok(contrast('ffffff', '254be6') >= 4.5)
  assert.ok(contrast('171b32', 'fcfbf7') >= 4.5)
  assert.ok(contrast('171b32', 'f9de44') >= 4.5)
  assert.ok(contrast('92312c', 'ffffff') >= 4.5)
})

test('provides Rekipe wording for the main French and English authentication states', async () => {
  const [french, english] = await Promise.all([
    source('../keycloak-theme/theme/rekipe/login/messages/messages_fr.properties'),
    source('../keycloak-theme/theme/rekipe/login/messages/messages_en.properties'),
  ])

  for (const messages of [french, english]) {
    const message = (key: string) => messages.match(new RegExp(`^${key}=(.+)$`, 'm'))?.[1]
    assert.equal(message('accountDisabledMessage'), message('invalidUserMessage'))
    assert.equal(message('accountTemporarilyDisabledMessage'), message('invalidUserMessage'))
    for (const key of [
      'loginAccountTitle',
      'invalidUserMessage',
      'accountTemporarilyDisabledMessage',
      'expiredCodeMessage',
      'emailForgotTitle',
      'emailVerifyTitle',
      'updatePasswordTitle',
      'logoutConfirmTitle',
    ]) {
      assert.match(messages, new RegExp(`^${key}=.+$`, 'm'))
    }
  }
})
