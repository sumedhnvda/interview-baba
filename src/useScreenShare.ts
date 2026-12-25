import { useCallback, useEffect, useRef, useState } from 'react'
import { apiHeaders, readApiError } from './api'

export type ScreenShareController = {
  sharing: boolean
  liveVision: boolean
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
  pushLiveFrame: (force?: boolean) => boolean
  toggleAuto: () => void
  pauseAuto: () => void
  floatMaya: () => Promise<void>
}

export function useScreenShare({
  taskLabel,
  ai,
  blocked,
  liveActive = false,
  onSendLiveFrame,
  onLiveShareStart,
  onLiveShareStop,
  onFeedback,
  onRateLimit,
}: {
  taskLabel: string
  ai: boolean
  blocked: boolean
  liveActive?: boolean
  onSendLiveFrame?: (jpegBase64: string) => boolean
  onLiveShareStart?: () => void
  onLiveShareStop?: () => void
  onFeedback: (text: string) => void
  onRateLimit?: (seconds: number, message: string) => void
}): ScreenShareController {
  const [sharing, setSharing] = useState(false)
  const [liveVision, setLiveVision] = useState(false)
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
  const announcedLiveRef = useRef(false)
  const lastFrameHashRef = useRef('')
  const lastFrameSentAtRef = useRef(0)

  const taskRef = useRef(taskLabel)
  const liveActiveRef = useRef(liveActive)
  const sendLiveFrameRef = useRef(onSendLiveFrame)
  const liveStartRef = useRef(onLiveShareStart)
  const liveStopRef = useRef(onLiveShareStop)
  const feedbackRef = useRef(onFeedback)
  const rateLimitRef = useRef(onRateLimit)

  taskRef.current = taskLabel
  liveActiveRef.current = liveActive
  sendLiveFrameRef.current = onSendLiveFrame
  liveStartRef.current = onLiveShareStart
  liveStopRef.current = onLiveShareStop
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

  const captureFrame = useCallback((maxW: number, maxH: number, quality: number) => {
    const v = videoRef.current
    const stream = streamRef.current
    if (!v || !stream) return null
    const track = stream.getVideoTracks()[0]
    if (!track || track.muted || track.readyState !== 'live' || !v.videoWidth || v.readyState < 2) {
      return null
    }
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, maxW / v.videoWidth, maxH / v.videoHeight)
    canvas.width = Math.max(1, Math.round(v.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(v.videoHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
    const image = canvas.toDataURL('image/jpeg', quality).split(',')[1]
    if (!image || image.length > 1100000) return null

    // Lightweight 16x9 brightness fingerprint so unchanged idle screens skip redundant frames
    const tiny = document.createElement('canvas')
    tiny.width = 16
    tiny.height = 9
    const tctx = tiny.getContext('2d')
    let hash = ''
    if (tctx) {
      tctx.drawImage(canvas, 0, 0, 16, 9)
      const data = tctx.getImageData(0, 0, 16, 9).data
      const buckets: number[] = []
      for (let i = 0; i < data.length; i += 16) {
        buckets.push((data[i] + data[i + 1] + data[i + 2]) >> 5)
      }
      hash = buckets.join(',')
    }
    return { image, hash }
  }, [])

  const pushLiveFrame = useCallback(
    (force = false): boolean => {
      if (!liveActiveRef.current || !sendLiveFrameRef.current || !streamRef.current) return false
      const frame = captureFrame(1024, 640, 0.72)
      if (!frame) return false
      const now = Date.now()
      const changed = !frame.hash || frame.hash !== lastFrameHashRef.current
      const stale = now - lastFrameSentAtRef.current >= 10000
      if (!force && !changed && !stale) return false

      const ok = sendLiveFrameRef.current(frame.image)
      if (ok) {
        lastFrameHashRef.current = frame.hash
        lastFrameSentAtRef.current = now
        setLiveVision(true)
        if (!announcedLiveRef.current) {
          announcedLiveRef.current = true
          window.setTimeout(() => {
            if (aliveRef.current && streamRef.current && liveActiveRef.current) {
              liveStartRef.current?.()
            }
          }, 350)
        }
      }
      return ok
    },
    [captureFrame],
  )

  function pauseAuto() {
    activeRef.current = false
    setAuto(false)
    requestRef.current?.abort()
    requestRef.current = null
    setPending(false)
  }

  function stop() {
    const wasLiveVision = announcedLiveRef.current
    pauseAuto()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    popupRef.current?.close()
    popupRef.current = null
    setCompanion(null)
    if (videoRef.current) videoRef.current.srcObject = null
    announcedLiveRef.current = false
    lastFrameHashRef.current = ''
    lastFrameSentAtRef.current = 0
    setLiveVision(false)
    setSharing(false)
    setNotice('')
    if (wasLiveVision && liveActiveRef.current) {
      liveStopRef.current?.()
    }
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

  // Stream live screen frames automatically to Gemini Live whenever sharing + live voice is active!
  useEffect(() => {
    if (!sharing || !liveActive || blocked) {
      setLiveVision(false)
      return
    }
    // Wait briefly for the <video> element to have ready frames, then push immediately
    let attempts = 0
    const boot = setInterval(() => {
      attempts++
      if (pushLiveFrame(true) || attempts >= 20) clearInterval(boot)
    }, 200)
    const loop = setInterval(() => {
      pushLiveFrame(false)
    }, 2500)
    return () => {
      clearInterval(boot)
      clearInterval(loop)
    }
  }, [sharing, liveActive, blocked, pushLiveFrame])

  // Keep video element synced whenever stage mounts/updates
  useEffect(() => {
    if (
      sharing &&
      videoRef.current &&
      streamRef.current &&
      videoRef.current.srcObject !== streamRef.current
    ) {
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
      announcedLiveRef.current = false
      lastFrameHashRef.current = ''
      lastFrameSentAtRef.current = 0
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
    if (!ai || !streamRef.current || requestRef.current) return
    const frame = captureFrame(1440, 1050, 0.78)
    if (!frame) {
      pauseAuto()
      setNotice('No visible frame yet. Make sure the shared window is open.')
      return
    }
    // Also push this fresh frame into Gemini Live so Maya's live visual context is synced
    if (liveActiveRef.current) sendLiveFrameRef.current?.(frame.image)

    const ctl = (requestRef.current = new AbortController())
    setPending(true)
    setNotice('')
    try {
      const r = await fetch('/api/observe', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ image: frame.image, task: taskRef.current }),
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
    liveVision,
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
    pushLiveFrame,
    toggleAuto,
    pauseAuto,
    floatMaya,
  }
}
