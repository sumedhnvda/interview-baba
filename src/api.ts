const KEY_STORAGE = 'baba.geminiKey'
const LIVE_MODEL_STORAGE = 'baba.liveModel'
const TEXT_MODEL_STORAGE = 'baba.textModel'

export type ModelOption = {
  id: string
  label: string
  price: string
  tier: string
}

export type ModelCatalog = {
  live: ModelOption[]
  text: ModelOption[]
  defaultLive: string
  defaultText: string
}

export function getApiKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function setApiKey(key: string) {
  const clean = key.trim()
  try {
    if (clean) sessionStorage.setItem(KEY_STORAGE, clean)
    else sessionStorage.removeItem(KEY_STORAGE)
  } catch {}
}

export function getLiveModel(): string {
  try {
    return sessionStorage.getItem(LIVE_MODEL_STORAGE)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function setLiveModel(model: string) {
  const clean = model.trim()
  try {
    if (clean) sessionStorage.setItem(LIVE_MODEL_STORAGE, clean)
    else sessionStorage.removeItem(LIVE_MODEL_STORAGE)
  } catch {}
}

export function getTextModel(): string {
  try {
    return sessionStorage.getItem(TEXT_MODEL_STORAGE)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function setTextModel(model: string) {
  const clean = model.trim()
  try {
    if (clean) sessionStorage.setItem(TEXT_MODEL_STORAGE, clean)
    else sessionStorage.removeItem(TEXT_MODEL_STORAGE)
  } catch {}
}

export function apiHeaders(overrideKey?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const key = (overrideKey ?? getApiKey()).trim()
  if (key) headers['X-Gemini-Key'] = key
  const textModel = getTextModel()
  if (textModel) headers['X-Gemini-Model'] = textModel
  return headers
}

export async function fetchAvailableModels(
  overrideKey?: string,
  refresh = false,
): Promise<ModelCatalog> {
  const headers: Record<string, string> = {}
  const key = (overrideKey ?? getApiKey()).trim()
  if (key) headers['X-Gemini-Key'] = key
  const url = refresh ? '/api/models?refresh=1' : '/api/models'
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
  if (!res.ok) {
    const err = await readApiError(res, 'Could not load models for this API key.')
    throw new Error(err.error)
  }
  return (await res.json()) as ModelCatalog
}

export type ApiErrorInfo = {
  error: string
  code?: 'INVALID_KEY' | 'RATE_LIMIT' | 'UNAVAILABLE'
  retryAfter?: number
}

export async function readApiError(res: Response, fallback: string): Promise<ApiErrorInfo> {
  try {
    const body = (await res.json()) as Partial<ApiErrorInfo>
    if (body?.error) {
      return {
        error: body.error,
        code: body.code,
        retryAfter: body.retryAfter,
      }
    }
  } catch {}
  if (res.status === 401) {
    return {
      error: 'Gemini rejected that API key. Check your key and try again.',
      code: 'INVALID_KEY',
    }
  }
  if (res.status === 429) {
    return {
      error: 'Gemini rate limit reached. Wait a moment and try again.',
      code: 'RATE_LIMIT',
      retryAfter: 15,
    }
  }
  return { error: fallback, code: 'UNAVAILABLE' }
}
