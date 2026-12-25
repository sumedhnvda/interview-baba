import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Volume2 } from 'lucide-react'

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null
  const preferred = [
    /google us english/i,
    /google uk english female/i,
    /samantha/i,
    /aria.*natural/i,
    /jenny.*natural/i,
    /ava/i,
    /zira/i,
    /female/i,
  ]
  for (const rx of preferred) {
    const found = voices.find((v) => rx.test(v.name) && /^en/i.test(v.lang))
    if (found) return found
  }
  return voices.find((v) => /^en/i.test(v.lang)) ?? voices[0] ?? null
}

export function useMayaSpeech({
  text,
  messageKey,
  clip,
  enabled,
}: {
  text: string
  messageKey: string
  clip?: number
  enabled: boolean
}) {
  const [speaking, setSpeaking] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const spokenKey = useRef('')

  function stopAll() {
    try {
      window.speechSynthesis?.cancel()
    } catch {}
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    setSpeaking(false)
  }

  function speak(content: string, fallbackClip?: number) {
    stopAll()
    const clean = content.replace(/^Screen feedback ·\s*/i, '').trim()
    if (!clean) return

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    const voices = synth?.getVoices?.() ?? []
    const canSynth = Boolean(synth && typeof SpeechSynthesisUtterance !== 'undefined')

    if (canSynth && voices.length > 0) {
      try {
        const utter = new SpeechSynthesisUtterance(clean)
        const voice = pickVoice(voices)
        if (voice) utter.voice = voice
        utter.lang = voice?.lang || 'en-US'
        utter.rate = 1.03
        utter.pitch = 1.02
        utter.onstart = () => setSpeaking(true)
        utter.onend = () => setSpeaking(false)
        utter.onerror = () => {
          setSpeaking(false)
          if (fallbackClip !== undefined) playClip(fallbackClip)
        }
        synth!.speak(utter)
        return
      } catch {}
    }

    if (fallbackClip !== undefined) {
      playClip(fallbackClip)
      return
    }

    if (canSynth) {
      try {
        const utter = new SpeechSynthesisUtterance(clean)
        utter.lang = 'en-US'
        utter.rate = 1.03
        utter.onstart = () => setSpeaking(true)
        utter.onend = () => setSpeaking(false)
        utter.onerror = () => setSpeaking(false)
        synth!.speak(utter)
      } catch {}
    }
  }

  function playClip(n: number) {
    const a = audioRef.current
    if (!a) return
    a.src = '/voice/' + n + '.mp3'
    a.currentTime = 0
    a.play()
      .then(() => setSpeaking(true))
      .catch(() => setSpeaking(false))
  }

  useEffect(() => {
    // Warm up browser voice list
    try {
      window.speechSynthesis?.getVoices?.()
    } catch {}
    return () => stopAll()
  }, [])

  useEffect(() => {
    if (!enabled) {
      stopAll()
      return
    }
    if (!messageKey || spokenKey.current === messageKey) return
    spokenKey.current = messageKey
    speak(text, clip)
  }, [messageKey, enabled])

  return {
    speaking,
    audioRef,
    replay: () => {
      if (enabled) speak(text, clip)
    },
    stop: stopAll,
    onAudioPlay: () => setSpeaking(true),
    onAudioStop: () => setSpeaking(false),
  }
}

export function MayaTile({
  speaking,
  thinking,
  caption,
  mode = 'stage',
  onReplay,
  voiceOn,
}: {
  speaking: boolean
  thinking?: boolean
  caption?: string
  mode?: 'stage' | 'pip' | 'lobby'
  onReplay?: () => void
  voiceOn?: boolean
}) {
  return (
    <div className={'maya-tile maya-' + mode + (speaking ? ' is-speaking' : '')}>
      <div className="maya-media">
        <img className="maya-photo" src="/maya.png" alt="Maya, AI Interviewer" />
        <img className="blink" src="/blink.png" alt="" />
        <div className="maya-vignette" />
      </div>

      <div className="maya-badge">
        {speaking ? (
          <span className="eq" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <span className={'live-dot' + (thinking ? ' thinking' : '')} aria-hidden="true" />
        )}
        <strong>Maya</strong>
        <span className="maya-role">
          {thinking ? 'Thinking…' : speaking ? 'Speaking' : 'AI Interviewer'}
        </span>
      </div>

      {mode === 'stage' && caption && (
        <div className="maya-caption" role="status" aria-live="polite">
          <p>{caption}</p>
          {voiceOn && onReplay && (
            <button
              type="button"
              className="caption-replay"
              title="Replay Maya's last message"
              aria-label="Replay Maya's last message"
              onClick={onReplay}
            >
              <Volume2 />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Dictate({
  onText,
  onError,
  variant = 'icon',
  label,
}: {
  onText: (v: string) => void
  onError: (s: string) => void
  variant?: 'icon' | 'dock'
  label?: string
}) {
  const [active, setActive] = useState(false)
  const recognition = useRef<any>(null)
  const add = useRef(onText)
  add.current = onText

  useEffect(
    () => () => {
      if (recognition.current) {
        recognition.current.onresult = null
        recognition.current.abort()
      }
    },
    [],
  )

  function toggle() {
    if (active) {
      recognition.current?.stop()
      return
    }
    const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
    if (!Speech) {
      onError('Voice input is unavailable in this browser. Type your reply in Chat instead.')
      return
    }
    try {
      const rec = (recognition.current = new Speech())
      rec.lang = navigator.language.startsWith('en') ? navigator.language : 'en-US'
      rec.interimResults = false
      rec.onresult = (e: any) => {
        const transcript = e.results?.[0]?.[0]?.transcript?.trim()
        if (transcript) add.current(transcript)
      }
      rec.onerror = () => {
        setActive(false)
        onError('Could not capture voice. Check mic access or type in Chat.')
      }
      rec.onend = () => setActive(false)
      rec.start()
      setActive(true)
    } catch {
      onError('Microphone unavailable. Type your reply in Chat.')
    }
  }

  if (variant === 'dock') {
    return (
      <button
        type="button"
        className={'dock-btn' + (active ? ' active-rec' : '')}
        title={active ? 'Stop speaking' : 'Speak to Maya'}
        aria-label={active ? 'Stop speaking' : 'Speak to Maya'}
        aria-pressed={active}
        onClick={toggle}
      >
        {active ? <Square /> : <Mic />}
        <span>{active ? 'Listening…' : label ?? 'Speak'}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      className={'icon' + (active ? ' recording' : '')}
      title={active ? 'Stop dictation' : 'Dictate a message'}
      aria-label={active ? 'Stop dictation' : 'Dictate a message'}
      onClick={toggle}
    >
      {active ? <Square /> : <Mic />}
    </button>
  )
}
