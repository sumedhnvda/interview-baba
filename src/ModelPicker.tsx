import { useEffect, useState } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import {
  fetchAvailableModels,
  getLiveModel,
  getTextModel,
  setLiveModel,
  setTextModel,
  type ModelCatalog,
} from './api'
import { Select } from './Select'

export function ModelPicker({
  keyTrigger,
  enabled,
  onChange,
}: {
  keyTrigger: string
  enabled: boolean
  onChange?: (liveModel: string, textModel: string) => void
}) {
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [live, setLive] = useState(getLiveModel)
  const [text, setText] = useState(getTextModel)

  async function load(overrideKey?: string, refresh = false) {
    setLoading(true)
    setErr('')
    try {
      const data = await fetchAvailableModels(overrideKey, refresh)
      setCatalog(data)
      const nextLive =
        live && data.live.some((m) => m.id === live) ? live : data.defaultLive
      const nextText =
        text && data.text.some((m) => m.id === text) ? text : data.defaultText
      setLive(nextLive)
      setText(nextText)
      setLiveModel(nextLive)
      setTextModel(nextText)
      onChange?.(nextLive, nextText)
    } catch (e) {
      setCatalog(null)
      setErr(e instanceof Error ? e.message : 'Could not load models for this key.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!enabled) return
    void load(keyTrigger || undefined)
  }, [enabled, keyTrigger])

  if (!enabled) return null

  return (
    <div className="model-picker">
      <div className="between model-picker-head">
        <span>Available models &amp; estimated pricing</span>
        <button
          type="button"
          className="model-refresh"
          disabled={loading}
          onClick={() => void load(keyTrigger || undefined, true)}
        >
          {loading ? <LoaderCircle className="spin" /> : <RefreshCw />}
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {err && (
        <p className="notice" role="alert">
          {err}
        </p>
      )}

      {catalog && (
        <div className="model-grid">
          {catalog.live.length > 0 && (
            <div className="model-field">
              <label htmlFor="live-model-select">Live voice model</label>
              <Select
                id="live-model-select"
                ariaLabel="Live voice model"
                value={live || catalog.defaultLive}
                options={catalog.live.map((m) => ({
                  value: m.id,
                  label: m.label,
                  hint: `${m.tier} · ${m.price}`,
                }))}
                onChange={(val) => {
                  setLive(val)
                  setLiveModel(val)
                  onChange?.(val, text || catalog.defaultText)
                }}
              />
              {catalog.live.find((m) => m.id === (live || catalog.defaultLive)) && (
                <small>
                  {catalog.live.find((m) => m.id === (live || catalog.defaultLive))!.price}
                </small>
              )}
            </div>
          )}

          {catalog.text.length > 0 && (
            <div className="model-field">
              <label htmlFor="text-model-select">Planning &amp; coaching model</label>
              <Select
                id="text-model-select"
                ariaLabel="Planning and coaching model"
                value={text || catalog.defaultText}
                options={catalog.text.map((m) => ({
                  value: m.id,
                  label: m.label,
                  hint: `${m.tier} · ${m.price}`,
                }))}
                onChange={(val) => {
                  setText(val)
                  setTextModel(val)
                  onChange?.(live || catalog.defaultLive, val)
                }}
              />
              {catalog.text.find((m) => m.id === (text || catalog.defaultText)) && (
                <small>
                  {catalog.text.find((m) => m.id === (text || catalog.defaultText))!.price}
                </small>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
