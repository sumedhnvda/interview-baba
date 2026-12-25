import { GoogleGenAI } from '@google/genai'
import { createHash } from 'node:crypto'
import type { Request } from 'express'

export type ClassifiedError = {
  status: number
  code: 'INVALID_KEY' | 'RATE_LIMIT' | 'UNAVAILABLE'
  error: string
  retryAfter?: number
}

export type ModelOption = {
  id: string
  label: string
  price: string
  tier: string
}

const MODEL_NAME_RE = /^gemini-[a-z0-9]+(?:[._-][a-z0-9]+)*$/i

export function sanitizeModel(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback
  const clean = raw.trim().replace(/^models\//, '')
  if (clean.length < 8 || clean.length > 80 || clean.includes('..')) return fallback
  return MODEL_NAME_RE.test(clean) ? clean : fallback
}

export function resolveModel(req: Request, fallback: string): string {
  return sanitizeModel(req.header('x-gemini-model'), fallback)
}

const API_KEY_RE = /^[\x21-\x7e]{16,200}$/

export function resolveKey(req: Request, fallbackKey?: string): string | undefined {
  const header = req.header('x-gemini-key')?.trim()
  if (header && API_KEY_RE.test(header)) {
    return header
  }
  return fallbackKey
}

export function resolveAI(req: Request, fallback: GoogleGenAI | null): GoogleGenAI | null {
  const header = req.header('x-gemini-key')?.trim()
  if (header && API_KEY_RE.test(header)) {
    return new GoogleGenAI({ apiKey: header, httpOptions: { timeout: 20000 } })
  }
  return fallback
}

function describeLiveModel(id: string): ModelOption {
  if (/^gemini-4-live/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Newest flagship live',
      price: '$0 free tier · est. ~$0.50–$0.90/hr paid',
    }
  }
  if (/^gemini-3\.8-live-extended/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Extended reasoning live',
      price: '$0 free tier · est. ~$0.60–$1.10/hr paid',
    }
  }
  if (/^gemini-3\.8-live/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Fast 3.8 live voice',
      price: '$0 free tier · est. ~$0.40–$0.70/hr paid',
    }
  }
  if (/^gemini-3\.1-flash-live/.test(id)) {
    return {
      id,
      label: id,
      tier: '3.1 Flash live preview',
      price: '$0 free tier · est. ~$0.35–$0.60/hr paid',
    }
  }
  if (/2\.5-flash-native-audio/.test(id)) {
    return {
      id,
      label: id,
      tier: '2.5 Flash native audio',
      price: '$3/1M in · $12/1M out (~$0.40–$0.65/hr paid)',
    }
  }
  return {
    id,
    label: id,
    tier: 'Live audio',
    price: '$0 free tier · paid rate varies',
  }
}

function describeTextModel(id: string): ModelOption {
  if (/flash-lite/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Lowest cost · fastest',
      price: '~$0.10/1M in · $0.40/1M out (~$0.005/hr)',
    }
  }
  if (/^gemini-3\.8-flash/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Recommended · newest Flash',
      price: '$0 free tier · ~$0.01–$0.03/hr paid',
    }
  }
  if (/^gemini-3\.[567]-flash/.test(id)) {
    return {
      id,
      label: id,
      tier: '3-series Flash',
      price: '$0 free tier · ~$0.01–$0.03/hr paid',
    }
  }
  if (/^gemini-2\.5-flash/.test(id)) {
    return {
      id,
      label: id,
      tier: '2.5 Flash',
      price: '$0.30/1M in · $2.50/1M out (~$0.01–$0.02/hr)',
    }
  }
  if (/^gemini-2\.5-pro/.test(id)) {
    return {
      id,
      label: id,
      tier: 'Pro · deeper reasoning',
      price: '$1.25/1M in · $10/1M out (~$0.05–$0.10/hr)',
    }
  }
  return {
    id,
    label: id,
    tier: 'General model',
    price: '$0 free tier · paid rate varies',
  }
}

