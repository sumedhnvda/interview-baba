import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { practice, sample, isPublicHttpsUrl, type Plan } from '../src/plan.ts'
import { core, initial, quiz, tasks } from '../src/interview.ts'
import { bytesToBase64, base64ToInt16, downsampleTo16k, int16ToFloat32 } from '../src/audio.ts'
import { publicLink } from '../server/prep.ts'
import { sanitizeModel, classifyGeminiError, resolveKey } from '../server/ai.ts'
import { judge } from '../server/runner.ts'

// Deterministic Mulberry32 PRNG for reproducible property-based tests
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rand: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)]
}

function randStr(rand: () => number, alphabet: string, minLen: number, maxLen: number): string {
  const len = minLen + Math.floor(rand() * (maxLen - minLen + 1))
  let out = ''
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(rand() * alphabet.length)]
  return out
}

test('property: external practice never overrides personalized exercises with hardcoded ones', () => {
  const rand = rng(101)
  const roles = ['GPU engineer', 'Backend engineer', 'Frontend engineer', 'Data scientist', 'Designer']
  const domains = ['example.org', 'colab.research.google.com', 'docs.python.org', 'codepen.io']
  for (let trial = 0; trial < 300; trial++) {
    const title0 = 'Task-' + randStr(rand, 'abcdef012345', 4, 12)
    const title1 = 'Task-' + randStr(rand, 'ghijkl678901', 4, 12)
    const hasValidSite = rand() > 0.4
    const domain = pick(rand, domains)
    const plan: Plan = {
      ...sample,
      role: pick(rand, roles),
      format: 'external',
      exercises: [
        {
          title: title0,
          brief: 'Brief ' + trial,
          check: 'Check ' + trial,
          hint: 'Hint ' + trial,
          environment: 'Custom IDE ' + trial,
          site: hasValidSite
            ? { label: 'Site ' + trial, url: `https://${domain}/path/${trial}` }
            : undefined,
        },
        {
          title: title1,
          brief: 'Brief2 ' + trial,
          check: 'Check2 ' + trial,
          hint: 'Hint2 ' + trial,
          environment: 'Any workspace',
          site: { label: 'Bad', url: 'https://127.0.0.1:8080/internal' },
        },
      ],
    }
    const p0 = practice(plan, 0)
    assert.equal(p0.exercise.title, title0)
    assert.equal(p0.exercise.environment, 'Custom IDE ' + trial)
    if (hasValidSite) assert.equal(p0.site?.url, `https://${domain}/path/${trial}`)
    else assert.equal(p0.site, undefined)

    const p1 = practice(plan, 1)
    assert.equal(p1.exercise.title, title1)
    assert.equal(p1.site, undefined)

    // Editor format always selects the runnable JS/TS tasks and never leaks an external site
    const ed = practice({ ...plan, format: 'editor' }, trial % 2)
    assert.equal(ed.exercise.title, tasks[trial % 2].title)
    assert.equal(ed.site, undefined)
  }
})

test('property: publicLink and client isPublicHttpsUrl reject all adversarial URLs and agree', () => {
  const rand = rng(202)
  const badUrls = [
    'http://example.com',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,<script>1</script>',
    'https://localhost/foo',
    'https://sub.localhost/foo',
    'https://127.0.0.1/foo',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.1/admin',
    'https://[::1]/',
    'https://user:pass@example.com/',
    'https://example.com:8443/path',
    'https://mybox.local/api',
    'https://metadata.google.internal/',
    'https://foo.test/',
    'https://bar.invalid/',
    'https://..example.com/',
    'https://-bad.example.com/',
    'https://bad-.example.com/',
    'https://2130706433/',
    'not a url',
  ]
  for (const url of badUrls) {
    assert.equal(publicLink(url), false, `server publicLink should reject ${url}`)
    assert.equal(isPublicHttpsUrl(url), false, `client isPublicHttpsUrl should reject ${url}`)
  }

  const labels = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const tlds = ['com', 'org', 'dev', 'io', 'edu', 'ai']
  for (let trial = 0; trial < 300; trial++) {
    const host =
      randStr(rand, labels, 2, 10) +
      '.' +
      randStr(rand, labels, 2, 10) +
      '.' +
      pick(rand, tlds)
    const valid = `https://${host}/p/${trial}`
    assert.equal(publicLink(valid), true)
    assert.equal(isPublicHttpsUrl(valid), true)

    // Mutate with credentials, port, or http -> must be rejected by both
    const badVariant = pick(rand, [
      `http://${host}/`,
      `https://u:p@${host}/`,
      `https://${host}:${1000 + trial}/`,
      `https://${host}.local/`,
      `https://${host}.internal/`,
    ])
    assert.equal(publicLink(badVariant), false)
    assert.equal(isPublicHttpsUrl(badVariant), false)
  }
})

