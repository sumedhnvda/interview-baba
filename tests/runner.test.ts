import test from 'node:test'
import assert from 'node:assert/strict'
import { judge } from '../server/runner.ts'
import { initial, core, starter, tasks, localFollow } from '../src/interview.ts'
const two =
  'function twoSum(nums,target){for(let i=0;i<nums.length;i++)for(let j=i+1;j<nums.length;j++)if(nums[i]+nums[j]===target)return [j,i]}'
const longest =
  'function longestUnique(s: string): number {let best=0, str="";for (const c of s){str=str.slice(str.indexOf(c)+1)+c;best=Math.max(best,str.length)}return best}'
test('two sum accepts reversed indices and handles duplicates', async () => {
  const result = await judge(0, two, 'JavaScript', true)
  assert.equal(result.passed, 7)
  assert.equal(result.rows.length, 3)
  assert.equal((await judge(0, two, 'JavaScript', false)).total, 3)
})
test('TypeScript handles empty string and repeated characters', async () => {
  assert.equal((await judge(1, longest, 'TypeScript', true)).passed, 7)
})
test('syntax error, invalid result, and interrupted infinite loop', async () => {
  assert.ok((await judge(0, 'function twoSum(', 'JavaScript', false)).error)
  assert.equal((await judge(0, 'function twoSum(){return [0,0]}', 'JavaScript', true)).passed, 0)
  assert.match(
    (await judge(0, 'function twoSum(){while(true){}}', 'JavaScript', true)).error!,
    /time limit/i,
  )
})
test('no Node or browser APIs in submitted programs', async () => {
  const r = await judge(
    0,
    'function twoSum(){return [typeof process,typeof require,typeof fetch,typeof document]}',
    'JavaScript',
    false,
  )
  assert.deepEqual(JSON.parse(r.rows[0].actual), Array(4).fill('undefined'))
})
test('blank starters execute without credit', async () => {
  for (const n of tasks.keys())
    for (const lang of ['JavaScript', 'TypeScript'] as const) {
      const r = await judge(n, starter(n, lang), lang, true)
      assert.equal(r.passed, 0)
      assert.equal(r.error, undefined)
    }
})
test('practice, help and optional discussion cannot change core totals', () => {
  const s = initial()
  s.passed = [true, false]
  s.answers = [1, 0]
  s.replies = ['clear', '']
  const before = core(s)
  assert.deepEqual(before, { coding: 1, knowledge: 1, communication: 1 })
  s.warm = [1, 1, 1, 1]
  s.help = [5, 9]
  s.followReply = 'anything'
  assert.deepEqual(core(s), before)
  assert.notEqual(localFollow('nested loops'), localFollow('map'))
})
