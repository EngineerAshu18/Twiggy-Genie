import { chromium, webkit, firefox } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'

fs.mkdirSync('screens', { recursive: true })

const base = 'http://127.0.0.1:8011'

for (const engine of [chromium, webkit, firefox]) {
  const browser = await engine.launch()

  try {
    for (const width of [320, 375, 430, 768, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        hasTouch: width < 800
      })

      const errors = []

      page.on('pageerror', e => errors.push(e.message))

      const check = async name => {
        await page.screenshot({
          path: `screens/${engine.name()}-${width}-${name}.png`
        })

        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1
          ),
          `${name} overflow ${width}`
        )

        assert.deepEqual(errors, [])
      }

      await page.goto(base + '/web/india.html', {
        waitUntil: 'domcontentloaded'
      })

      await page.locator('#grid article').first().waitFor()

      await check('home')

      await page.click('#theme')
      await page.selectOption('#lang', 'hi')

      await page.locator('#budgetPanel > summary').click()
      await page.locator('#budgetPanel[open]').waitFor()
      await page.locator('#choices article').first().waitFor()

      await check('compare')

      await page.fill('#q', 'litti')
      await page.press('#q', 'Enter')

      await page.locator('#grid .photo').first().click()
      await page.locator('dialog[open]').waitFor()

      await check('details')

      await page.keyboard.press('Escape')
      await page.locator('dialog[open]').waitFor({
        state: 'hidden'
      })

      await page.click('#reset')
      await page.click('#shops')

      assert.match(
        await page.locator('#grid a').first().getAttribute('href'),
        /^https:\/\/www.google.com\/maps/
      )

      await check('restaurants')

      await page.goto(base)
      await page.locator('#term').waitFor()
      await page.locator('#grid article').first().waitFor()

      await check('store')

      await page.click('#appearance')
      await page.click('.user-icon')
      await page.locator('#auth').waitFor()

      await check('login')

      await page.keyboard.press('Escape')
      await page.locator('dialog[open]').waitFor({
        state: 'hidden'
      })

      await page.click('#compareNow')

      const discovery = page.frameLocator('.atlasView')

      await discovery.locator('#budgetPanel[open]').waitFor()
      await discovery.locator('#choices article').first().waitFor()

      await check('shortcut')

      await page.close()

      console.log(`PASS: ${engine.name()} - ${width}px`)
    }
  } finally {
    await browser.close()
  }
}