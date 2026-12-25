import { createPortal } from 'react-dom'
import { Platform, sessionKey as storage } from './Prep'
import { External } from './External'
import { practice, type Plan } from './plan'
import { Review } from './Review'
import { Select } from './Select'
import { ModelPicker } from './ModelPicker'
import { apiHeaders, getApiKey, readApiError, setApiKey } from './api'
import { useScreenShare } from './useScreenShare'
import { useLiveCall } from './useLiveCall'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Check,
  ChevronDown,
  Clock3,
  PhoneOff,
  MessagesSquare,
  SendHorizontal,
  Lightbulb,
  FileText,
  NotebookPen,
  CodeXml,
  Maximize,
  Minimize,
  RotateCcw,
  Play,
  ListChecks,
  ArrowRight,
  X,
  Sparkles,
  GraduationCap,
  ChevronUp,
  ListRestart,
  ArrowLeft,
  Volume2,
  VolumeX,
  MonitorUp,
  ClipboardList,
  Video,
  KeyRound,
  ScanEye,
  Pause,
  PictureInPicture2,
  Square,
  ExternalLink,
  Mic,
  MicOff,
  Radio,
} from 'lucide-react'
import {
  initial,
  starter,
  stages,
  tasks,
  clips,
  elapsed,
  localFollow,
  question,
  type Session,
  type Language,
  type Result,
  type Message,
} from './interview'
import { Editor } from './Editor'
import { Dictate, MayaTile, useMayaSpeech } from './Maya'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './style.css'

function restore(plan: Plan): Session {
  try {
    const prior = sessionStorage.getItem(storage)
    if (prior) return JSON.parse(prior)
  } catch {}
  const s = initial()
  s.consent = plan.generated || Boolean(getApiKey())
  if (plan.format === 'discussion') s.step = 2
  if (plan.format !== 'editor') {
    s.messages = [
      {
        text:
          'Hi, I’m Maya. Ready for your ' +
          plan.role +
          ' interview? ' +
          (s.step === 2
            ? 'I’ve posted your first knowledge question in the sidebar.'
            : 'I’ve added your first task to the sidebar. Open it whenever you’re ready, and share your screen anytime.'),
        at: s.start,
        who: 'Maya',
        clip: 7,
      },
    ]
  }
  return s
}

function put<T>(list: T[], i: number, item: T) {
  const copy = list.slice()
  copy[i] = item
  return copy
}

function Mark({ children }: { children: string }) {
  return children.split('`').map((word, i) => (i % 2 ? <code key={i}>{word}</code> : word))
}

const show = (x: unknown) => JSON.stringify(x)?.replaceAll(',', ', ')

function Input({ i, n }: { i: number; n: number }) {
  const a = tasks[i].examples[n].args
  return <>{i === 0 ? 'nums = ' + show(a[0]) + ', target = ' + show(a[1]) : 's = ' + show(a[0])}</>
}

function Modal({ children, close, title }: { children: ReactNode; close: () => void; title: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="between">
        <h2>{title}</h2>
        <button type="button" className="icon" title="Close" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}

function Clock({ s }: { s: Session }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="clock" title="Elapsed call time">
      <Clock3 />
      {elapsed((s.end ?? now) - s.start)}
    </div>
  )
}

