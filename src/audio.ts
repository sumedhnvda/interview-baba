export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
  }
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToInt16(b64: string): Int16Array {
  if (!b64) return new Int16Array(0)
  let bytes: Uint8Array
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64')
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  } else {
    const bin = atob(b64)
    bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  }
  const len = Math.floor(bytes.byteLength / 2)
  const out = new Int16Array(len)
  const view = new DataView(bytes.buffer, bytes.byteOffset, len * 2)
  for (let i = 0; i < len; i++) out[i] = view.getInt16(i * 2, true)
  return out
}

export function downsampleTo16k(input: Float32Array, inputRate: number): Int16Array {
  if (!input.length || !Number.isFinite(inputRate) || inputRate <= 0) {
    return new Int16Array(0)
  }
  const targetRate = 16000
  if (inputRate === targetRate) {
    const out = new Int16Array(input.length)
    for (let i = 0; i < input.length; i++) {
      const raw = input[i]
      const s = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff)
    }
    return out
  }
  const ratio = inputRate / targetRate
  const newLen = Math.max(1, Math.round(input.length / ratio))
  const out = new Int16Array(newLen)
  for (let i = 0; i < newLen; i++) {
    const pos = i * ratio
    const idx = Math.min(Math.floor(pos), input.length - 1)
    const frac = pos - idx
    const rawA = input[idx]
    const rawB = input[Math.min(idx + 1, input.length - 1)]
    const a = Number.isFinite(rawA) ? rawA : 0
    const b = Number.isFinite(rawB) ? rawB : a
    const sample = Math.max(-1, Math.min(1, a + (b - a) * frac))
    out[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff)
  }
  return out
}

export function int16ToFloat32(pcm: Int16Array): Float32Array {
  const out = new Float32Array(pcm.length)
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768
  return out
}
