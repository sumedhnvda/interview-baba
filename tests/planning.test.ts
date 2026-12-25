import test from 'node:test'
import assert from 'node:assert/strict'
import { practice, sample } from '../src/plan.ts'
import { publicLink } from '../server/prep.ts'
import { core, initial } from '../src/interview.ts'

test('external practice uses plan exercises and optional validated links without hardcoding', () => {
  const custom = {
    ...sample,
    format: 'external' as const,
    exercises: [
      {
        title: 'Tiled matrix multiply',
        brief: 'Implement a tiled CUDA matmul kernel in your preferred environment.',
        check: 'Verify against a CPU reference for non-multiple dimensions.',
        hint: 'Start with a single tile.',
        environment: 'Local CUDA toolkit, Colab, or TensorTonic',
        site: { label: 'TensorTonic', url: 'https://www.tensortonic.com' },
      },
      {
        title: 'Custom SQL window query',
        brief: 'Compute rolling 7-day active users in SQLite or Postgres.',
        check: 'Check sparse days with zero events.',
        hint: 'Order by event date first.',
        environment: 'Local Postgres, SQLite, or DB Fiddle',
        site: { label: 'Bad Link', url: 'javascript:alert(1)' },
      },
    ],
  }
  const first = practice(custom, 0)
  assert.equal(first.exercise.title, 'Tiled matrix multiply')
  assert.equal(first.site?.url, 'https://www.tensortonic.com/')
  assert.equal(first.site?.label, 'TensorTonic')

  const second = practice(custom, 1)
  assert.equal(second.exercise.title, 'Custom SQL window query')
  assert.equal(second.site, undefined)

  assert.equal(practice({ ...custom, format: 'editor' }, 0).exercise.title, 'Two Sum')
  assert.equal(practice({ ...custom, format: 'editor' }, 0).site, undefined)
})
test('planner filters local addresses and non-web protocols', () => {
  assert.equal(publicLink('https://www.tensortonic.com/guides/cuda-practice-problems'), true)
  for (const x of [
    'file:///home/user',
    'http://example.com',
    'https://localhost',
    'https://user:pass@example.org',
    'https://127.0.0.1',
    'https://[::1]',
    'bad',
  ])
    assert.equal(publicLink(x), false)
})
test('a generated interview uses its own key', () => {
  const s = initial()
  s.answers = [0, 0]
  assert.equal(core(s).knowledge, 0)
  assert.equal(
    core(
      s,
      sample.quiz.map((q) => ({ ...q, answer: 0 })),
    ).knowledge,
    2,
  )
})