function modelRank(id: string, isLive: boolean): number {
  const order = isLive
    ? [
        'gemini-4-live',
        'gemini-3.8-live',
        'gemini-3.1-flash-live-preview',
        'gemini-3.8-live-extended-thinking',
        'gemini-2.5-flash-native-audio-latest',
        'gemini-2.5-flash-native-audio-preview-12-2025',
        'gemini-2.5-flash-native-audio-preview-09-2025',
      ]
    : [
        'gemini-3.8-flash',
        'gemini-3.7-flash',
        'gemini-3.6-flash',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.5-pro',
      ]
  const idx = order.indexOf(id)
  return idx >= 0 ? idx : 100
}

type CachedCatalog = {
  expiresAt: number
  value: { live: ModelOption[]; text: ModelOption[]; defaultLive: string; defaultText: string }
}
const modelCache = new Map<string, CachedCatalog>()
const CACHE_TTL_MS = 5 * 60 * 1000

export async function listAvailableModels(apiKey: string, opts?: { refresh?: boolean }) {
  const hash = createHash('sha256').update(apiKey).digest('hex').slice(0, 24)
  const cached = modelCache.get(hash)
  if (!opts?.refresh && cached && cached.expiresAt > Date.now()) {
    return cached.value
  }
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta', httpOptions: { timeout: 12000 } })
  const pager = await ai.models.list()
  const live: ModelOption[] = []
  const text: ModelOption[] = []
  const seenLive = new Set<string>()
  const seenText = new Set<string>()

  for await (const m of pager) {
    const id = (m.name || '').replace(/^models\//, '')
    if (!id.startsWith('gemini-')) continue
    const actions = m.supportedActions ?? []

    if (
      actions.includes('bidiGenerateContent') &&
      !/transcribe|translate|robotics/i.test(id) &&
      !seenLive.has(id)
    ) {
      seenLive.add(id)
      live.push(describeLiveModel(id))
    }

    if (
      actions.includes('generateContent') &&
      !/(image|tts|audio|live|transcribe|translate|robotics|embedding|omni|2\.0|1\.5)/i.test(id) &&
      /(flash|pro)/i.test(id) &&
      !seenText.has(id)
    ) {
      seenText.add(id)
      text.push(describeTextModel(id))
    }
  }

  live.sort((a, b) => modelRank(a.id, true) - modelRank(b.id, true) || a.id.localeCompare(b.id))
  text.sort((a, b) => modelRank(a.id, false) - modelRank(b.id, false) || a.id.localeCompare(b.id))

  const value = {
    live,
    text,
    defaultLive: live[0]?.id ?? 'gemini-4-live',
    defaultText: text[0]?.id ?? 'gemini-3.8-flash',
  }
  if (modelCache.size > 32) modelCache.clear()
  modelCache.set(hash, { expiresAt: Date.now() + CACHE_TTL_MS, value })
  return value
}

export function classifyGeminiError(err: unknown): ClassifiedError {
  const obj = err as { status?: number; code?: number | string; message?: string } | null
  const status = typeof obj?.status === 'number' ? obj.status : 0
  const msg = (obj?.message ?? String(err ?? '')).toLowerCase()

  if (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated')
  ) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      error: 'Gemini rejected that API key. Check your key in Google AI Studio and try again.',
    }
  }

  if (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      retryAfter: 15,
      error: 'Gemini free-tier rate limit reached. Wait 15 seconds and try again.',
    }
  }

  return {
    status: 502,
    code: 'UNAVAILABLE',
    error: 'Could not reach Gemini right now. Check your connection and try again.',
  }
}

export async function withRetry<T>(fn: () => Promise<T>, delayMs = 2000): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    const info = classifyGeminiError(err)
    if (info.code === 'RATE_LIMIT' || info.code === 'UNAVAILABLE') {
      await new Promise((r) => setTimeout(r, delayMs))
      return await fn()
    }
    throw err
  }
}
