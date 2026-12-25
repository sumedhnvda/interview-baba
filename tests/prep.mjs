import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const live = process.env.LIVE_GEMINI === '1'
const base = process.env.TEST_URL ?? 'http://127.0.0.1:4317/'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 150)))
page.setDefaultTimeout(7000)
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const typeFile = (file) => page.locator('input[type=file]').setInputFiles(file)
const resume = page.getByLabel('Resume text')
const title = page.locator('h1')
const readings = []
await page.addInitScript(() => {
  // Synthetic IDE surface. Never reads the machine's screen.
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 520
  const ctx = canvas.getContext('2d')
  function paint() {
    ctx.fillStyle = '#141822'
    ctx.fillRect(0, 0, 1000, 520)
    ctx.fillStyle = 'white'
    ctx.font = '24px monospace'
    const lines = [
      'vector-add.cu  |  Student IDE',
      '__global__ void add(float *a, float *b, float *out, int n) {',
      '  int i = blockIdx.x * blockDim.x + threadIdx.x;',
      '  out[i] = a[i] + b[i];',
      '}',
      '',
      'Test 1: size 256, result OK',
      'Test 2: size 257, illegal memory access',
    ]
    lines.forEach((l, i) => ctx.fillText(l, 24, 45 + i * 51))
  }
  Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
    value: async (options) => {
      if (options.audio !== false) throw Error('Audio should be disabled')
      if (window.deny) throw new DOMException('Cancelled', 'NotAllowedError')
      const stream = canvas.captureStream(5)
      window.testTrack = stream.getVideoTracks()[0]
      paint()
      window.paint = setInterval(paint, 200)
      return stream
    },
  })
})
try {
  if (!live) await page.route('**/api/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.goto(base)
  const pdf = process.env.TEST_PDF
  if (pdf) {
    await typeFile(pdf)
    await resume.waitFor()
    assert.ok((await resume.inputValue()).length > 100)
    await click('Remove resume')
    console.log('PDF extracted locally')
  }
  await typeFile('node_modules/mammoth/test/test-data/single-paragraph.docx')
  await resume.waitFor()
  assert.match(await resume.inputValue(), /./)
  await click('Remove resume')
  console.log('DOCX extracted locally')
  await typeFile({
    name: 'example.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Optimized CUDA histograms in shared memory for image processing.'),
  })
  assert.match(await resume.inputValue(), /histograms/)
  await page.locator('#level').click()
  await page.getByRole('option', { name: 'Mid-level' }).click()
  assert.equal(await page.locator('#level').innerText(), 'Mid-level')
  await page.getByLabel('Target role').fill('GPU kernel engineer')
  await page.locator('#links').fill('https://www.tensortonic.com/guides/cuda-practice-problems')
  if (!live) {
    await page.route('**/api/plan', async (route) => {
      const { sample } = await import('../src/plan.ts')
      return route.fulfill({
        json: {
          ...sample,
          generated: true,
          role: 'GPU kernel engineer',
          level: 'Mid-level',
          format: 'external',
          exercises: [
            {
              title: 'Vector addition',
              brief: 'Write a CUDA kernel that adds two arrays element by element.',
              check: 'Show a test where input size is not a multiple of block size.',
              hint: 'Identify the index handled by each thread.',
              environment: 'Local CUDA toolkit, Colab, or TensorTonic',
              site: {
                label: 'TensorTonic',
                url: 'https://www.tensortonic.com/problems/vector-addition',
              },
            },
            {
              title: 'Sum of array',
              brief: 'Reduce an input array to a single sum on the GPU.',
              check: 'Compare against a CPU reference for a non-power-of-two input.',
              hint: 'Trace a single block first.',
              environment: 'Local CUDA toolkit, Colab, or TensorTonic',
            },
          ],
        },
      })
    })
  }
  await click('Build my prep plan')
  await page.locator('.guidebody').waitFor({ timeout: 95000 })
  assert.match(await title.first().innerText(), /GPU kernel engineer/)
  assert.ok(
    !(await page.evaluate(() =>
      JSON.stringify(sessionStorage).includes(
        'Optimized CUDA histograms in shared memory for image processing.',
      ),
    )),
  )
  assert.match(await page.locator('#format').innerText(), /My own tools or website/)
  await click('Start mock interview')
  await click('Join interview call')
  await page.locator('.call-ai-pill', { hasText: /Live voice|Gemini on|Connecting live/ }).waitFor()
  await click('Open sidebar')
  if (!live) {
    assert.equal(
      await page.getByText('Open TensorTonic').getAttribute('href'),
      'https://www.tensortonic.com/problems/vector-addition',
    )
  }
  await page.evaluate(() => (window.deny = true))
  await page.locator('.share-cta button').click()
  await page.locator('.outside .notice').waitFor()
  await page.evaluate(() => (window.deny = false))
  await page.route('**/api/observe', async (route) => {
    const data = route.request().postDataJSON()
    assert.ok(data.image.startsWith('/9j/'))
    readings.push(data.image.length)
    if (live && readings.length === 1) return route.continue()
    return route.fulfill({ json: { text: 'Look at the final block.' } })
  })
  await page.locator('.share-cta button').click()
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0)
  await page.waitForTimeout(350)
  assert.equal(readings.length, 0)
  await click('Ask Maya to look')
  await page.getByText('1 reviewed').waitFor({ timeout: 26000 })
  if (process.env.TEST_TIMER) await page.clock.install()
  await click('Auto-watch 30s')
  await page.getByText('2 reviewed').waitFor()
  if (process.env.TEST_TIMER) {
    await page.clock.fastForward(30100)
    await page.getByText('3 reviewed').waitFor({ timeout: 39000 })
    assert.equal(readings.length, 3)
    console.log('Scheduled 30 second check received')
  }
  await click('Pause auto-watch')
  if (process.env.TEST_TIMER) {
    await page.clock.fastForward(31000)
    await page.waitForTimeout(300)
    assert.equal(readings.length, 3)
    console.log('No further check after pausing')
  }
  await page.locator('.screen-toolbar .stop-chip').click()
  assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended')
  await page.locator('.share-cta button').click()
  await page.locator('.outside textarea').fill('Observed an out-of-bounds write for the final block.')
  await click('Save and continue')
  assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended')
  if (!live) assert.equal(await page.locator('.sidebar-body h1').innerText(), 'Sum of array')
  await click('Skip task')
  await click('Skip question')
  await click('Skip question')
  await click('Skip')
  await click('Skip')
  await page.getByText('Work completed in your own tools.', { exact: false }).waitFor()
  assert.ok(!(await page.evaluate(() => JSON.stringify(sessionStorage).includes('/9j/'))))
  assert.deepEqual(errors, [])
  console.log(
    'Practice guide, consent, denial, snapshot, auto checks, stop, transition and review passed',
  )
} catch (e) {
  console.log(errors)
  if (!page.isClosed()) await page.screenshot({ path: '/tmp/baba-preperror.png', fullPage: true })
  throw e
} finally {
  await browser.close()
}
