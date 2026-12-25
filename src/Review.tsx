import { practice, type Plan } from './plan'
import { Printer, Download, Sparkles } from 'lucide-react'
import { core, tasks, type Session } from './interview'
export function Review({ session: s, plan }: { session: Session; plan: Plan }) {
  const { quiz, discussion, format } = plan
  const stats = core(s, quiz)
  const missed = quiz.find((q, i) => q.answer !== s.answers[i])
  const practical =
    format === 'external'
      ? [0, 1].map((i) => ({ exercise: practice(plan, i).exercise, summary: s.external[i] || null }))
      : []
  const coaching = s.messages.filter((m) => m.who === 'Maya' && m.text.startsWith('Screen feedback ·'))
  function printReview() {
    const closed = Array.from(
      document.querySelectorAll<HTMLDetailsElement>('.report details:not([open])'),
    )
    closed.forEach((item) => (item.open = true))
    window.addEventListener('afterprint', () => closed.forEach((item) => (item.open = false)), {
      once: true,
    })
    window.print()
  }
  function download() {
    const { attempts, answers, warm, help, follow, followReply, feedback, replies, messages } = s
    const data = {
      started: new Date(s.start),
      ended: new Date(s.end!),
      role: plan.role,
      level: plan.level,
      format,
      practical,
      stats:
        format === 'editor' ? stats : { knowledge: stats.knowledge, communication: stats.communication },
      coding:
        format !== 'editor'
          ? []
          : tasks.map((t, i) => ({ title: t.title, attempts: attempts[i], help: help[i] })),
      knowledge: quiz.map((q, i) => ({
        question: q.prompt,
        firstAnswer: q.options[answers[i] ?? -1] ?? null,
        correct: q.options[q.answer],
      })),
      practice: warm.map((a, i) => {
        const w = (tasks[i] ?? quiz[i - 2]).warm
        return a == null ? null : { prompt: w.prompt, response: w.options[a] }
      }),
      discussion: discussion.map((d, i) => ({ ...d, answer: replies[i] || null })),
      follow,
      followReply,
      feedback,
      messages,
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'interview-baba-' + s.start + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return (
    <article className="card sheet report">
      <div className="printTitle">Interview Baba · {new Date(s.start).toLocaleDateString()}</div>
      <div className="between">
        <h1>Interview review</h1>
        <div className="row">
          <button className="icon" title="Print or save as PDF" onClick={printReview}>
            <Printer />
          </button>
          <button className="secondary" onClick={download}>
            <Download />
            Download review
          </button>
        </div>
      </div>
      <p>
        {plan.role} · {plan.level}. Open each item to review your work.
      </p>
      <div className="metrics">
        {[
          ...(format === 'editor'
            ? [['Problems solved', stats.coding]]
            : format === 'external'
              ? [['Tasks described', s.external.filter(Boolean).length]]
              : []),
          ['First answers correct', stats.knowledge],
          ['Explanations given', stats.communication],
        ].map(([label, count]) => (
          <div key={label}>
            <b>{count} / 2</b>
            {label}
          </div>
        ))}
      </div>
      {format === 'external' && (
        <>
          <h3>Hands-on practice</h3>
          <p>Work completed in your own tools.</p>
          {practical.map(({ exercise, summary }, n) => (
            <details key={n}>
              <summary>
                {exercise.title} · {summary ? 'Described' : 'Incomplete'}
              </summary>
              <blockquote>{summary || 'No summary submitted.'}</blockquote>
              <p>{exercise.check}</p>
            </details>
          ))}
          {!!coaching.length && (
            <details>
              <summary>Screen feedback</summary>
              {coaching.map((m, n) => (
                <p key={n}>{m.text}</p>
              ))}
            </details>
          )}
        </>
      )}
      {format === 'editor' && (
        <>
          <h3>Coding</h3>
          {tasks.map((t, i) => (
            <details key={i}>
              <summary>
                {t.title} ·{' '}
                {s.passed[i] === null
                  ? 'Incomplete'
                  : s.passed[i]
                    ? s.attempts[i].find((a) => a.result.passed === a.result.total)?.assisted
                      ? 'Solved after guidance'
                      : 'Solved'
                    : 'Attempted'}
              </summary>
              <p>
                {s.help[i]} hints or coaching replies ·{' '}
                {s.warm[i] != null ? 'Warm-up completed' : 'No warm-up completed'}
              </p>
              {s.attempts[i].map((a, k) => (
                <div key={k}>
                  <b>
                    Attempt {k + 1} · {a.result.passed}/{a.result.total} cases{' '}
                    {a.assisted ? '· With help' : ''}
                  </b>
                  <pre>{a.code}</pre>
                </div>
              ))}
            </details>
          ))}
        </>
      )}
      <h3>Knowledge</h3>
      {quiz.map((q, i) => (
        <details key={i}>
          <summary>
            {i + 1}. {q.prompt}
          </summary>
          <p>First answer · {q.options[s.answers[i] ?? -1] ?? 'Incomplete'}</p>
          <p>{q.why}</p>
          {s.warm[i + 2] != null && (
            <p>
              Practice · {q.warm.prompt} Answered {q.warm.options[s.warm[i + 2]!]}
            </p>
          )}
        </details>
      ))}
      <h3>Communication &amp; adaptability</h3>
      {discussion.map((d, i) => (
        <details key={i} open>
          <summary>
            {d.title} · {s.replies[i] ? 'Answered' : 'Incomplete'}
          </summary>
          <p>
            {d.prompt} {d.detail}
          </p>
          <blockquote>{s.replies[i] || 'No answer submitted.'}</blockquote>
          {i === 0 && s.follow && (
            <>
              <p>Optional · {s.follow}</p>
              <blockquote>{s.followReply || 'Skipped'}</blockquote>
            </>
          )}
          <p className="rubric">{d.rubric}</p>
        </details>
      ))}
      {s.feedback && (
        <>
          <h3>
            <Sparkles />
            Gemini coaching · verify against the answers
          </h3>
          <p className="context">{s.feedback}</p>
        </>
      )}
      <h3>Next practice</h3>
      {missed ? (
        <>
          <p>Retry this question aloud before looking at the explanation.</p>
          <blockquote>{missed.prompt}</blockquote>
          <p>{missed.why}</p>
        </>
      ) : (
        <p>{plan.lessons[2].drill}</p>
      )}
      {plan.generated && (
        <p>Check AI-generated questions and explanations against the sources in your guide.</p>
      )}
      <p>
        Explanations given counts submissions only. Review their content above. Warm-ups, timing and
        optional clarifications do not affect the totals.
      </p>
    </article>
  )
}
