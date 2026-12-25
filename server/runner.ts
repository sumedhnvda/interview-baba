import { Worker } from 'node:worker_threads'
import { tasks, type Language, type Result } from '../src/interview.ts'
import { evalSubmission } from './quickjs-eval.ts'

const additional = [
  [
    { args: [[-4, 4, 9, 2], 5], expected: [0, 2] },
    { args: [[0, 4, 3, 0], 0], expected: [0, 3] },
    { args: [[10, -2, 1, -6], -8], expected: [1, 3] },
    { args: [[1, 8, 5, 3], 8], expected: [2, 3] },
  ],
  [
    { args: [''], expected: 0 },
    { args: ['abba'], expected: 2 },
    { args: ['aA b a'], expected: 4 },
    { args: ['dvdf'], expected: 3 },
  ],
]

type Slot = { worker: Worker; busy: boolean }
const MAX_WORKERS = 3
const pool: Slot[] = []
let pending = 0
let nextJobId = 1

function spawnSlot(): Slot {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: 64, stackSizeMb: 4 },
  })
  worker.unref()
  const slot: Slot = { worker, busy: false }
  pool.push(slot)
  worker.once('exit', () => {
    const idx = pool.indexOf(slot)
    if (idx >= 0) pool.splice(idx, 1)
  })
  return slot
}

function acquireSlot(): Slot {
  const idle = pool.find((s) => !s.busy)
  if (idle) return idle
  if (pool.length < MAX_WORKERS) return spawnSlot()
  throw new Error('Runner busy. Try again shortly.')
}

export function judge(index: number, code: string, lang: Language, submit: boolean): Promise<Result> {
  const task = tasks[index]
  if (!task) throw new Error('Invalid task index.')
  const cases = submit ? [...task.examples, ...additional[index]] : task.examples

  // Serverless environments (e.g. Vercel Functions) execute QuickJS directly inside the isolated invocation
  if (process.env.VERCEL === '1') {
    return evalSubmission({ code, lang, fn: task.fn, cases, visible: task.examples.length })
  }

  if (pending >= MAX_WORKERS) throw new Error('Runner busy. Try again shortly.')
  const slot = acquireSlot()
  slot.busy = true
  pending++
  const id = nextJobId++

  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      slot.worker.off('message', onMessage)
      slot.worker.off('error', onError)
      slot.worker.off('exit', onExit)
      slot.busy = false
      pending = Math.max(0, pending - 1)
      fn()
    }

    const onMessage = (msg: { id: number; result: Result }) => {
      if (msg.id !== id) return
      finish(() => resolve(msg.result))
    }
    const onError = () => {
      void slot.worker.terminate()
      finish(() => reject(new Error('The runner stopped. Try again.')))
    }
    const onExit = () => {
      finish(() => reject(new Error('The runner stopped. Try again.')))
    }
    const timer = setTimeout(() => {
      void slot.worker.terminate()
      finish(() => reject(new Error('Runner timed out. Please run again.')))
    }, 5000)

    slot.worker.on('message', onMessage)
    slot.worker.once('error', onError)
    slot.worker.once('exit', onExit)
    slot.worker.postMessage({ id, code, lang, fn: task.fn, cases, visible: task.examples.length })
  })
}
