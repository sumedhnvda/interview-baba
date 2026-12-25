import { parentPort } from 'node:worker_threads'
import { evalSubmission, getEngine } from './quickjs-eval.ts'
import type { Case } from '../src/interview.ts'

type Job = {
  id: number
  lang: string
  code: string
  fn: string
  cases: Case[]
  visible: number
}

// Pre-warm QuickJS WASM module inside the worker
await getEngine()

parentPort!.on('message', async (job: Job) => {
  const result = await evalSubmission(job)
  parentPort!.postMessage({ id: job.id, result })
})