test('property: sanitizeModel blocks traversal, injection, and malformed identifiers', () => {
  const rand = rng(303)
  const fallback = 'gemini-3.8-flash'
  const adversarial = [
    'gemini-..',
    'gemini-3..8',
    'gemini-3.8/../../secrets',
    'gemini-3.8?key=1',
    'gemini-3.8#frag',
    'gemini-3.8 flash',
    'gemini-3.8\nX-Inject: 1',
    'gpt-4o',
    'claude-3',
    'gemini-',
    'gemini-3.',
    'gemini-3-',
    'a'.repeat(120),
    '',
    null,
    undefined,
    123,
  ]
  for (const bad of adversarial) {
    assert.equal(sanitizeModel(bad, fallback), fallback, `should reject ${String(bad)}`)
  }
  const good = [
    'gemini-4-live',
    'models/gemini-4-live',
    'gemini-3.8-live',
    'gemini-3.8-flash',
    'gemini-3.1-flash-live-preview',
    'gemini-2.5-flash-native-audio-latest',
  ]
  for (const ok of good) {
    const out = sanitizeModel(ok, fallback)
    assert.equal(out, ok.replace(/^models\//, ''))
    assert.ok(!out.includes('..') && !out.includes('/'))
  }
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789./?-#\n '
  for (let trial = 0; trial < 300; trial++) {
    const raw = 'gemini-' + randStr(rand, chars, 1, 30)
    const out = sanitizeModel(raw, fallback)
    assert.match(out, /^gemini-[a-z0-9]+(?:[._-][a-z0-9]+)*$/i)
    assert.ok(!out.includes('..'))
  }
})

test('property: core() is total, strictly bounded [0,2], and invariant under help/warmups/notes', () => {
  const rand = rng(404)
  for (let trial = 0; trial < 400; trial++) {
    const s = initial()
    // Generate arbitrary including ragged/oversized arrays
    const lenP = Math.floor(rand() * 5)
    s.passed = Array.from({ length: lenP }, () => pick(rand, [true, false, null]))
    const lenA = Math.floor(rand() * 5)
    s.answers = Array.from({ length: lenA }, () => pick(rand, [0, 1, 2, 3, null]))
    const lenR = Math.floor(rand() * 5)
    s.replies = Array.from({ length: lenR }, () => pick(rand, ['', '   ', 'explained approach']))

    const customQuiz = quiz.map((q) => ({ ...q, answer: Math.floor(rand() * q.options.length) }))
    const baseline = core(s, customQuiz)

    assert.ok(baseline.coding >= 0 && baseline.coding <= 2)
    assert.ok(baseline.knowledge >= 0 && baseline.knowledge <= 2)
    assert.ok(baseline.communication >= 0 && baseline.communication <= 2)

    // Mutate every non-core field — core totals MUST remain 100% invariant
    s.warm = [0, 1, 0, 1]
    s.help = [Math.floor(rand() * 10), Math.floor(rand() * 10)]
    s.notes = ['secret note ' + trial, 'another note']
    s.follow = 'follow-up ' + trial
    s.followReply = 'reply ' + trial
    s.external = ['external work ' + trial, 'done']
    s.voice = !s.voice
    s.consent = !s.consent
    s.draft = 'in progress'

    assert.deepEqual(core(s, customQuiz), baseline)
  }
})

test('property: PCM16 audio downsampling clamps safely and base64 roundtrips bit-for-bit', () => {
  const rand = rng(505)
  assert.equal(downsampleTo16k(new Float32Array(0), 48000).length, 0)
  assert.equal(downsampleTo16k(new Float32Array([0.5]), 0).length, 0)
  assert.equal(downsampleTo16k(new Float32Array([0.5]), -48000).length, 0)
  assert.equal(base64ToInt16('').length, 0)

  const rates = [8000, 16000, 22050, 24000, 44100, 48000, 96000]
  for (let trial = 0; trial < 250; trial++) {
    const rate = pick(rand, rates)
    const len = 1 + Math.floor(rand() * 512)
    const input = new Float32Array(len)
    for (let i = 0; i < len; i++) {
      const mode = rand()
      if (mode < 0.03) input[i] = Number.NaN
      else if (mode < 0.06) input[i] = mode < 0.045 ? Infinity : -Infinity
      else input[i] = (rand() - 0.5) * 4 // intentional clipping spikes [-2, +2]
    }
    const pcm = downsampleTo16k(input, rate)
    const expectedLen = rate === 16000 ? len : Math.max(1, Math.round(len / (rate / 16000)))
    assert.equal(pcm.length, expectedLen)
    for (let i = 0; i < pcm.length; i++) {
      assert.ok(Number.isInteger(pcm[i]))
      assert.ok(pcm[i] >= -32768 && pcm[i] <= 32767)
    }

    // Bit-exact base64 roundtrip
    const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
    const roundtrip = base64ToInt16(bytesToBase64(bytes))
    assert.deepEqual(roundtrip, pcm)

    // Float conversion strictly in [-1, 1]
    const floats = int16ToFloat32(roundtrip)
    assert.equal(floats.length, pcm.length)
    for (let i = 0; i < floats.length; i++) {
      assert.ok(floats[i] >= -1 && floats[i] <= 1)
    }
  }
})

test('property: warm QuickJS worker isolates submissions and avoids console redeclaration bug', async () => {
  // Bug fix: candidate declaring `const console = ...` must not collide with runner preamble
  const r1 = await judge(
    0,
    'const console = 42; function twoSum(nums, t){const m=new Map();for(let i=0;i<nums.length;i++){if(m.has(t-nums[i]))return [m.get(t-nums[i]),i];m.set(nums[i],i)}}',
    'JavaScript',
    true,
  )
  assert.equal(r1.passed, 7)
  assert.equal(r1.error, undefined)

  // Isolation across submissions on the warm worker pool: prototype & global pollution must NOT leak
  const polluter = await judge(
    0,
    'globalThis.secretLeak = 999; Object.prototype.hacked = 1; function twoSum(){ return [0,1] }',
    'JavaScript',
    false,
  )
  assert.ok(polluter.rows.length <= 3)

  const checker = await judge(
    0,
    'function twoSum(){ return [typeof globalThis.secretLeak, typeof ({}).hacked] }',
    'JavaScript',
    false,
  )
  assert.deepEqual(JSON.parse(checker.rows[0].actual), ['undefined', 'undefined'])
})

test('property: classifyGeminiError maps auth, rate-limit, and unknown errors safely', () => {
  for (const err of [
    { status: 401, message: 'unauthorized' },
    { status: 403, message: 'API_KEY_INVALID' },
    new Error('API key not valid. Please pass a valid API key.'),
  ]) {
    const out = classifyGeminiError(err)
    assert.equal(out.status, 401)
    assert.equal(out.code, 'INVALID_KEY')
  }
  for (const err of [
    { status: 429, message: 'Too Many Requests' },
    new Error('RESOURCE_EXHAUSTED: free tier quota exceeded'),
  ]) {
    const out = classifyGeminiError(err)
    assert.equal(out.status, 429)
    assert.equal(out.code, 'RATE_LIMIT')
    assert.ok((out.retryAfter ?? 0) > 0)
  }
  const unknown = classifyGeminiError(new Error('ECONNRESET secret-internal-stack'))
  assert.equal(unknown.status, 502)
  assert.equal(unknown.code, 'UNAVAILABLE')
  assert.ok(!unknown.error.includes('secret-internal-stack'))
})

test('property: UI invariants — Interview Baba brand, normal resume spelling, no native <select>', () => {
  const srcDir = path.resolve(import.meta.dirname, '../src')
  const html = fs.readFileSync(path.resolve(import.meta.dirname, '../index.html'), 'utf8')
  assert.ok(html.includes('Interview Baba'))
  assert.ok(!/Interview Bubba/i.test(html))

  for (const file of fs.readdirSync(srcDir)) {
    if (!/\.(ts|tsx)$/.test(file)) continue
    const content = fs.readFileSync(path.join(srcDir, file), 'utf8')
    assert.ok(!/Interview Bubba/i.test(content), `${file} still contains "Interview Bubba"`)
    assert.ok(!/résumé/i.test(content), `${file} still contains accented "résumé"`)
    assert.ok(!/<select[\s>]/.test(content), `${file} still contains a native <select> element`)
  }
})

test('property: resolveKey accepts printable API keys with dots/symbols and rejects control/space injection', () => {
  const mkReq = (val?: string) => ({ header: () => val }) as any
  for (const good of [
    'AIzaSyD-1234567890_abcdefgHIJKLMN',
    'AQ.Ab8RN6L_testKey-1234567890.xyz+1234567890',
    'key:with+valid/symbols=1234567890',
  ]) {
    assert.equal(resolveKey(mkReq(good), 'fallback'), good)
  }
  for (const bad of ['short', 'has space in key 1234567890', 'has\nnewline1234567890', 'a'.repeat(250)]) {
    assert.equal(resolveKey(mkReq(bad), 'fallback'), 'fallback')
  }
})
