import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright-core'

const login = new URL('http://127.0.0.1:8180/realms/rekipe-theme-preview/protocol/openid-connect/auth')
login.search = new URLSearchParams({
  client_id: 'rekipe-theme-preview',
  redirect_uri: 'http://127.0.0.1:4173/callback',
  response_type: 'code',
  scope: 'openid',
  ui_locales: 'en',
}).toString()

test('Keycloak login stays usable at full width, in a split window and on a phone', async (t) => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const failedAssets: string[] = []
  page.on('response', (response) => {
    if (response.status() >= 400) failedAssets.push(new URL(response.url()).pathname)
  })
  await page.goto(login.href)
  await page.waitForSelector('#kc-form-login')
  await page.evaluate(() => document.fonts.ready)

  const viewports = [
    [1512, 854], [1024, 768], [960, 640], [908, 854], [768, 672], [390, 844], [320, 568],
  ] as const
  for (const [width, height] of viewports) {
    await t.test(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height })
      const frame = await page.locator('.pf-v5-c-login__container').boundingBox()
      assert.ok(frame)
      assert.equal(frame.x, 0)
      assert.equal(frame.width, width)
      assert.equal(frame.height, height)
      const brand = await page.locator('#kc-header').boundingBox()
      const title = await page.locator('#kc-page-title').boundingBox()
      assert.ok(brand && title)
      if (width < 960) {
        assert.equal(brand.width, width)
        assert.ok(brand.y + brand.height <= title.y)
      } else {
        assert.equal(brand.height, height)
        assert.ok(brand.x + brand.width <= title.x)
      }
      for (const selector of ['#kc-header-wrapper', '#kc-form-login', '#kc-page-title', '#kc-login']) {
        const fits = await page.locator(selector).evaluate((element) => {
          const box = element.getBoundingClientRect()
          return element.scrollWidth <= element.clientWidth && box.left >= 0 && box.right <= innerWidth
        })
        assert.ok(fits, `${selector} is clipped`)
      }
      for (const selector of ['#username', '#password']) {
        const input = page.locator(selector)
        const box = await input.boundingBox()
        const field = await input.evaluate((element) =>
          element.closest('.pf-v5-c-form-control')?.getBoundingClientRect().height,
        )
        assert.ok(box && field && box.height >= 44 && field - box.height <= 2)
        await input.click({ position: { x: 16, y: box.height - 2 }, timeout: 2000 })
        assert.ok(await input.evaluate((element) => document.activeElement === element))
      }
      await page.locator('#kc-login').click({ trial: true, timeout: 2000 })
    })
  }

  assert.equal(await page.locator('#kc-page-title').innerText(), 'Sign in')
  assert.equal(await page.locator('label[for=username]').innerText(), 'Email')
  await page.locator('#password-show-password').click()
  assert.equal(await page.locator('#password').getAttribute('type'), 'text')
  await page.getByRole('link', { name: 'Français' }).click()
  await page.getByRole('heading', { name: 'Connexion', exact: true }).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'fr')
  await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
  await page.locator('#kc-reset-password-form').waitFor()
  await page.getByRole('link', { name: 'English' }).click()
  await page.getByRole('heading', { name: 'Reset your password' }).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')

  assert.deepEqual(failedAssets, [])

  const fallback = await browser.newPage({ javaScriptEnabled: false })
  await fallback.goto(login.href)
  assert.ok(await fallback.locator('#login-select-toggle').isVisible())
})
