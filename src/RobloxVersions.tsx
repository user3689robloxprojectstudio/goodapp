import { useEffect, useState } from 'react'
import { supabase } from './supabase'

type Versions = { Windows: string | null; Mac: string | null; Android: string | null; iOS: string | null }
const cacheKey = 'weao-roblox-versions'
const cacheDuration = 5 * 60 * 1000
let pendingRequest: Promise<Versions> | null = null

function isVersions(value: unknown): value is Versions {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return ['Windows', 'Mac', 'Android', 'iOS'].every((key) => data[key] === null || typeof data[key] === 'string') &&
    ['Windows', 'Mac', 'Android', 'iOS'].some((key) => typeof data[key] === 'string' && data[key].trim())
}

function readCache(): Versions | null {
  try {
    const raw = sessionStorage.getItem(cacheKey)
    if (!raw) return null
    const cached: unknown = JSON.parse(raw)
    if (!cached || typeof cached !== 'object') return null
    const entry = cached as Record<string, unknown>
    return typeof entry.expiresAt === 'number' && entry.expiresAt > Date.now() && isVersions(entry.versions)
      ? entry.versions : null
  } catch (error) {
    console.warn('Could not read cached Roblox versions:', error)
    return null
  }
}

async function loadVersions(): Promise<Versions> {
  const cached = readCache()
  if (cached) return cached
  if (pendingRequest) return pendingRequest
  const client = supabase
  if (!client) throw new Error('Supabase is not configured.')

  pendingRequest = (async () => {
    const { data, error } = await client.functions.invoke<{ versions: unknown }>('weao-versions', { method: 'GET' })
    if (error) {
      if (error.context instanceof Response) {
        const response = error.context
        let body: unknown
        try {
          body = await response.clone().json()
        } catch {
          throw new Error(`${error.message} (HTTP ${response.status})`)
        }
        if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
          throw new Error(body.error)
        }
        throw new Error(`${error.message} (HTTP ${response.status})`)
      }
      throw new Error(error.message)
    }
    if (!isVersions(data?.versions)) throw new Error('WEAO returned an unexpected version response.')
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ versions: data.versions, expiresAt: Date.now() + cacheDuration }))
    } catch (cacheError) {
      console.warn('Could not cache Roblox versions:', cacheError)
    }
    return data.versions
  })()

  try {
    return await pendingRequest
  } finally {
    pendingRequest = null
  }
}

export default function RobloxVersions() {
  const [versions, setVersions] = useState<Versions | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    const update = async () => {
      try {
        const result = await loadVersions()
        if (active) {
          setVersions(result)
          setError('')
        }
      } catch (loadError) {
        if (active) {
          setVersions(null)
          setError(loadError instanceof Error ? loadError.message : 'Version request failed.')
        }
      }
    }
    void update()
    const timer = window.setInterval(() => void update(), cacheDuration)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [retry])

  return <div className="roblox-versions" aria-live="polite">
    <span className="roblox-versions-label"><span className="online-dot" /> ROBLOX VERSIONS</span>
    {error ? <span className="roblox-versions-error">Unavailable: {error} <button type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></span>
      : versions ? (Object.entries(versions) as [keyof Versions, string | null][]).filter(([, value]) => value).map(([platform, value]) => <span className="roblox-version" key={platform}><b>{platform}</b> {value}</span>)
        : <span>Loading…</span>}
    <a href="https://weao.xyz/" target="_blank" rel="noopener noreferrer">Source: WEAO</a>
  </div>
}
