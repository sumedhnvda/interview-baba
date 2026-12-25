export type Language = 'JavaScript' | 'TypeScript'
export type Case = { args: unknown[]; expected: unknown }
export type Result = {
  passed: number
  total: number
  rows: { actual: string; pass: boolean }[]
  error?: string
}
export const clips = [
  'Hi, I’m Maya. I’ve placed your first coding task in the sidebar. Open it whenever you’re ready and talk me through your approach.',
  'Let’s try a smaller example together. You can come back to your code whenever you’re ready.',
  'Nice work. I’ve added the next task to your sidebar whenever you’re ready.',
  'Great. I’ve posted a quick knowledge check in your sidebar — open it and pick the best answer.',
  'Let’s switch to discussion. Open the sidebar for the prompt, or just talk me through your thinking.',
  'Let’s change one requirement. Check the sidebar and tell me how you’d adapt.',
  'Thanks for walking me through your thinking. Your interview review is ready.',
]
export const tasks = [
  {
    title: 'Two Sum',
    nudge:
      'Take a look at the first failing case. Are you returning positions or values? If you’re stuck, try a warm-up and we’ll come back to your draft.',
    level: 'Easy',
    fn: 'twoSum',
    params: 'nums: number[], target: number',
    returns: 'number[]',
    description:
      'Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`.',
    rule: 'Each input has exactly one solution. Use each element at most once. Return the indices in either order.',
    constraints:
      '2 ≤ nums.length ≤ 10,000. Each value and the target are integers from −10⁹ to 10⁹. Indices start at zero.',
    examples: [
      { args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { args: [[3, 2, 4], 6], expected: [1, 2] },
      { args: [[3, 3], 6], expected: [0, 1] },
    ],
    explanation: 'nums[0] + nums[1] = 2 + 7 = 9',
    hints: [
      'Pick one number. What other value would bring you to the target?',
      'As you scan, remember earlier values and their indices. Check for a match before storing the current value.',
    ],
    warm: {
      prompt:
        'You need two numbers that add up to 12. If the first is 5, which number should you look for?',
      options: ['5', '7', '12', '17'],
      answer: 1,
      why: 'Subtract the first number from the target. Here, 12 − 5 = 7. Now try this for each number in your array.',
    },
  },
  {
    title: 'Longest Unique Substring',
    nudge:
      'Try tracing where a letter first repeats. You can practice with a shorter string before returning to your draft.',
    level: 'Medium',
    fn: 'longestUnique',
    params: 's: string',
    returns: 'number',
    description:
      'Given a string `s`, return the length of its longest contiguous substring with no repeated characters.',
    rule: 'The empty string has length zero. Treat uppercase and lowercase letters as different characters.',
    constraints: '0 ≤ s.length ≤ 50,000. Input contains printable ASCII characters, including spaces.',
    examples: [
      { args: ['abcabcbb'], expected: 3 },
      { args: ['bbbbb'], expected: 1 },
      { args: ['pwwkew'], expected: 3 },
    ],
    explanation: '“abc” contains three distinct characters.',
    hints: [
      'Imagine highlighting a range of letters with no duplicates. What should happen when the next letter repeats?',
      'Move the left edge beyond the previous occurrence if it is inside your range. Record the largest width.',
    ],
    warm: {
      prompt: 'In “abba”, what is the longest run of adjacent letters without a repeat?',
      options: ['a', 'ab', 'abb', 'abba'],
      answer: 1,
      why: '“ab” has two different letters. On the second “b”, slide the start forward until that letter is unique again.',
    },
  },
]
export const quiz = [
  {
    prompt: 'Which structure supports first-in, first-out processing of arriving requests?',
    options: ['Stack', 'Queue', 'Set', 'Max heap'],
    answer: 1,
    why: 'A queue removes the earliest arrival first. A stack takes the newest item first.',
    warm: {
      prompt: 'Three people line up at a counter. Who should be served first?',
      options: ['First arrival', 'Last arrival'],
      answer: 0,
      why: 'The earliest arrival goes first. Look for the structure that preserves that order.',
    },
  },
  {
    prompt: 'A search halves a sorted array at every step. How does its worst-case running time grow?',
    options: ['O(1)', 'O(n)', 'O(log n)', 'O(n²)'],
    answer: 2,
    why: 'Halving n repeatedly takes about log₂(n) steps to reach one item.',
    warm: {
      prompt: 'If a search halves 16 items twice, how many remain?',
      options: ['4', '8', '12'],
      answer: 0,
      why: '16 becomes 8, then 4. Think about how many halvings it takes to reach 1.',
    },
  },
]
export const discussion = [
  {
    title: 'Explain your approach',
    prompt: clips[4],
    detail:
      'Given [2, 7, 11, 15], find two positions whose values add to 9. Walk through the steps you would take and explain one decision.',
    rubric: 'Look for a clear goal, a worked example, and the reason behind a choice.',
  },
  {
    title: 'Adapt to a change',
    prompt: clips[5],
    detail:
      'The input might now have no matching pair. Your function must return an empty array in that case. Describe the change and a test with its expected result.',
    rubric:
      'Look for a revised assumption, the change in behavior, and a specific test with an expected result.',
  },
]
export const stages = ['Coding', 'Knowledge', 'Discussion']
export const starter = (n: number, lang: Language) => {
  const t = tasks[n],
    ts = lang === 'TypeScript'
  return (
    'function ' +
    t.fn +
    '(' +
    (ts ? t.params : t.params.replace(/: [^,]+/g, '')) +
    ')' +
    (ts ? ': ' + t.returns : '') +
    ' {\n  // Write your solution here\n  \n}\n'
  )
}
export type Message = { who: 'Maya' | 'You'; text: string; clip?: number; at: number; ai?: boolean }
export type Attempt = { code: string; lang: Language; result: Result; assisted: boolean }
export type Session = {
  joined: boolean
  external: string[]
  start: number
  end?: number
  step: number
  lang: Language
  code: Record<Language, string[]>
  notes: string[]
  attempts: Attempt[][]
  passed: (boolean | null)[]
  answers: (number | null)[]
  warm: (number | null)[]
  help: number[]
  replies: string[]
  follow: string
  followReply: string
  feedback?: string
  messages: Message[]
  voice: boolean
  consent: boolean
  draft: string
  speakingDraft: string
  retryQuiz: boolean
}
export function initial(): Session {
  const start = Date.now()
  return {
    joined: false,
    start,
    external: [],
    step: 0,
    lang: 'JavaScript',
    code: {
      JavaScript: tasks.map((_, i) => starter(i, 'JavaScript')),
      TypeScript: tasks.map((_, i) => starter(i, 'TypeScript')),
    },
    notes: ['', ''],
    attempts: [[], []],
    passed: [null, null],
    answers: [null, null],
    warm: [null, null, null, null],
    help: [0, 0],
    replies: [],
    follow: '',
    followReply: '',
    messages: [{ who: 'Maya', text: clips[0], clip: 0, at: start }],
    voice: true,
    consent: false,
    draft: '',
    speakingDraft: '',
    retryQuiz: false,
  }
}
export const elapsed = (ms: number) => new Date(Math.max(0, ms)).toISOString().slice(11, 19)
export const question = (s: number) =>
  s < 2
    ? tasks[s].title
    : s < 4
      ? quiz[s - 2].prompt
      : s < 6
        ? discussion[s - 4].title
        : 'Interview review'
export function core(s: Session, questions = quiz) {
  return {
    coding: s.passed.slice(0, tasks.length).filter(Boolean).length,
    knowledge: questions.filter((q, i) => s.answers[i] === q.answer).length,
    communication: s.replies.slice(0, discussion.length).filter((x) => Boolean(x?.trim())).length,
  }
}
export function localFollow(text: string) {
  if (/\b(map|dictionary|hash|lookup)\b/i.test(text))
    return 'You mentioned a lookup. What would you store for each number, and why?'
  if (/\b(loop|brute|pair|nested)\b/i.test(text))
    return 'How would you describe the cost of checking pairs as the input grows?'
  return 'Let’s make that concrete. For [3, 3] and a target of 6, how do you keep the two positions distinct?'
}
