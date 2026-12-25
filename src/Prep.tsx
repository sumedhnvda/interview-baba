import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Check,
  ChevronDown,
  CloudUpload,
  FileText,
  Link2,
  Sparkles,
  BookOpen,
  MessagesSquare,
  ListChecks,
  Play,
  ExternalLink,
  X,
  LoaderCircle,
  Plus,
  Printer,
  BriefcaseBusiness,
  Pencil,
  MonitorUp,
  CodeXml,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react'
import { sample, practice, type Plan, type Format } from './plan'
import { readResume } from './files'
import { Select } from './Select'
import { ModelPicker } from './ModelPicker'
import { apiHeaders, getApiKey, readApiError, setApiKey } from './api'
import './prep.css'

export const sessionKey = 'baba.session.v3'
const saveKey = 'baba.prep.v3'
const empty = { role: '', level: 'Entry level', resume: '', questions: '', links: '' }
type PrepState = { view: 'setup' | 'guide' | 'room'; plan: Plan }

const levelOptions = [
  { value: 'Internship', label: 'Internship' },
  { value: 'Entry level', label: 'Entry level' },
  { value: 'Mid-level', label: 'Mid-level' },
  { value: 'Senior', label: 'Senior' },
  { value: 'Lead or manager', label: 'Lead or manager' },
] as const

const formatOptions: { value: Format; label: string }[] = [
  { value: 'external', label: 'My own tools or website' },
  { value: 'editor', label: 'Built-in JS / TS editor' },
  { value: 'discussion', label: 'Skip practical round' },
]

function lightSearchEntry(html: string) {
  return (
    '<meta name="color-scheme" content="light">' +
    html +
    `<style>
      :root, html, body { color-scheme: light !important; margin: 0 !important; padding: 0 !important; background: transparent !important; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif !important; }
      .container { background-color: #f8f7fd !important; color: #1e202c !important; box-shadow: inset 0 0 0 1px #e5e3f2 !important; border-radius: 12px !important; padding: 10px 12px !important; align-items: flex-start !important; gap: 10px !important; box-sizing: border-box !important; font-family: inherit !important; }
      .headline { margin: 4px 0 0 0 !important; flex-shrink: 0 !important; }
      .gradient-container, .gradient { display: none !important; }
      .carousel { display: flex !important; flex-wrap: wrap !important; gap: 8px !important; white-space: normal !important; overflow: visible !important; margin: 0 !important; }
      .chip { background-color: #ffffff !important; color: #36394c !important; border: 1px solid #dcdbe8 !important; margin: 0 !important; padding: 5px 12px !important; text-align: left !important; line-height: 1.4 !important; font-size: 13px !important; border-radius: 999px !important; text-decoration: none !important; }
      .chip:hover { background-color: #f2efff !important; border-color: #c5b6ff !important; color: #5333c9 !important; }
    </style>`
  )
}

function read(): PrepState {
  try {
    const value = JSON.parse(sessionStorage.getItem(saveKey) ?? 'null')
    if (value?.plan) return value
  } catch {}
  return { view: 'setup', plan: sample }
}

function Brand() {
  return (
    <div className="brand">
      <img src="/bubba.svg" alt="" />
      Interview Baba
    </div>
  )
}

function Host() {
  return (
    <div className="host">
      <img src="/maya.png" alt="Maya, your AI interviewer" />
      <img className="blink" src="/blink.png" alt="" />
      <div className="caption">
        <i /> Maya <span>AI Interviewer</span>
      </div>
    </div>
  )
}

