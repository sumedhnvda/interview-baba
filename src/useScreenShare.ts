import { useEffect, useRef, useState } from 'react'
import { apiHeaders, readApiError } from './api'

export type ScreenShareController = {
  sharing: boolean
  auto: boolean
  pending: boolean
  count: number
  last: string
  notice: string
  companion: Window | null
  canPopOut: boolean
  videoRef: React.RefObject<HTMLVideoElement | null>
  start: () => Promise<void>
  stop: () => void
  inspect: () => Promise<void>
  toggleAuto: () => void
  pauseAuto: () => void
  floatMaya: () => Promise<void>
}

export function useScreenShare({
  taskLabel,
  ai,
  blocked,
  onFeedback,
  onRateLimit,
}: {
  taskLabel: string
  ai: boolean
  blocked: boolean
  onFeedback: (text: string) => void
  onRateLimit?: (seconds: number, message: string) => void
}): ScreenShareController {
  const [sharing, setSharing] = useState(false)
  const [auto, setAuto] = useState(false)
  const [pending, setPending] = useState(false)
  const [count, setCount] = useState(0)
  const [last, setLast] = useState('')
  const [notice, setNotice] = useState('')
  const [companion, setCompanion] = useState<Window | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const requestRef = useRef<AbortController | null>(null)
  const popupRef = useRef<Window | null>(null)
  const activeRef = useRef(false)
  const aliveRef = useRef(true)
  const taskRef = useRef(taskLabel)
  const feedbackRef = useRef(onFeedback)
  const rateLimitRef = useRef(onRateLimit)

  taskRef.current = taskLabel
  feedbackRef.current = onFeedback
  rateLimitRef.current = onRateLimit

  const pip =
    typeof window !== 'undefined'
      ? (
          window as Window & {
            documentPictureInPicture?: {
              requestWindow: (opts: { width: number; height: number }) => Promise<Window>
            }
          }
        ).documentPictureInPicture
      : undefined

  function pauseAuto() {
    activeRef.current = false
    setAuto(false)
    requestRef.current?.abort()
    requestRef.current = null
    setPending(false)
  }

  function stop() {
    pauseAuto()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    popupRef.current?.close()
    popupRef.current = null
    setCompanion(null)
    if (videoRef.current) videoRef.current.srcObject = null
    setSharing(false)
    setNotice('')
  }

  useEffect(() => {
    aliveRef.current = true
    window.addEventListener('pagehide', stop)
    return () => {
      aliveRef.current = false
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [])

  useEffect(() => {
    if (!ai) pauseAuto()
    if (blocked) stop()
  }, [ai, blocked])

  useEffect(() => {
    if (!auto || !ai || !sharing || blocked) return
    let remaining = 9
    const timer = setInterval(() => {
      if (!activeRef.current || requestRef.current) return
      void inspect()
      if (--remaining <= 0) {
        activeRef.current = false
        setAuto(false)
      }
    }, 30000)
    return () => clearInterval(timer)
  }, [auto, ai, sharing, blocked])

  // Keep video element synced whenever stage mounts/updates
  useEffect(() => {
    if (sharing && videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      void videoRef.current.play().catch(() => {})
    }
  }, [sharing])

  async function start() {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setNotice('Screen sharing needs a desktop browser on localhost or HTTPS.')
      return
    }
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({
        audio: false,
        video: { frameRate: { ideal: 5, max: 10 } },
        selfBrowserSurface: 'exclude',
      } as DisplayMediaStreamOptions)
      if (!aliveRef.current) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = media
      media.getVideoTracks()[0].addEventListener('ended', stop, { once: true })
      setSharing(true)
      setNotice('')
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          void videoRef.current.play().catch(() => {})
        }
      })
    } catch {
      stop()
      setNotice('Screen sharing cancelled.')
    }
  }

  async function inspect() {
    const v = videoRef.current
    if (!ai || !streamRef.current || requestRef.current || !v) return
    const track = streamRef.current.getVideoTracks()[0]
    if (!track || track.muted || track.readyState !== 'live' || !v.videoWidth || v.readyState < 2) {
      pauseAuto()
      setNotice('No visible frame yet. Make sure the shared window is open.')
      return
    }
    const ctl = (requestRef.current = new AbortController())
    setPending(true)
    setNotice('')
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 1440 / v.videoWidth, 1050 / v.videoHeight)
      canvas.width = Math.round(v.videoWidth * scale)
      canvas.height = Math.round(v.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/jpeg', 0.78).split(',')[1]
      if (image.length > 1100000) throw Error('Frame too large')
      const r = await fetch('/api/observe', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ image, task: taskRef.current }),
        signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(22000)]),
      })
      if (!r.ok) {
        const info = await readApiError(r, 'Could not review screen right now.')
        if (info.code === 'RATE_LIMIT') {
          pauseAuto()
          rateLimitRef.current?.(info.retryAfter ?? 15, info.error)
          setNotice(info.error)
          return
        }
        throw Error(info.error)
      }
      const data = await r.json()
      if (!ctl.signal.aborted && aliveRef.current) {
        setLast(data.text)
        feedbackRef.current(data.text)
        setCount((n) => n + 1)
      }
    } catch (e) {
      if (!ctl.signal.aborted) {
        setAuto(false)
        activeRef.current = false
        setNotice(e instanceof Error && e.message ? e.message : 'Could not review screen. Try again.')
      }
    } finally {
      if (requestRef.current === ctl) {
        requestRef.current = null
        setPending(false)
      }
    }
  }

  function toggleAuto() {
    if (auto) {
      pauseAuto()
      return
    }
    activeRef.current = true
    setAuto(true)
    void inspect()
  }

  async function floatMaya() {
    if (!pip || !streamRef.current) return
    try {
      const w = await pip.requestWindow({ width: 340, height: 420 })
      if (!streamRef.current || !aliveRef.current) {
        w.close()
        return
      }
      w.document.title = 'Maya · Interview Baba'
      for (const style of document.querySelectorAll('link[rel=stylesheet],style'))
        w.document.head.append(style.cloneNode(true))
      w.document.body.style.margin = '0'
      w.addEventListener(
        'pagehide',
        () => {
          if (popupRef.current === w) {
            popupRef.current = null
            setCompanion(null)
            pauseAuto()
          }
        },
        { once: true },
      )
      popupRef.current = w
      setCompanion(w)
    } catch {
      setNotice('Could not open floating window.')
    }
  }

  return {
    sharing,
    auto,
    pending,
    count,
    last,
    notice,
    companion,
    canPopOut: Boolean(pip),
    videoRef,
    start,
    stop,
    inspect,
    toggleAuto,
    pauseAuto,
    floatMaya,
  }
}
