import { stripTypeScriptTypes } from 'node:module'
import { getQuickJS, type QuickJSWASMModule } from 'quickjs-emscripten'
import type { Case, Result } from '../src/interview.ts'

let enginePromise: Promise<QuickJSWASMModule> | null = null

export function getEngine() {
  if (!enginePromise) enginePromise = getQuickJS()
  return enginePromise
}

export async function evalSubmission({
  lang,
  code,
  fn,
  cases,
  visible,
}: {
  lang: string
  code: string
  fn: string
  cases: Case[]
  visible: number
}): Promise<Result> {
  const result: Result = { passed: 0, total: cases.length, rows: [] }
  const engine = await getEngine()
  try {
    const source = lang === 'TypeScript' ? stripTypeScriptTypes(code) : code
    const rt = engine.newRuntime()
    rt.setMemoryLimit(16 * 1024 * 1024)
    rt.setMaxStackSize(512 * 1024)
    let until = Date.now() + 300
    rt.setInterruptHandler(() => Date.now() > until)
    const vm = rt.newContext()
    try {
      const init = vm.evalCode('globalThis.console={log(){}};\n' + source + '\n;')
      if (init.error) {
        const error = vm.dump(init.error)
        init.error.dispose()
        result.error =
          Date.now() >= until
            ? 'Time limit reached. Check that your loops terminate.'
            : String(error?.message ?? 'Syntax or runtime error').slice(0, 220)
      } else {
        init.value.dispose()
        for (const [i, item] of cases.entries()) {
          until = Date.now() + 300
          const run = vm.evalCode(fn + '(...' + JSON.stringify(item.args) + ')')
          if (run.error) {
            const error = vm.dump(run.error)
            run.error.dispose()
            result.error =
              Date.now() >= until
                ? 'Time limit reached. Check that your loops terminate.'
                : i >= visible
                  ? 'Runtime error on an additional case.'
                  : String(error?.message ?? 'Runtime error').slice(0, 220)
            break
          }
          const value = vm.dump(run.value)
          run.value.dispose()
          const expected = item.expected
          const pass = Array.isArray(expected)
            ? Array.isArray(value) &&
              value.length === 2 &&
              ((value[0] === expected[0] && value[1] === expected[1]) ||
                (value[1] === expected[0] && value[0] === expected[1]))
            : expected === value
          if (pass) result.passed++
          if (i < visible)
            result.rows.push({ actual: (JSON.stringify(value) ?? 'undefined').slice(0, 120), pass })
        }
      }
    } finally {
      vm.dispose()
      rt.dispose()
    }
  } catch (e) {
    result.error = e instanceof Error ? e.message.slice(0, 180) : 'Check your syntax and return value.'
  }
  return result
}
