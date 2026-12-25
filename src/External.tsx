import { useState } from 'react'
import { MonitorUp, ExternalLink, ArrowRight, Square, Lightbulb } from 'lucide-react'
import { practice, type Plan } from './plan'
import type { ScreenShareController } from './useScreenShare'

type Props = {
  plan: Plan
  index: number
  disabled: boolean
  screen: ScreenShareController
  complete: (summary: string) => void
}

export function External({ plan, index, disabled, screen, complete }: Props) {
  const { exercise, site } = practice(plan, index)
  const [summary, describe] = useState('')
  const [tip, reveal] = useState(false)

  return (
    <div className="sidebar-body outside">
      <div className="between">
        <span className="eyebrow">Task {index + 1} of 2</span>
        {site && (
          <a href={site.url} target="_blank" rel="noreferrer">
            Open {site.label}
            <ExternalLink />
          </a>
        )}
      </div>
      <h1>{exercise.title}</h1>
      <p>{exercise.brief}</p>
      <p className="drill">
        <b>Check</b> {exercise.check}
      </p>
      {exercise.environment && (
        <p className="env-note">
          <b>Suggested tools:</b> {exercise.environment} (or any workspace you prefer).
        </p>
      )}

      <div className="share-cta">
        {screen.sharing ? (
          <button type="button" className="end" onClick={screen.stop}>
            <Square />
            Stop sharing
          </button>
        ) : (
          <button type="button" className="secondary" onClick={() => void screen.start()}>
            <MonitorUp />
            Share screen
          </button>
        )}
      </div>

      {screen.notice && (
        <p role="alert" className="notice">
          {screen.notice}
        </p>
      )}

      <div className="between summary-head">
        <h4>Your summary</h4>
        <button type="button" onClick={() => reveal(!tip)}>
          <Lightbulb />
          {tip ? 'Hide hint' : 'Hint'}
        </button>
      </div>
      {tip && <p className="drill">{exercise.hint}</p>}
      <textarea
        value={summary}
        onChange={(e) => describe(e.target.value)}
        maxLength={3000}
        placeholder="Summarize your approach, result, or any blocker…"
      />
      <div className="actions">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            screen.stop()
            complete('')
          }}
        >
          Skip task
        </button>
        <button
          type="button"
          className="primary"
          disabled={!summary.trim() || disabled}
          onClick={() => {
            screen.stop()
            complete(summary.trim())
          }}
        >
          Save and continue
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