export function Platform({ room }: { room: (p: Plan, back: () => void) => ReactNode }) {
  const [state, set] = useState(read)
  const [form, update] = useState(empty)
  const [filename, fileName] = useState('')
  const [paste, setPaste] = useState(false)
  const [extra, more] = useState(false)
  const [loading, load] = useState('')
  const [error, warn] = useState('')
  const [drag, drop] = useState(false)
  const [serverConfigured, setServerConfigured] = useState<boolean>()
  const [userKey, setUserKeyState] = useState(getApiKey)
  const [keyOpen, setKeyOpen] = useState(false)
  const [keyDraft, setKeyDraft] = useState(getApiKey)
  const [showKey, setShowKey] = useState(false)
  const req = useRef<AbortController | null>(null)
  const { view, plan } = state
  const edit = (changes: Partial<typeof form>) => update((prev) => ({ ...prev, ...changes }))
  const waiting = !!loading
  const hasKey = Boolean(userKey || serverConfigured)

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((j) => setServerConfigured(Boolean(j.configured)))
      .catch(() => setServerConfigured(false))
  }, [])

  function saveUserKey(next: string) {
    const clean = next.trim()
    setApiKey(clean)
    setUserKeyState(clean)
    setKeyDraft(clean)
    warn('')
  }

  function move(view: PrepState['view'], p = plan) {
    const value = { view, plan: p }
    try {
      sessionStorage.removeItem(sessionKey)
      sessionStorage.setItem(saveKey, JSON.stringify(value))
    } catch {
      warn('Browser storage is full. Keep this tab open.')
    }
    set(value)
    window.scrollTo(0, 0)
  }

  async function upload(file?: File) {
    if (!file || waiting) return
    warn('')
    load('Reading your file…')
    try {
      const text = await readResume(file)
      edit({ resume: text.slice(0, 14000) })
      fileName(file.name)
      setPaste(true)
      if (text.length > 14000) warn('Only the first 14,000 characters fit. Review before continuing.')
    } catch (e) {
      warn(
        e instanceof Error && e.message.length < 105
          ? e.message
          : 'Could not read this file. Try pasting the text.',
      )
    } finally {
      load('')
    }
  }

  async function build() {
    const links = [...new Set(form.links.split(/\s+/).filter(Boolean))]
    if (form.role.trim().length < 2) {
      warn('Enter a target role.')
      return
    }
    if (!hasKey) {
      setKeyOpen(true)
      warn('Add a free Gemini API key to build a custom plan, or try the sample.')
      return
    }
    if (links.length > 3 || links.some((url) => !/^https:\/\//i.test(url))) {
      warn('Add up to three public HTTPS links, one per line.')
      return
    }
    const ctl = (req.current = new AbortController())
    warn('')
    load(
      links.length
        ? 'Reading your question links…'
        : form.questions.trim()
          ? 'Preparing your questions…'
          : 'Researching your role…',
    )
    const timer = setTimeout(() => load('Building your guide and mock interview…'), 7000)
    try {
      const r = await fetch('/api/plan', {
        method: 'POST',
        signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(90000)]),
        headers: apiHeaders(),
        body: JSON.stringify({ ...form, links }),
      })
      if (!r.ok) {
        const info = await readApiError(r, 'Could not create a plan. Try again.')
        warn(info.error)
        if (info.code === 'INVALID_KEY') setKeyOpen(true)
        return
      }
      const data = await r.json()
      if (!ctl.signal.aborted) move('guide', data)
    } catch {
      if (!ctl.signal.aborted)
        warn('Could not reach the planner. Your inputs are saved — try again.')
    } finally {
      clearTimeout(timer)
      load('')
      req.current = null
    }
  }

  function clear() {
    update(empty)
    fileName('')
    setPaste(false)
    more(false)
    warn('')
    move('setup', sample)
  }

  if (view === 'room') return room(plan, () => move('guide'))

  const editing = () => {
    if (!plan.generated) clear()
    else {
      if (!form.role) update({ ...empty, role: plan.role, level: plan.level })
      move('setup', sample)
      warn('')
    }
  }

  return (
    <div className="prep">
      <header>
        <Brand />
        <div className="row header-actions">
          <button
            type="button"
            className={'keypill' + (hasKey ? ' connected' : '')}
            disabled={waiting}
            onClick={() => {
              setKeyDraft(userKey)
              setKeyOpen((v) => !v)
            }}
          >
            <KeyRound />
            {userKey ? 'Using your key' : serverConfigured ? 'Gemini key' : 'Add Gemini key'}
          </button>
          {view === 'setup' ? (
            <button
              className="sample"
              disabled={waiting}
              onClick={() => {
                warn('')
                move('guide', sample)
              }}
            >
              <Play />
              Try a sample
            </button>
          ) : (
            <button onClick={editing}>
              <ArrowLeft />
              Back to setup
            </button>
          )}
        </div>
      </header>

      {keyOpen && (
        <div className="keydrawer-wrap">
          <div className="card keydrawer" role="region" aria-label="Gemini API key">
            <div className="between">
              <div className="row">
                <KeyRound />
                <strong>Gemini API key</strong>
              </div>
              <button
                type="button"
                className="icon"
                aria-label="Close API key panel"
                onClick={() => setKeyOpen(false)}
              >
                <X />
              </button>
            </div>
            <p>
              Use your own free Gemini key from{' '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Google AI Studio <ExternalLink />
              </a>
              . Stored only in this browser tab.
            </p>
            <form
              className="keyform"
              onSubmit={(e) => {
                e.preventDefault()
                saveUserKey(keyDraft)
              }}
            >
              <div className="entry">
                <input
                  type={showKey ? 'text' : 'password'}
                  aria-label="Gemini API key"
                  placeholder="AIza…"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="icon"
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <button type="submit" className="primary">
                Save key
              </button>
              {userKey && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => saveUserKey('')}
                >
                  Clear
                </button>
              )}
            </form>
            {serverConfigured && !userKey && (
              <small>A local server key is active. Adding your own key overrides it for this tab.</small>
            )}
            <ModelPicker keyTrigger={userKey} enabled={hasKey} />
          </div>
        </div>
      )}

      {view === 'setup' ? (
        <div className="prepare">
          <div className="intro">
            <h1>What role are you preparing for?</h1>
            <p>Build a tailored study guide and join a live mock interview call with Maya.</p>
          </div>
          <div className="prepgrid">
            <form
              className="card intake"
              onSubmit={(e) => {
                e.preventDefault()
                void build()
              }}
            >
              <fieldset disabled={waiting}>
                <div className="fields">
                  <div>
                    <label htmlFor="role">Target role</label>
                    <div className="entry">
                      <BriefcaseBusiness />
                      <input
                        id="role"
                        maxLength={100}
                        value={form.role}
                        onChange={(e) => edit({ role: e.target.value })}
                        placeholder="e.g. Frontend engineer"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="level">Experience</label>
                    <div className="entry entry-select">
                      <Select
                        id="level"
                        ariaLabel="Experience"
                        value={form.level}
                        options={levelOptions}
                        disabled={waiting}
                        onChange={(level) => edit({ level })}
                      />
                    </div>
                  </div>
                </div>
                <div className="between fieldtitle">
                  <label htmlFor="resume">
                    Resume <small>Optional</small>
                  </label>
                  <button type="button" onClick={() => setPaste(!paste)}>
                    {paste ? 'Hide text' : form.resume ? 'Review text' : 'Paste text'}
                  </button>
                </div>
                {!form.resume && !paste ? (
                  <label
                    className={'dropzone' + (drag ? ' dragging' : '')}
                    onDragOver={(e) => {
                      e.preventDefault()
                      drop(true)
                    }}
                    onDragLeave={() => drop(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      drop(false)
                      void upload(e.dataTransfer.files[0])
                    }}
                  >
                    <CloudUpload />
                    <div>
                      Drop your resume here or <strong>browse files</strong>
                      <small>PDF, DOCX or TXT · Up to 5 MB</small>
                    </div>
                    <input
                      type="file"
                      id="resume"
                      accept=".pdf,.docx,.txt"
                      onChange={(e) => void upload(e.target.files?.[0])}
                    />
                  </label>
                ) : (
                  <>
                    {form.resume && (
                      <div className="filetag">
                        <FileText />
                        {filename || 'Pasted resume'}
                        <button
                          type="button"
                          title="Remove resume"
                          aria-label="Remove resume"
                          onClick={() => {
                            edit({ resume: '' })
                            setPaste(false)
                            fileName('')
                          }}
                        >
                          <X />
                        </button>
                      </div>
                    )}
                    {paste && (
                      <>
                        <textarea
                          aria-label="Resume text"
                          maxLength={14000}
                          value={form.resume}
                          onChange={(e) => edit({ resume: e.target.value })}
                          placeholder="Paste your skills, projects and experience…"
                        />
                        <small>Review extracted text and remove contact details if desired.</small>
                      </>
                    )}
                  </>
                )}
                <div className="between fieldtitle">
                  <label htmlFor="links">
                    Question links <small>Optional</small>
                  </label>
                </div>
                <div className="entry links">
                  <Link2 />
                  <textarea
                    id="links"
                    rows={form.links ? 3 : 1}
                    placeholder="https://example.com/questions"
                    value={form.links}
                    onChange={(e) => edit({ links: e.target.value })}
                    maxLength={1802}
                  />
                </div>
                <div className="between linknote">
                  <small>
                    {form.links
                      ? 'Up to 3 HTTPS links, one per line.'
                      : 'Leave blank to let Maya research the role.'}
                  </small>
                  <button type="button" onClick={() => more(!extra)}>
                    {extra ? <ChevronDown /> : <Plus />}
                    {extra ? 'Hide questions' : 'Add questions'}
                  </button>
                </div>
                {extra && (
                  <textarea
                    aria-label="Practice questions"
                    placeholder="Paste questions or topics you expect…"
                    maxLength={4000}
                    value={form.questions}
                    onChange={(e) => edit({ questions: e.target.value })}
                  />
                )}
                {serverConfigured === false && !userKey && (
                  <div className="inline-key">
                    <div className="between fieldtitle">
                      <label htmlFor="inline-api-key">Gemini API key</label>
                      <a
                        className="inline-link"
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Get free key <ExternalLink />
                      </a>
                    </div>
                    <div className="entry">
                      <KeyRound />
                      <input
                        id="inline-api-key"
                        type="password"
                        placeholder="Paste your Gemini API key (optional for sample)"
                        value={keyDraft}
                        onChange={(e) => {
                          setKeyDraft(e.target.value)
                          if (e.target.value.trim().length >= 20) {
                            setApiKey(e.target.value)
                            setUserKeyState(e.target.value.trim())
                          }
                        }}
                      />
                    </div>
                  </div>
                )}
              </fieldset>
              {error && (
                <p className="notice" role="alert">
                  {error}
                </p>
              )}
              <button className="primary build" disabled={waiting}>
                {waiting ? <LoaderCircle className="spin" /> : <Sparkles />}
                {loading || 'Build my prep plan'}
                {!waiting && <ArrowRight />}
              </button>
              {req.current && (
                <button className="cancel" type="button" onClick={() => req.current?.abort()}>
                  Cancel
                </button>
              )}
            </form>
            <div className="card preview">
              <Host />
              <div className="previewcopy">
                <h2>How it works</h2>
                <div>
                  <BookOpen />
                  <section>
                    <h4>Study your guide</h4>
                    <p>Review concepts and quick drills built for your target role.</p>
                  </section>
                </div>
                <div>
                  <MessagesSquare />
                  <section>
                    <h4>Join the call with Maya</h4>
                    <p>Speak live, open tasks in the sidebar, or share your screen.</p>
                  </section>
                </div>
                <div>
                  <ListChecks />
                  <section>
                    <h4>Review your answers</h4>
                    <p>See what went well, where you got stuck, and what to practice next.</p>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <Guide
          plan={plan}
          edit={editing}
          change={(format, practiced = plan.practiced) =>
            move('guide', { ...plan, format, practiced })
          }
          start={() => {
            update(empty)
            fileName('')
            setPaste(false)
            more(false)
            move('room')
          }}
          clear={clear}
        />
      )}
    </div>
  )
}

