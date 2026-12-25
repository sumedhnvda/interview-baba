import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.TEST_URL ?? 'http://127.0.0.1:4317/'
const name = 'Interview Baba - controlled workspace'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--auto-select-tab-capture-source-by-title=' + name, '--enable-usermedia-screen-capturing'],
})
const context = await browser.newContext()
const ide = await context.newPage()
await ide.setContent(
  '<title>' + name + '</title><h1>Sample local IDE</h1><pre>function add(x,y){return x+y}</pre>',
)
const page = await context.newPage()
page.setDefaultTimeout(7000)
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const sent = []
page.on('request', (r) => {
  if (r.url().includes('/api/observe')) sent.push(r.url())
})
try {
  await page.goto(base)
  await click('Try a sample')
  await page.locator('#format').click()
  await page.getByRole('option', { name: 'My own tools or website' }).click()
  await click('Start mock interview')
  await click('Join interview call')
  await click('Open sidebar')
  await page.getByText('Local IDE, terminal, or any coding site', { exact: false }).waitFor()
  await page.locator('.share-cta button').click()
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0)
  const surface = await page.evaluate(() => {
    window.track = document.querySelector('video').srcObject.getVideoTracks()[0]
    return window.track.getSettings().displaySurface
  })
  assert.equal(surface, 'browser')
  if (await page.evaluate(() => !!window.documentPictureInPicture)) {
    await click('Keep Maya on top')
    await page.waitForFunction(() =>
      window.documentPictureInPicture.window?.document.querySelector('.pip'),
    )
    console.log('Floating interviewer opened')
  }
  await ide.close()
  await page.locator('.share-cta button', { hasText: 'Share screen' }).waitFor()
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended')
  assert.equal(sent.length, 0)
  console.log('Native browser tab share, local preview and tab close passed')
} finally {
  await browser.close()
}