function App({ plan, back }: { plan: Plan; back: () => void }) {
  const { quiz, discussion, format } = plan
  const [s, set] = useState(() => restore(plan))
  const [modal, open] = useState(() =>
    s.step >= 2 && s.step < 4 && s.answers[s.step - 2] != null && !s.retryQuiz ? 'quizDone' : '',
  )
  const [panel, setPanel] = useState<'task' | 'chat' | null>(null)
  const [unreadTask, setUnreadTask] = useState(true)
  const [joinMic, setJoinMic] = useState(true)
  const [error, warn] = useState('')
  const [busy, work] = useState('')
  const [notes, note] = useState(false)
  const [full, expand] = useState(false)
  const [resetKey, reset] = useState(0)
  const [testOpen, toggle] = useState(false)
  const [result, results] = useState<Result>()
  const [selected, select] = useState<number>()
  const [practiceChoice, pickPractice] = useState<number>()
  const [serverConfigured, setServerConfigured] = useState(false)
  const [userKey, setUserKeyState] = useState(getApiKey)
  const [keyInput, setKeyInput] = useState(getApiKey)
  const [fallback, offline] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const transcript = useRef<HTMLDivElement>(null)
  const patch = (p: Partial<Session>) => set((prev) => ({ ...prev, ...p }))

  const i = s.step
  const lang = s.lang
  const t = format === 'editor' ? tasks[i] : undefined
  const code = s.code[lang][i]
  const mc = quiz[i - 2]
  const d = discussion[i - 4]
  const outside = format === 'external' && i < 2
  const done = i === 6
  const probing = i === 4 && !!s.follow
  const warm = (t ?? mc)?.warm
  const configured = serverConfigured || Boolean(userKey)
  const ai = configured && s.consent && cooldown === 0
  const hintCount = t ? s.messages.filter((m) => m.who === 'Maya' && t.hints.includes(m.text)).length : 0

  const currentExercise = outside ? practice(plan, i).exercise : undefined
  const currentTaskTitle = outside
    ? currentExercise!.title
    : t
      ? t.title
      : mc
        ? 'Knowledge check ' + (i - 1) + ' of 2'
        : d
          ? probing
            ? 'Follow-up question'
            : d.title
          : 'Interview review'

  const currentTaskBrief = outside
    ? currentExercise!.brief
    : t
      ? t.description
      : mc
        ? mc.prompt
        : d
          ? d.prompt
          : ''

  const activity = JSON.stringify({
    role: plan.role,
    level: plan.level,
    current: outside ? currentExercise : (t?.description ?? mc?.prompt ?? discussion),
  })

  function say(text: string, clip?: number, who: Message['who'] = 'Maya', isAi = false) {
    set((prev) => ({
      ...prev,
      messages: [...prev.messages, { text, clip, who, ai: isAi, at: Date.now() }],
    }))
  }

  const live = useLiveCall({
    onCommitMessage: (who, text) => {
      if (!text.trim()) return
      say(text.trim(), undefined, who, who === 'Maya')
    },
    onError: (msg) => warn(msg),
    onRateLimit: (seconds, msg) => {
      setCooldown(seconds)
      warn(msg)
    },
  })

  const liveActive = live.status === 'live'
  const liveOrConnecting = live.status === 'live' || live.status === 'connecting'

  const lastMayaIndex = s.messages.findLastIndex((m) => m.who === 'Maya')
  const lastMaya = lastMayaIndex >= 0 ? s.messages[lastMayaIndex] : undefined

  // Fallback speech only runs when Gemini Live audio is NOT active
  const speech = useMayaSpeech({
    text: lastMaya?.text ?? '',
    messageKey: s.joined && !done && !liveOrConnecting && lastMaya ? `${lastMayaIndex}:${lastMaya.at}` : '',
    clip: lastMaya?.clip,
    enabled: s.joined && !done && !liveOrConnecting && s.voice,
  })

  const screen = useScreenShare({
    taskLabel: currentTaskTitle + (currentTaskBrief ? ' — ' + currentTaskBrief : ''),
    ai,
    blocked: modal === 'end' || done,
    liveActive,
    onSendLiveFrame: live.sendVideoFrame,
    onLiveShareStart: () => {
      live.sendText(
        `[System update: The candidate just shared their screen for "${currentTaskTitle}". Briefly confirm in one short sentence that you can see their screen now and mention one thing visible if clear.]`,
      )
    },
    onLiveShareStop: () => {
      live.sendText('[System update: The candidate stopped sharing their screen.]')
    },
    onFeedback: (text) => {
      say('Screen feedback · ' + text, undefined, 'Maya', true)
      if (live.status === 'live') {
        live.sendText(
          '[System note: Briefly speak this screen feedback to the candidate naturally in 1 short sentence]: ' +
            text,
        )
      }
    },
    onRateLimit: (seconds, msg) => {
      setCooldown(seconds)
      warn(msg)
    },
  })

  // Whenever the candidate starts speaking while sharing their screen, push a fresh frame immediately
  useEffect(() => {
    if (live.userSpeaking && screen.sharing && liveActive) {
      screen.pushLiveFrame(true)
    }
  }, [live.userSpeaking, screen.sharing, liveActive, screen.pushLiveFrame])

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((j) => {
        const ready = Boolean(j.configured)
        setServerConfigured(ready)
        if (ready && !s.consent) patch({ consent: true })
      })
      .catch(() => warn('Server unavailable. Reconnect before running code.'))
  }, [])

  useEffect(() => {
    live.setVoiceEnabled(s.voice)
  }, [s.voice, live.setVoiceEnabled])

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(id)
  }, [cooldown])

  useEffect(() => {
    try {
      sessionStorage.setItem(storage, JSON.stringify(s))
    } catch {
      warn('Browser storage is full. Refreshing may lose progress.')
    }
  }, [s])

  useEffect(() => {
    const el = transcript.current
    if (el) el.scrollTop = el.scrollHeight
  }, [s.messages, busy, panel])

  useEffect(() => {
    if (error) {
      const id = setTimeout(() => warn(''), 6500)
      return () => clearTimeout(id)
    }
  }, [error])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) expand(false)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [modal])

  function startLiveCall(withMic = joinMic, withVoice = s.voice) {
    if (!configured || cooldown > 0) return
    void live.connect({
      role: plan.role,
      level: plan.level,
      format: plan.format,
      taskTitle: currentTaskTitle,
      taskBrief: currentTaskBrief,
      withMic,
      withVoice,
    })
  }

  function openTaskSidebar() {
    setPanel('task')
    setUnreadTask(false)
  }

  function next(n: number) {
    patch({ step: n, speakingDraft: '', draft: '', retryQuiz: false })
    select(undefined)
    open('')
    results(undefined)
    toggle(false)
    expand(false)
    note(false)
    if (n < 6 && panel !== 'task') setUnreadTask(true)
    if (n === 6) {
      screen.stop()
      speech.stop()
      live.disconnect()
      return
    }

    // If Gemini Live is connected, notify Maya so she speaks naturally about the new sidebar step
    if (live.status === 'live') {
      if (n === 1) {
        const nextTitle = format === 'external' ? practice(plan, 1).exercise.title : tasks[1].title
        live.sendText(
          `[System update: Candidate moved to Task 2 in the sidebar: "${nextTitle}". Briefly invite them to open the sidebar and talk through their approach.]`,
        )
        return
      }
      if (n === 2 || n === 3) {
        const q = quiz[n - 2]
        live.sendText(
          `[System update: A knowledge check question was just posted in the sidebar: "${q.prompt}". Briefly ask the candidate to check their sidebar and pick an answer.]`,
        )
        return
      }
      if (n === 4 || n === 5) {
        const disc = discussion[n - 4]
        live.sendText(
          `[System update: Candidate moved to Discussion ${n - 3} in the sidebar: "${disc.title}" — ${disc.prompt}. Briefly invite them to explain their thinking aloud or in the sidebar.]`,
        )
        return
      }
    }

    if (n === 1 && format === 'external') {
      say(
        'I’ve added the next task to your sidebar: ' +
          practice(plan, 1).exercise.title +
          '. Open it when ready and share your screen anytime.',
      )
      return
    }
    if (n === 4 && plan.generated) {
      say('Check your sidebar for our discussion prompt: ' + discussion[0].prompt)
      return
    }
    const line = [0, 2, 3, undefined, 4, 5, 6][n]
    if (line !== undefined) say(clips[line], line)
    else say('I’ve updated your sidebar with one more quick question.')
  }

  async function ask(mode: string, context: object) {
    if (!ai) return ''
    try {
      const r = await fetch('/api/maya', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          step: i,
          activity,
          mode,
          context: JSON.stringify(context).slice(0, 30000),
        }),
        signal: AbortSignal.timeout(16000),
      })
      if (!r.ok) {
        const info = await readApiError(r, 'Gemini unavailable. Continuing locally.')
        if (info.code === 'RATE_LIMIT') {
          setCooldown(info.retryAfter ?? 15)
          warn(info.error)
          return ''
        }
        if (info.code === 'INVALID_KEY') {
          warn(info.error)
          open('info')
          return ''
        }
        throw Error(info.error)
      }
      const { text } = await r.json()
      if (!text) throw Error()
      offline(false)
      return text as string
    } catch {
      offline(true)
      warn('Gemini unavailable. Continuing with local prompts.')
      return ''
    }
  }

  function hint() {
    if (!t) return
    const n = hintCount
    patch({ help: put(s.help, i, s.help[i] + 1) })
    const h = t.hints[Math.min(n, 1)]
    say(h)
    if (live.status === 'live') {
      live.sendText('[System note: The candidate asked for a hint. Briefly mention this nudge aloud]: ' + h)
    }
  }

  async function chat(override?: string) {
    const text = (override ?? s.draft).trim()
    if (!text || busy) return
    patch({ draft: '' })
    say(text, undefined, 'You')
    if (outside && /stuck|hint|easier/i.test(text)) {
      say(practice(plan, i).exercise.hint)
      return
    }
    if ((t || mc) && /\b(stuck|no idea|don.t know|too hard|easier|can.t solve)\b/i.test(text)) {
      warmup()
      return
    }
    if (t && /\bhint\b/i.test(text)) {
      hint()
      return
    }
    // If Live voice is connected, send straight into the live call so Maya speaks back immediately!
    if (live.status === 'live') {
      if (t) patch({ help: put(s.help, i, s.help[i] + 1) })
      live.sendText(text)
      return
    }
    work('Maya')
    const answer = await ask('chat', {
      recent: s.messages.slice(-5),
      code: t ? code : undefined,
      sampleResults: result?.rows,
      message: text,
    })
    work('')
    if (answer) {
      if (t) patch({ help: put(s.help, i, s.help[i] + 1) })
      say(answer, undefined, 'Maya', true)
      return
    }
    if (t && /example|input|output|clarify|order|repeat/i.test(text)) {
      patch({ help: put(s.help, i, s.help[i] + 1) })
      say(t.rule + ' ' + t.explanation)
    } else if (t)
      say(
        'Try tracing your idea on the first example. What would you check first? You can ask for a hint or warm-up anytime.',
      )
    else if (outside) say(practice(plan, i).exercise.hint)
    else if (mc)
      say('Think through a small example and pick an option in the sidebar. You can try a warm-up first.')
    else say('Walk through a concrete example, or submit your explanation in the Task sidebar.')
  }

  function warmup() {
    if (live.status === 'live') {
      live.sendText('[System note: Candidate opened a quick warm-up in the sidebar. Give a brief 1-sentence encouragement.]')
    } else if (t) {
      say(clips[1], 1)
    } else {
      say('Let’s try a smaller example before going back to the question.')
    }
    pickPractice(undefined)
    open('warm')
  }

  function answerWarm() {
    if (practiceChoice === undefined) return
    patch({ warm: put(s.warm, i, practiceChoice) })
    say((practiceChoice === warm.answer ? 'That’s right. ' : 'Let’s walk through it. ') + warm.why)
    open('warmDone')
  }

  function edit(value: string) {
    set((prev) => ({ ...prev, code: { ...prev.code, [lang]: put(prev.code[lang], i, value) } }))
    results(undefined)
  }

  async function run(submit = false) {
    if (!t || busy || modal) return
    work(submit ? 'Submit' : 'Run')
    try {
      const r = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, index: i, lang, submit }),
      })
      const data: Result = await r.json()
      if (!r.ok) throw Error(data.error || 'The server could not run this submission.')
      results(data)
      toggle(true)
      if (!submit) {
        if (data.passed < data.total && !s.messages.some((m) => m.text === t.nudge)) say(t.nudge)
        return
      }
      const passed = data.passed === data.total
      const attempt = { code, lang, result: data, assisted: !!s.help[i] || s.warm[i] != null }
      patch({
        attempts: put(s.attempts, i, [...s.attempts[i], attempt]),
        passed: put(s.passed, i, passed || !!s.passed[i]),
      })
      expand(false)
      if (passed) {
        say('All seven cases passed. Nice work!')
        if (live.status === 'live') {
          live.sendText(`[System update: Candidate passed all 7 tests on ${t.title}! Congratulate them in one short sentence.]`)
        }
        open('passed')
      } else {
        say('Let’s break this down. Try a quick warm-up, then come back to your saved draft.')
        open('retry')
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not run your code.')
    } finally {
      work('')
    }
  }

  function checkQuiz() {
    if (selected === undefined) return
    if (s.answers[i - 2] == null) {
      patch({ answers: put(s.answers, i - 2, selected) })
      if (selected !== mc.answer) {
        patch({ retryQuiz: true })
        select(undefined)
        open('quizRetry')
        say('Let’s try a quick warm-up, then revisit this question.')
        return
      }
    }
    say((selected === mc.answer ? 'Exactly. ' : 'Here’s the idea. ') + mc.why)
    open('quizDone')
  }

  async function finish(replies = s.replies) {
    open('')
    screen.stop()
    live.disconnect()
    work('Review')
    const feedback = replies.some(Boolean)
      ? await ask('review', {
          externalSummaries: s.external,
          replies,
          clarification: s.follow,
          reply: s.followReply,
        })
      : ''
    patch({ end: Date.now(), feedback })
    next(6)
    work('')
  }

  async function respond(skip = false) {
    const text = skip ? '' : s.speakingDraft.trim()
    if (!skip && !text) return
    if (text) say(text, undefined, 'You')
    if (probing) {
      patch({ followReply: text })
      next(5)
      return
    }
    const replies = put(s.replies, i - 4, text)
    patch({ replies, speakingDraft: '' })
    if (i === 5) {
      await finish(replies)
      return
    }
    if (!text) {
      next(5)
      return
    }
    work('Maya')
    const response = await ask('follow', { answer: text, code: s.attempts[0].at(-1)?.code })
    const follow =
      response ||
      (plan.generated
        ? 'What is one assumption behind that decision, and how would you check it?'
        : localFollow(text))
    patch({ follow })
    say(follow, undefined, 'Maya', !!response)
    if (live.status === 'live') {
      live.sendText('[System note: Ask this concise follow-up question aloud]: ' + follow)
    }
    work('')
  }

  const progress = Math.floor(i / 2) - (format === 'discussion' ? 1 : 0)
  const steps =
    format === 'discussion'
      ? stages.slice(1)
      : format === 'external'
        ? ['Practical', ...stages.slice(1)]
        : stages

  const mayaSpeaking = liveActive ? live.speaking : speech.speaking
  const mayaCaption = liveActive && live.liveMayaCaption ? live.liveMayaCaption : lastMaya?.text

  const hiddenAudio = (
    <audio
      ref={speech.audioRef}
      hidden
      onPlay={speech.onAudioPlay}
      onPause={speech.onAudioStop}
      onEnded={speech.onAudioStop}
    />
  )

  // --- Finished Review View ---
  if (done) {
    return (
      <div className="review-page">
        <header>
          <div className="brand">
            <img src="/bubba.svg" alt="" />
            Interview Baba
          </div>
          <div className="row controls">
            <Clock s={s} />
            <button className="primary" onClick={() => open('restart')}>
              <ListRestart />
              Back to plan
            </button>
          </div>
        </header>
        <div className="review-wrap">
          <Review session={s} plan={plan} />
        </div>
        {modal === 'restart' && (
          <Modal title="Return to your guide?" close={() => open('')}>
            <p>This clears the current session. Download the review first if you want to keep it.</p>
            <div className="actions">
              <button onClick={() => open('')}>Cancel</button>
              <button className="primary" onClick={back}>
                Return to guide
              </button>
            </div>
          </Modal>
        )}
      </div>
    )
  }

  // --- Pre-Call Video Lobby ("Ready to join?") ---
  if (!s.joined) {
    return (
      <div className="call-shell lobby-shell">
        {hiddenAudio}
        <header className="call-topbar">
          <div className="brand call-brand">
            <img src="/bubba.svg" alt="" />
            Interview Baba
          </div>
          <button type="button" className="call-ghost" onClick={back}>
            <ArrowLeft />
            Back to guide
          </button>
        </header>
        <div className="lobby-main">
          <div className="lobby-card">
            <div className="lobby-preview">
              <MayaTile speaking={false} mode="lobby" />
            </div>
            <div className="lobby-info">
              <span className="lobby-pill">
                {plan.role} · {plan.level}
              </span>
              <h1>Ready to join?</h1>
              <p className="lobby-sub">
                Your mic and Maya’s live voice start automatically when you join—just talk naturally.
              </p>
              <ul className="lobby-rounds">
                {format !== 'discussion' && (
                  <li>
                    {format === 'external' ? <MonitorUp /> : <CodeXml />}
                    2 {format === 'external' ? 'hands-on tasks (share screen anytime)' : 'coding tasks'}
                  </li>
                )}
                <li>
                  <ListChecks />2 quick knowledge questions
                </li>
                <li>
                  <MessagesSquare />2 discussion prompts
                </li>
              </ul>
              <div className="lobby-toggles">
                <button
                  type="button"
                  className={'lobby-toggle' + (joinMic ? ' on' : '')}
                  onClick={() => setJoinMic((v) => !v)}
                >
                  {joinMic ? <Mic /> : <MicOff />}
                  {joinMic ? 'Mic on' : 'Join muted'}
                </button>
                <button
                  type="button"
                  className={'lobby-toggle' + (s.voice ? ' on' : '')}
                  onClick={() => patch({ voice: !s.voice })}
                >
                  {s.voice ? <Volume2 /> : <VolumeX />}
                  {s.voice ? 'Maya voice on' : 'Maya muted'}
                </button>
                <button
                  type="button"
                  className={'lobby-toggle' + (configured ? ' on' : '')}
                  onClick={() => {
                    setKeyInput(userKey)
                    open('info')
                  }}
                >
                  <KeyRound />
                  {configured ? 'Gemini Live ready' : 'Add Gemini key'}
                </button>
              </div>
              <button
                type="button"
                className="primary join-btn"
                onClick={() => {
                  const enableAi = configured ? true : s.consent
                  patch({
                    joined: true,
                    start: Date.now(),
                    consent: enableAi,
                  })
                  if (configured && enableAi) {
                    startLiveCall(joinMic, s.voice)
                  }
                }}
              >
                <Video />
                Join interview call
              </button>
            </div>
          </div>
        </div>
        {modal === 'info' && (
          <SettingsModal
            configured={configured}
            serverConfigured={serverConfigured}
            userKey={userKey}
            keyInput={keyInput}
            setKeyInput={setKeyInput}
            consent={s.consent}
            liveStatus={live.status}
            onToggleConsent={() => {
              const nextConsent = !s.consent
              patch({ consent: nextConsent })
              if (!nextConsent) live.disconnect()
              offline(false)
            }}
            onReconnectLive={() => startLiveCall(joinMic, s.voice)}
            onSaveKey={(k) => {
              const clean = k.trim()
              setApiKey(clean)
              setUserKeyState(clean)
              setKeyInput(clean)
              if (clean) patch({ consent: true })
              offline(false)
              setCooldown(0)
            }}
            close={() => open('')}
          />
        )}
      </div>
    )
  }

  // --- Active Live Video Call ---
  return (
    <div className="call-shell">
      {hiddenAudio}
      <header className="call-topbar">
        <div className="row call-top-left">
          <div className="brand call-brand">
            <img src="/bubba.svg" alt="" />
            Interview Baba
          </div>
          <span className="call-role-pill">{plan.role}</span>
        </div>

        <nav className="call-steps" aria-label="Interview progress">
          {steps.map((label, n) => (
            <div key={label} className={n === progress ? 'current' : n < progress ? 'complete' : ''}>
              <span>{n < progress ? <Check /> : n + 1}</span>
              {label}
            </div>
          ))}
        </nav>

        <div className="row call-top-right">
          <Clock s={s} />
          <button
            type="button"
            className={
              'call-ai-pill' +
              (cooldown > 0
                ? ' warn'
                : liveActive
                  ? ' live'
                  : ai && !fallback
                    ? ' active'
                    : '')
            }
            disabled={!!busy}
            onClick={() => {
              setKeyInput(userKey)
              open('info')
            }}
          >
            {liveActive ? <Radio /> : <Sparkles />}
            {cooldown > 0
              ? `Limit · ${cooldown}s`
              : live.status === 'connecting'
                ? 'Connecting live…'
                : liveActive
                  ? 'Live voice'
                  : !configured
                    ? 'Add Gemini key'
                    : !s.consent
                      ? 'Enable Gemini'
                      : fallback
                        ? 'Local fallback'
                        : 'Gemini on'}
          </button>
        </div>
      </header>

      {error && (
        <button className="toast" role="alert" onClick={() => warn('')}>
          {error} <X />
        </button>
      )}

      <div className={'call-body' + (panel ? ' has-sidebar' : '')}>
        {/* Main Video Call Stage */}
        <section className="call-stage" aria-label="Video call stage">
          {panel !== 'task' && !screen.sharing && (
            <div className="stage-banner">
              <span className="stage-banner-dot" aria-hidden="true" />
              <span className="stage-banner-text">
                {unreadTask ? 'New in sidebar: ' : 'Active task: '}
                <strong>{currentTaskTitle}</strong>
              </span>
              <button type="button" className="stage-banner-btn" onClick={openTaskSidebar}>
                Open sidebar
                <ArrowRight />
              </button>
            </div>
          )}

          {screen.sharing ? (
            <div className="screen-stage">
              <div className="screen-toolbar">
                <span className="screen-live-pill">
                  <i />
                  {screen.liveVision ? 'Maya can see your screen' : 'Sharing screen'}
                </span>
                <div className="row screen-toolbar-actions">
                  {ai && (
                    <>
                      {screen.auto ? (
                        <button
                          type="button"
                          className="stage-chip active"
                          onClick={screen.pauseAuto}
                        >
                          <Pause />
                          Pause auto-watch
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="stage-chip primary-chip"
                            disabled={screen.pending}
                            onClick={() => void screen.inspect()}
                          >
                            <ScanEye />
                            {screen.pending ? 'Checking…' : 'Ask Maya to look'}
                          </button>
                          <button
                            type="button"
                            className="stage-chip"
                            disabled={screen.pending}
                            onClick={screen.toggleAuto}
                          >
                            Auto-watch 30s
                          </button>
                        </>
                      )}
                      {screen.count > 0 && (
                        <span className="screen-count">{screen.count} reviewed</span>
                      )}
                    </>
                  )}
                  {screen.canPopOut && !screen.companion && (
                    <button
                      type="button"
                      className="stage-chip"
                      onClick={() => void screen.floatMaya()}
                    >
                      <PictureInPicture2 />
                      Keep Maya on top
                    </button>
                  )}
                  <button type="button" className="stage-chip stop-chip" onClick={screen.stop}>
                    <Square />
                    Stop sharing
                  </button>
                </div>
              </div>
              <video ref={screen.videoRef} muted playsInline autoPlay className="screen-video" />
              <MayaTile
                speaking={mayaSpeaking}
                thinking={busy === 'Maya' || live.status === 'connecting'}
                mode="pip"
              />
            </div>
          ) : (
            <div className="video-grid">
              <MayaTile
                speaking={mayaSpeaking}
                thinking={busy === 'Maya' || live.status === 'connecting'}
                caption={mayaCaption}
                mode="stage"
                voiceOn={s.voice && !liveActive}
                onReplay={speech.replay}
              />
              <div
                className={'self-tile' + (live.userSpeaking ? ' is-speaking' : '')}
                aria-label="You"
              >
                <div className="self-avatar">
                  {live.micOn ? <Mic /> : <MicOff />}
                </div>
                <span className="self-label">
                  {live.userSpeaking ? 'Speaking…' : live.micOn ? 'You · Mic on' : 'You'}
                </span>
                {live.liveUserCaption && (
                  <span className="self-caption">{live.liveUserCaption}</span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Collapsible Right Sidebar: Task & Chat */}
        {panel && (
          <aside className={'call-sidebar' + (full ? ' maximized' : '')} aria-label="Interview sidebar">
            <div className="between sidebar-head">
              <div className="sidebar-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panel === 'task'}
                  className={panel === 'task' ? 'active' : ''}
                  onClick={openTaskSidebar}
                >
                  <ClipboardList />
                  Task
                  {unreadTask && <i className="tab-dot" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panel === 'chat'}
                  className={panel === 'chat' ? 'active' : ''}
                  onClick={() => setPanel('chat')}
                >
                  <MessagesSquare />
                  Chat
                </button>
              </div>
              <div className="row">
                {panel === 'task' && t && (
                  <button
                    type="button"
                    className="icon"
                    title={full ? 'Restore sidebar' : 'Expand workspace'}
                    aria-label={full ? 'Restore sidebar' : 'Expand workspace'}
                    onClick={() => expand(!full)}
                  >
                    {full ? <Minimize /> : <Maximize />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon"
                  title="Close sidebar"
                  aria-label="Close sidebar"
                  onClick={() => {
                    expand(false)
                    setPanel(null)
                  }}
                >
                  <X />
                </button>
              </div>
            </div>

            {panel === 'chat' ? (
              <div className="sidebar-chat">
                <div className="transcript" ref={transcript} role="log">
                  {s.messages.map((m, k) => (
                    <div className={'msg ' + m.who} key={k}>
                      {m.who === 'Maya' ? <img src="/maya.png" alt="" /> : <b>You</b>}
                      <div>
                        <div className="who">
                          {m.who}{' '}
                          <time>
                            {new Date(m.at).toLocaleTimeString('en-US', {
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </time>
                          {m.ai && <Sparkles />}
                        </div>
                        <p>{m.text}</p>
                      </div>
                    </div>
                  ))}
                  {busy === 'Maya' && <small>Maya is thinking…</small>}
                </div>
                <div className="chatfoot">
                  {i < 4 && !outside && (
                    <div className="row chips">
                      {t && (
                        <button type="button" disabled={!!busy} onClick={hint}>
                          <Lightbulb />
                          {hintCount === 0
                            ? 'Get a hint'
                            : hintCount === 1
                              ? 'Next hint'
                              : 'Repeat hint'}
                        </button>
                      )}
                      <button type="button" disabled={!!busy} onClick={warmup}>
                        <GraduationCap />
                        Try a warm-up
                      </button>
                    </div>
                  )}
                  <form
                    className="composer"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void chat()
                    }}
                  >
                    <input
                      placeholder="Message Maya…"
                      aria-label="Message Maya"
                      maxLength={1500}
                      value={s.draft}
                      onChange={(e) => patch({ draft: e.target.value })}
                    />
                    {!liveActive && (
                      <Dictate
                        key={i}
                        onText={(text) => patch({ draft: (s.draft + ' ' + text).trim() })}
                        onError={warn}
                      />
                    )}
                    <button
                      className="send"
                      title="Send message"
                      aria-label="Send message"
                      disabled={!!busy || !s.draft.trim()}
                    >
                      <SendHorizontal />
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="sidebar-task" key={i}>
                {outside && (
                  <External
                    plan={plan}
                    index={i}
                    disabled={!!busy}
                    screen={screen}
                    complete={(summary) => {
                      patch({ external: put(s.external, i, summary) })
                      if (summary) say(summary, undefined, 'You')
                      next(i + 1)
                    }}
                  />
                )}
                {t && (
                  <div className="editor-stack">
                    <div className="prompt-pane">
                      <div className="between tabs">
                        <div className="row">
                          <button type="button" className={!notes ? 'active' : ''} onClick={() => note(false)}>
                            <FileText />
                            Problem
                          </button>
                          <button type="button" className={notes ? 'active' : ''} onClick={() => note(true)}>
                            <NotebookPen />
                            Notes
                          </button>
                        </div>
                        <span>Task {i + 1} of 2</span>
                      </div>
                      {notes ? (
                        <textarea
                          aria-label="Private notes"
                          placeholder="Sketch your approach here…"
                          value={s.notes[i]}
                          maxLength={10000}
                          onChange={(e) => patch({ notes: put(s.notes, i, e.target.value) })}
                        />
                      ) : (
                        <div className="statement">
                          <h1>
                            {t.title}
                            <span className={'level l' + i}>{t.level}</span>
                          </h1>
                          <p>
                            <Mark>{t.description}</Mark>
                          </p>
                          <p>{t.rule}</p>
                          <h4>Example 1</h4>
                          <div className="example">
                            <div>
                              <b>Input</b> <Input i={i} n={0} />
                            </div>
                            <div>
                              <b>Output</b> {show(t.examples[0].expected)}
                            </div>
                          </div>
                          <p className="explanation">{t.explanation}</p>
                          <details>
                            <summary>Constraints</summary>
                            <p>{t.constraints}</p>
                          </details>
                        </div>
                      )}
                    </div>

                    <div className="coding-pane">
                      <div className="between toolbar">
                        <h3>
                          <CodeXml />
                          Code
                        </h3>
                        <div className="row">
                          <Select
                            ariaLabel="Language"
                            variant="compact"
                            disabled={!!busy}
                            value={lang}
                            options={[
                              { value: 'JavaScript' as Language, label: 'JavaScript' },
                              { value: 'TypeScript' as Language, label: 'TypeScript' },
                            ]}
                            onChange={(nextLang) => {
                              patch({ lang: nextLang })
                              results(undefined)
                            }}
                            renderValue={(opt) => (
                              <>
                                <b className={'lang-badge ' + opt.value}>
                                  {opt.value === 'JavaScript' ? 'JS' : 'TS'}
                                </b>
                                {opt.label}
                              </>
                            )}
                            renderOption={(opt) => (
                              <>
                                <b className={'lang-badge ' + opt.value}>
                                  {opt.value === 'JavaScript' ? 'JS' : 'TS'}
                                </b>
                                {opt.label}
                              </>
                            )}
                          />
                          <button
                            type="button"
                            className="icon"
                            title="Reset code"
                            aria-label="Reset code"
                            disabled={!!busy}
                            onClick={() => open('reset')}
                          >
                            <RotateCcw />
                          </button>
                        </div>
                      </div>
                      <div inert={!!busy} className="editorhost">
                        <Editor
                          key={i + lang + resetKey}
                          value={code}
                          lang={lang}
                          change={edit}
                          run={() => void run()}
                        />
                      </div>
                      {testOpen && (
                        <div className="testpanel">
                          {result && (
                            <h4 className={result.passed === result.total ? 'good' : 'wrong'}>
                              {result.passed} of {result.total} tests passed{' '}
                              {result.total > 3 && ' · includes 4 hidden cases'}
                            </h4>
                          )}
                          {result?.error && <p className="wrong">{result.error}</p>}
                          {t.examples.map((ex, n) => (
                            <div key={n} className="case">
                              <span>Case {n + 1}</span>
                              <code>
                                <Input i={i} n={n} />
                              </code>
                              <span>Expected {show(ex.expected)}</span>
                              {result?.rows[n] && (
                                <strong className={result.rows[n].pass ? 'good' : 'wrong'}>
                                  {result.rows[n].pass ? 'Passed' : 'Got ' + result.rows[n].actual}
                                </strong>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <footer className="between">
                        <button
                          type="button"
                          aria-expanded={testOpen}
                          onClick={() => toggle(!testOpen)}
                        >
                          <ListChecks />
                          Tests{testOpen ? <ChevronDown /> : <ChevronUp />}
                        </button>
                        <div className="row">
                          <button
                            type="button"
                            className="secondary"
                            title="Run sample tests (Ctrl/⌘ + Enter)"
                            disabled={!!busy}
                            onClick={() => run()}
                          >
                            <Play />
                            {busy === 'Run' ? 'Running…' : 'Run'}
                          </button>
                          <button
                            type="button"
                            className="primary"
                            disabled={!!busy}
                            onClick={() => run(true)}
                          >
                            {busy === 'Submit' ? 'Checking…' : 'Submit'}
                            <ArrowRight />
                          </button>
                        </div>
                      </footer>
                    </div>
                  </div>
                )}
                {mc && (
                  <div className="sidebar-body">
                    <div className="eyebrow">
                      {s.retryQuiz ? 'Practice retry' : 'Knowledge check'} · {i - 1} of 2
                    </div>
                    <h1>{mc.prompt}</h1>
                    <p>
                      {s.retryQuiz
                        ? 'Practice retry — your first answer is already saved.'
                        : 'Choose the best answer.'}
                    </p>
                    <Options list={mc.options} selected={selected} select={select} />
                    <div className="actions">
                      <button type="button" disabled={!!busy} onClick={() => next(i + 1)}>
                        {s.retryQuiz ? 'Move on' : 'Skip question'}
                      </button>
                      <button
                        type="button"
                        className="primary"
                        disabled={selected === undefined || !!busy}
                        onClick={checkQuiz}
                      >
                        Check answer
                        <ArrowRight />
                      </button>
                    </div>
                  </div>
                )}
                {d && (
                  <div className="sidebar-body">
                    <div className="eyebrow">
                      Discussion · {probing ? 'Follow-up' : i - 3 + ' of 2'}
                    </div>
                    <h1>{probing ? 'A closer look' : d.title}</h1>
                    <p>{probing ? s.follow : d.prompt}</p>
                    {!probing && <div className="context">{d.detail}</div>}
                    {format === 'editor' && (
                      <details>
                        <summary>Your Two Sum submission</summary>
                        <pre>{s.attempts[0].at(-1)?.code ?? 'No code submitted.'}</pre>
                      </details>
                    )}
                    <div className="between">
                      <h4>Your answer</h4>
                      <Dictate
                        key={String(probing)}
                        onText={(text) =>
                          patch({ speakingDraft: (s.speakingDraft + ' ' + text).trim() })
                        }
                        onError={warn}
                      />
                    </div>
                    <textarea
                      placeholder="Speak or type your explanation…"
                      maxLength={4000}
                      value={s.speakingDraft}
                      disabled={!!busy}
                      onChange={(e) => patch({ speakingDraft: e.target.value })}
                    />
                    <div className="actions">
                      <button type="button" disabled={!!busy} onClick={() => respond(true)}>
                        Skip
                      </button>
                      <button
                        type="button"
                        className="primary"
                        disabled={!!busy || !s.speakingDraft.trim()}
                        onClick={() => respond()}
                      >
                        {busy ? 'Preparing…' : i === 5 ? 'Finish interview' : 'Send answer'}
                        <ArrowRight />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Floating Video-Call Control Dock */}
      <footer className="call-dock-wrap">
        <div className="call-dock" role="toolbar" aria-label="Call controls">
          {liveOrConnecting ? (
            <button
              type="button"
              className={
                'dock-btn' +
                (live.micOn ? (live.userSpeaking ? ' mic-hot' : ' mic-live') : ' muted')
              }
              title={live.micOn ? 'Mute microphone' : 'Unmute microphone'}
              aria-label={live.micOn ? 'Mute microphone' : 'Unmute microphone'}
              aria-pressed={live.micOn}
              onClick={() => void live.toggleMic()}
            >
              {live.micOn ? <Mic /> : <MicOff />}
              <span>{live.micOn ? 'Mic on' : 'Mic muted'}</span>
            </button>
          ) : (
            <Dictate
              variant="dock"
              onText={(spoken) => {
                if (d && panel === 'task') {
                  patch({ speakingDraft: (s.speakingDraft + ' ' + spoken).trim() })
                } else {
                  void chat(spoken)
                }
              }}
              onError={warn}
            />
          )}
          <button
            type="button"
            className={'dock-btn' + (!s.voice ? ' muted' : '')}
            title={s.voice ? 'Mute Maya' : 'Unmute Maya'}
            aria-label={s.voice ? 'Mute Maya' : 'Unmute Maya'}
            aria-pressed={s.voice}
            onClick={() => patch({ voice: !s.voice })}
          >
            {s.voice ? <Volume2 /> : <VolumeX />}
            <span>{s.voice ? 'Voice on' : 'Muted'}</span>
          </button>
          <button
            type="button"
            className={'dock-btn' + (screen.sharing ? ' active' : '')}
            title={screen.sharing ? 'Stop sharing screen' : 'Share screen'}
            aria-label={screen.sharing ? 'Stop sharing screen' : 'Share screen'}
            aria-pressed={screen.sharing}
            onClick={() => {
              if (screen.sharing) screen.stop()
              else void screen.start()
            }}
          >
            <MonitorUp />
            <span>{screen.sharing ? 'Stop share' : 'Share screen'}</span>
          </button>
          <button
            type="button"
            className={'dock-btn' + (panel === 'task' ? ' active' : '')}
            title="Toggle task sidebar"
            aria-label="Tasks"
            aria-pressed={panel === 'task'}
            onClick={() => {
              if (panel === 'task') {
                expand(false)
                setPanel(null)
              } else {
                openTaskSidebar()
              }
            }}
          >
            <ClipboardList />
            <span>Tasks</span>
            {unreadTask && panel !== 'task' && <i className="dock-badge" aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={'dock-btn' + (panel === 'chat' ? ' active' : '')}
            title="Toggle chat sidebar"
            aria-label="Chat"
            aria-pressed={panel === 'chat'}
            onClick={() => {
              expand(false)
              setPanel(panel === 'chat' ? null : 'chat')
            }}
          >
            <MessagesSquare />
            <span>Chat</span>
          </button>
          <span className="dock-sep" aria-hidden="true" />
          <button
            type="button"
            className="dock-btn dock-end"
            disabled={!!busy}
            title="End interview"
            aria-label="End interview"
            onClick={() => open('end')}
          >
            <PhoneOff />
            <span>End</span>
          </button>
        </div>
      </footer>

      {/* Document PiP Companion Portal */}
      {screen.companion &&
        createPortal(
          <div className="pip">
            <div className="host">
              <img src={location.origin + '/maya.png'} alt="Maya" />
              <img className="blink" src={location.origin + '/blink.png'} alt="" />
              <div className="caption">
                <i />
                Maya <span>AI Interviewer</span>
              </div>
            </div>
            <div className="between">
              <h3>{currentTaskTitle}</h3>
              <button type="button" className="end" onClick={screen.stop}>
                Stop sharing
              </button>
            </div>
            <p>{screen.last || mayaCaption}</p>
            <div className="between">
              <small>
                {screen.pending ? 'Reviewing…' : screen.auto ? 'Auto-watch on' : 'Sharing screen'}
              </small>
              {screen.auto ? (
                <button type="button" className="secondary" onClick={screen.pauseAuto}>
                  Pause
                </button>
              ) : (
                ai && (
                  <button
                    type="button"
                    className="primary"
                    disabled={screen.pending}
                    onClick={() => void screen.inspect()}
                  >
                    Ask Maya to look
                  </button>
                )
              )}
            </div>
          </div>,
          screen.companion.document.body,
        )}

      {/* Modals */}
      {modal === 'info' && (
        <SettingsModal
          configured={configured}
          serverConfigured={serverConfigured}
          userKey={userKey}
          keyInput={keyInput}
          setKeyInput={setKeyInput}
          consent={s.consent}
          liveStatus={live.status}
          onToggleConsent={() => {
            const nextConsent = !s.consent
            patch({ consent: nextConsent })
            if (!nextConsent) live.disconnect()
            offline(false)
          }}
          onReconnectLive={() => startLiveCall(true, s.voice)}
          onSaveKey={(k) => {
            const clean = k.trim()
            setApiKey(clean)
            setUserKeyState(clean)
            setKeyInput(clean)
            if (clean) patch({ consent: true })
            offline(false)
            setCooldown(0)
          }}
          close={() => open('')}
        />
      )}
      {modal === 'warm' && (
        <Modal title="Quick warm-up" close={() => open('')}>
          <p>{warm.prompt}</p>
          <Options list={warm.options} selected={practiceChoice} select={pickPractice} />
          <div className="actions">
            <button type="button" onClick={() => open('')}>
              Go back
            </button>
            <button
              type="button"
              className="primary"
              disabled={practiceChoice === undefined}
              onClick={answerWarm}
            >
              Check answer
            </button>
          </div>
        </Modal>
      )}
      {modal === 'warmDone' && (
        <Modal
          title={s.warm[i] === warm.answer ? 'That’s right!' : 'Let’s walk through it'}
          close={() => open('')}
        >
          <p>{warm.why}</p>
          <button type="button" className="primary" onClick={() => open('')}>
            <ArrowLeft />
            Back to {i < 2 ? question(i) : 'the question'}
          </button>
        </Modal>
      )}
      {modal === 'retry' && (
        <Modal title="Try a smaller step" close={() => open('')}>
          <p>
            {result?.error || result?.passed + ' of 7 tests passed.'} Your draft is saved. Try a quick
            warm-up or keep coding.
          </p>
          <div className="actions">
            <button type="button" onClick={() => next(i + 1)}>
              Move on
            </button>
            <button type="button" className="secondary" onClick={() => open('')}>
              Keep coding
            </button>
            <button type="button" className="primary" onClick={warmup}>
              Try a warm-up
            </button>
          </div>
        </Modal>
      )}
      {t && modal === 'passed' && (
        <Modal title="All 7 tests passed" close={() => open('')}>
          <p>Your {t.title} solution passed every test case.</p>
          <button type="button" className="primary" onClick={() => next(i + 1)}>
            {i === 0 ? 'Next problem' : 'Knowledge check'}
            <ArrowRight />
          </button>
        </Modal>
      )}
      {modal === 'quizRetry' && (
        <Modal title="Try a quick warm-up" close={() => open('')}>
          <p>Your first answer is saved. Try a smaller example, then revisit this question.</p>
          <div className="actions">
            <button type="button" onClick={() => next(i + 1)}>
              Move on
            </button>
            <button type="button" className="primary" onClick={warmup}>
              Try a warm-up
            </button>
          </div>
        </Modal>
      )}
      {modal === 'quizDone' && (
        <Modal
          title={(selected ?? s.answers[i - 2]) === mc.answer ? 'That’s right!' : 'Here’s the idea'}
          close={() => next(i + 1)}
        >
          <p>{mc.why}</p>
          <button type="button" className="primary" onClick={() => next(i + 1)}>
            Continue
            <ArrowRight />
          </button>
        </Modal>
      )}
      {modal === 'reset' && (
        <Modal title="Reset this code?" close={() => open('')}>
          <p>Replace your current {lang} draft with the starter code?</p>
          <div className="actions">
            <button type="button" onClick={() => open('')}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                edit(starter(i, lang))
                reset(resetKey + 1)
                open('')
              }}
            >
              Reset code
            </button>
          </div>
        </Modal>
      )}
      {modal === 'end' && (
        <Modal title="End interview?" close={() => open('')}>
          <p>Unanswered questions will be marked incomplete and your review will open.</p>
          <div className="actions">
            <button type="button" onClick={() => open('')}>
              Keep going
            </button>
            <button type="button" className="end" onClick={() => finish()}>
              End and review
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SettingsModal({
  configured,
  serverConfigured,
  userKey,
  keyInput,
  setKeyInput,
  consent,
  liveStatus,
  onToggleConsent,
  onReconnectLive,
  onSaveKey,
  close,
}: {
  configured: boolean
  serverConfigured: boolean
  userKey: string
  keyInput: string
  setKeyInput: (v: string) => void
  consent: boolean
  liveStatus: string
  onToggleConsent: () => void
  onReconnectLive: () => void
  onSaveKey: (k: string) => void
  close: () => void
}) {
  return (
    <Modal title="Gemini & call settings" close={close}>
      <p>
        Paste your own free key from{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
          Google AI Studio <ExternalLink />
        </a>{' '}
        (saved in this tab only).
      </p>
      <form
        className="modal-keyform"
        onSubmit={(e) => {
          e.preventDefault()
          onSaveKey(keyInput)
        }}
      >
        <input
          type="password"
          aria-label="Gemini API key"
          placeholder="AIza…"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
        />
        <button type="submit" className="primary">
          Save key
        </button>
        {userKey && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onSaveKey('')
            }}
          >
            Clear
          </button>
        )}
      </form>
      <ModelPicker keyTrigger={userKey} enabled={configured} />
      {configured && (
        <div className="actions">
          {consent && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                onReconnectLive()
                close()
              }}
            >
              <Radio />
              {liveStatus === 'live' ? 'Reconnect with selected model' : 'Start live voice'}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onToggleConsent()
              close()
            }}
          >
            {consent ? 'Switch to local practice' : 'Enable Gemini'}
          </button>
        </div>
      )}
      {serverConfigured && !userKey && (
        <small>Using local server key. Adding your own key overrides it for this tab.</small>
      )}
    </Modal>
  )
}

function Options({
  list,
  selected,
  select,
}: {
  list: string[]
  selected?: number
  select: (n: number) => void
}) {
  return (
    <div className="options">
      {list.map((text, n) => (
        <button key={n} type="button" aria-pressed={selected === n} onClick={() => select(n)}>
          <b>{String.fromCharCode(65 + n)}</b>
          <span>{text}</span>
        </button>
      ))}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <Platform room={(plan, back) => <App plan={plan} back={back} />} />,
)