function Guide({
  plan: p,
  edit,
  change,
  start,
  clear,
}: {
  plan: Plan
  edit: () => void
  change: (f: Format, practiced?: number[]) => void
  start: () => void
  clear: () => void
}) {
  const checked = p.practiced ?? []
  const mark = (practiced: number[]) => change(p.format, practiced)
  const hands = p.format === 'external'
  const practical = p.format !== 'discussion'
  return (
    <div className="prepare guide">
      <div className="between guidehead">
        <div>
          <div className="eyebrow">
            {p.generated ? 'Personal prep plan' : 'Sample prep plan'} · {p.level}
          </div>
          <h1>{p.role}</h1>
        </div>
        <div className="row">
          <button className="icon" title="Print guide" aria-label="Print guide" onClick={() => window.print()}>
            <Printer />
          </button>
          <button className="secondary" onClick={edit}>
            <Pencil />
            Edit inputs
          </button>
        </div>
      </div>
      <div className="prepgrid">
        <div className="guidebody">
          <article className="card">
            <h2>Your study guide</h2>
            <p>{p.focus}</p>
            {p.lessons.map((l, n) => (
              <div className="lesson" key={n}>
                <button
                  aria-pressed={checked.includes(n)}
                  title={'Mark ' + l.topic + ' practiced'}
                  onClick={() =>
                    mark(checked.includes(n) ? checked.filter((x) => x !== n) : [...checked, n])
                  }
                >
                  {checked.includes(n) ? <Check /> : n + 1}
                </button>
                <div>
                  <h3>{l.topic}</h3>
                  <p>{l.concept}</p>
                  <p className="drill">
                    <b>Try it</b> {l.drill}
                  </p>
                </div>
              </div>
            ))}
          </article>
          <article className="card">
            <h3>
              <MessagesSquare />
              Prepare a story
            </h3>
            <p>{p.story}</p>
          </article>
          <article className="card">
            <h3>
              <Link2 />
              Research and sources
            </h3>
            <p>{p.research}</p>
            {p.sources.map((s) => (
              <a
                className="source"
                key={s.url}
                href={s.url}
                title={s.url}
                target="_blank"
                rel="noreferrer"
              >
                {s.title}
                <ExternalLink />
              </a>
            ))}
            {p.searchEntry && (
              <iframe
                className="search-entry"
                title="Related Google searches"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={lightSearchEntry(p.searchEntry)}
              />
            )}
            {p.unread.map((link) => (
              <p className="notice" key={link}>
                Could not open {link}. Paste its questions in setup to include them.
              </p>
            ))}
          </article>
        </div>
        <div className="card preview">
          <Host />
          <div className="previewcopy">
            <h2>Your mock interview</h2>
            <div className="format">
              <label htmlFor="format">Practical round</label>
              <div className="entry entry-select">
                <Select
                  id="format"
                  ariaLabel="Practical round"
                  value={p.format}
                  options={formatOptions}
                  onChange={(format) => change(format)}
                />
              </div>
            </div>
            {practical && (
              <div>
                {hands ? <MonitorUp /> : <CodeXml />}
                <section>
                  <h4>{hands ? 'Hands-on practice' : 'Coding'} · 2 tasks</h4>
                  <p>
                    {[0, 1].map((n) => practice(p, n).exercise.title).join(' and ')}
                    {hands
                      ? ' · ' +
                        (practice(p, 0).exercise.environment || 'Your preferred tools or site')
                      : ''}
                  </p>
                </section>
              </div>
            )}
            <div>
              <ListChecks />
              <section>
                <h4>2 knowledge questions</h4>
                <p>With quick warm-ups if you get stuck.</p>
              </section>
            </div>
            <div>
              <MessagesSquare />
              <section>
                <h4>2 discussion prompts</h4>
                <p>Explain your choices and adapt to a new requirement.</p>
              </section>
            </div>
            <button className="primary build" onClick={start}>
              Start mock interview
              <ArrowRight />
            </button>
            <button className="cancel" onClick={clear}>
              Start a different plan
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
