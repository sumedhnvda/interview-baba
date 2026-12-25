import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
page.on('pageerror', console.log)
page.on('console', (m) => m.type() === 'error' && console.log(m.text()))
await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:4317/')
await page.waitForSelector('.intake')
await page.evaluate(() => document.fonts.ready)
for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [1280, 720],
]) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(200)
  await page.screenshot({ path: '/tmp/bubba-' + width + '.png', fullPage: true })
}
await browser.close()
