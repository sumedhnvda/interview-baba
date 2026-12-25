import { quiz, discussion, tasks } from './interview.ts'
export type Format = 'editor' | 'external' | 'discussion'
export type Exercise = {
  title: string
  brief: string
  check: string
  hint: string
  environment?: string
  site?: { label: string; url: string }
}
export type Plan = {
  practiced?: number[]
  role: string
  level: string
  generated: boolean
  format: Format
  focus: string
  story: string
  lessons: { topic: string; concept: string; drill: string }[]
  exercises: Exercise[]
  quiz: typeof quiz
  discussion: typeof discussion
  sources: { url: string; title: string }[]
  unread: string[]
  searchEntry?: string
  research: string
}

const editorExercises: Exercise[] = tasks.map((t) => ({
  title: t.title,
  brief: t.description.replaceAll('`', '') + ' ' + t.rule,
  check: t.explanation,
  hint: t.hints[0],
  environment: 'Local IDE, terminal, or any coding site',
}))

export const sample: Plan = {
  role: 'Software engineer',
  level: 'Entry level',
  generated: false,
  format: 'editor',
  focus:
    'Practice recognizing array patterns, testing boundaries and explaining trade-offs to a teammate.',
  story:
    'Choose one bug you fixed. Describe the failing input, how you isolated it, and what test now catches it.',
  lessons: [
    {
      topic: 'Finding a pair',
      concept:
        'Checking every pair repeats work. A lookup table can remember values already seen, at the cost of extra space.',
      drill: 'Trace [4, 7, 4] with target 8. Explain how to avoid using a single index twice.',
    },
    {
      topic: 'Moving windows',
      concept:
        'Keep a contiguous range valid by advancing its left edge when you encounter a repeated letter.',
      drill: 'Trace “abba” on paper. Write the current range and best length after each letter.',
    },
    {
      topic: 'Queues and search',
      concept:
        'A queue processes items in arrival order. Binary search cuts a sorted search space in half at every step.',
      drill:
        'Describe a task that needs a queue. Then estimate the number of halvings needed for 64 items.',
    },
  ],
  quiz,
  discussion,
  exercises: editorExercises,
  sources: [],
  unread: [],
  research: 'Sample curriculum',
}

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export function isPublicHttpsUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    if (!DOMAIN_RE.test(url.hostname)) return false
    if (/(^|\.)(local|internal|localhost|test|invalid)$/i.test(url.hostname)) return false
    return true
  } catch {
    return false
  }
}

function safeSite(site?: Exercise['site']) {
  if (!site?.url || !site?.label?.trim()) return undefined
  if (!isPublicHttpsUrl(site.url)) return undefined
  return { label: site.label.trim(), url: new URL(site.url).href }
}

export function practice(plan: Plan, index: number) {
  if (plan.format === 'editor') {
    return { exercise: editorExercises[index] ?? editorExercises[0], site: undefined }
  }
  const exercise = plan.exercises[index] ?? editorExercises[index] ?? editorExercises[0]
  return { exercise, site: safeSite(exercise.site) }
}
