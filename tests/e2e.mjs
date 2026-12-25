import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const base = process.env.TEST_URL ?? 'http://127.0.0.1:4317/'
const live = process.env.LIVE_GEMINI === '1'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(20000)
const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
const dialog = () => page.getByRole('dialog')
const choose = (n) => page.locator('dialog .options button').nth(n).click()
const text = async (s) => {
  await page.getByText(s, { exact: false }).last().waitFor()
}
const code = async (c) => {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(c)
}
const submit = async () => {
  await click('Submit')
  await dialog().waitFor()
}
const answer = async (s) => {
  await page.locator('.sidebar-body textarea').fill(s)
  await click('Send answer')
}
try {
  await page.goto(base)
  await click('Try a sample')
  await click('Start mock interview')
  await click('Join interview call')
  // Maya starts unmuted by default in the video call
  await page.getByRole('button', { name: 'Mute Maya' }).waitFor()
  await page.getByRole('button', { name: 'Mute Maya' }).click()
  await click('Open sidebar')
  await page.waitForSelector('.cm-content')
  if (live) {
    await page.getByRole('tab', { name: 'Chat' }).click()
    await page.getByLabel('Message Maya').fill('Can I return the indices in reverse order?')
    await click('Send message')
    await page.locator('.who svg').waitFor()
    console.log('Gemini chat:', await page.locator('.Maya p').last().textContent())
    await page.getByRole('tab', { name: 'Task' }).click()
  }
  await click('Notes')
  await page.getByLabel('Private notes').fill('local draft')
  await click('Problem')
  await page.getByRole('combobox', { name: 'Language' }).click()
  await page.getByRole('option', { name: 'TypeScript' }).click()
  assert.ok((await page.locator('.cm-content').innerText()).includes('number[]'))
  await page.getByRole('combobox', { name: 'Language' }).click()
  await page.getByRole('option', { name: 'JavaScript' }).click()
  await code('function twoSum(nums,target){ return [0,1] }')
  await click('Run')
  await text('2 of 3 tests passed')
  await submit()
  await dialog().getByText('Try a warm-up').click()
  await choose(1)
  await click('Check answer')
  await click('Back to Two Sum')
  assert.match(await page.locator('.cm-content').innerText(), /return \[0,1\]/)
  await page.reload()
  await click('Open sidebar')
  await text('Two Sum')
  await click('Notes')
  assert.equal(await page.getByLabel('Private notes').inputValue(), 'local draft')
  await click('Problem')
  await code(
    'function twoSum(nums,target){const ids=new Map(); for(let i=0;i<nums.length;i++){if(ids.has(target-nums[i])) return [ids.get(target-nums[i]),i]; ids.set(nums[i],i)}}',
  )
  await submit()
  await click('Next problem')
  await page.getByRole('combobox', { name: 'Language' }).click()
  await page.getByRole('option', { name: 'TypeScript' }).click()
  await code(
    'function longestUnique(s:string):number{let best=0, part=""; for (const c of s){part=part.slice(part.indexOf(c)+1)+c;best=Math.max(best,part.length)}return best}',
  )
  await submit()
  await click('Knowledge check')
  await page.locator('.sidebar-body .options button').first().click()
  await click('Check answer')
  await dialog().getByText('Try a warm-up').click()
  await choose(0)
  await click('Check answer')
  await click('Back to the question')
  await page.locator('.sidebar-body .options button').nth(1).click()
  await click('Check answer')
  await click('Continue')
  await page.locator('.sidebar-body .options button').nth(2).click()
  await click('Check answer')
  await click('Continue')
  await answer(
    'I use a map to avoid checking every pair. For [2,7,11,15] I remember 2 at index 0. At 7 I find 9 minus 7, which is 2, so I return [0,1].',
  )
  await text('A closer look')
  console.log('Clarification:', await page.locator('.sidebar-body p').first().textContent())
  await answer(
    'I store a number as key and its index as value, after checking for the complement. This prevents matching a number with itself.',
  )
  await page
    .locator('.sidebar-body textarea')
    .fill(
      'When the loop ends without a match I return an empty array. I would test [3,4] with target 12 and expect [].',
    )
  await click('Finish interview')
  await text('Interview review')
  const dl = page.waitForEvent('download')
  await click('Download review')
  const report = JSON.parse(await fs.readFile(await (await dl).path(), 'utf8'))
  assert.deepEqual(report.stats, { coding: 2, knowledge: 1, communication: 2 })
  assert.equal(report.coding[0].attempts.length, 2)
  assert.equal(report.coding[0].attempts[1].assisted, true)
  assert.equal(report.knowledge[0].firstAnswer, 'Stack')
  assert.ok(!JSON.stringify(report).includes('local draft'))
  if (live) {
    assert.ok(report.feedback)
    console.log('Coaching:', report.feedback)
  }
  await page.screenshot({ path: '/tmp/baba-review.png' })
  await click('Back to plan')
  await click('Return to guide')
  await click('Start mock interview')
  await click('Join interview call')
  await page.getByRole('button', { name: 'End interview' }).click()
  await click('End and review')
  await text('Interview review')
  await text('Two Sum · Incomplete')
  assert.deepEqual(errors, [])
  console.log('Interview passed', report.stats)
} catch (e) {
  await page.screenshot({ path: '/tmp/baba-error.png', fullPage: true })
  console.error(errors)
  throw e
} finally {
  await browser.close()
}
