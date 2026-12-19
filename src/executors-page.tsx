import { useEffect, useMemo, useState } from 'react'
import { Gamepad2, Radio, Search } from 'lucide-react'
import { PageFrame } from './pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'

type LiveScript = {
  id: string
  title: string
  game_name: string
  game_id: string | null
  game_icon_url: string | null
  live_count: number
}

const LIVE_SESSION_TTL_MS = 90 * 1000
const LIVE_REFRESH_MS = 15 * 1000

export function ExecutorsPage() {
  const [scripts, setScripts] = useState<LiveScript[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')

  useEffect(() => {
    const client = supabase
    if (!client) {
      setLoading(false)
      setError('Connect Supabase to load live executor activity.')
      return
    }

    let active = true
    const load = async () => {
      const cutoff = new Date(Date.now() - LIVE_SESSION_TTL_MS).toISOString()
      const [scriptResult, sessionResult] = await Promise.all([
        client.from('scripts')
          .select('id,title,game_name,game_id,game_icon_url')
          .eq('visibility', 'public')
          .eq('moderation_status', 'active')
          .order('featured', { ascending: false })
          .order('views', { ascending: false })
          .order('title'),
        client.from('script_live_sessions')
          .select('script_id,last_seen_at')
          .gte('last_seen_at', cutoff),
      ])

      if (!active) return
      const failed = scriptResult.error ?? sessionResult.error
      if (failed) {
        setError(explainSupabaseError(failed))
        setLoading(false)
        return
      }

      const counts = new Map<string, number>()
      for (const session of sessionResult.data ?? []) {
        counts.set(session.script_id, (counts.get(session.script_id) ?? 0) + 1)
      }

      setScripts((scriptResult.data ?? []).map((script) => ({
        id: script.id,
        title: script.title,
        game_name: script.game_name,
        game_id: script.game_id,
        game_icon_url: script.game_icon_url,
        live_count: counts.get(script.id) ?? 0,
      })))
      setError('')
      setLoading(false)
    }

    void load()
    const timer = window.setInterval(() => void load(), LIVE_REFRESH_MS)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return scripts
    return scripts.filter((script) =>
      script.title.toLowerCase().includes(normalized) ||
      script.game_name.toLowerCase().includes(normalized))
  }, [query, scripts])

  const totalLive = scripts.reduce((total, script) => total + script.live_count, 0)

  return (
    <PageFrame current="executors">
      <section className="executors-page">
        <header className="executors-heading">
          <div>
            <span className="standalone-eyebrow"><Radio size={13} /> LIVE EXECUTORS</span>
            <h1>Live in executors</h1>
            <p>See which public scripts are currently active and how many executor sessions are running each one.</p>
          </div>
          <div className="executors-total">
            <span>Active now</span>
            <strong>{totalLive.toLocaleString()}</strong>
            <small>Live sessions</small>
          </div>
        </header>

        <div className="executors-toolbar">
          <label>
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search scripts or games"
              aria-label="Search live scripts"
            />
          </label>
          <span><i /> Updates every 15 seconds</span>
        </div>

        {loading ? <div className="page-loading">Loading live executor activity…</div>
          : error ? <div className="page-notice page-notice-error">{error}</div>
            : filtered.length ? <div className="executors-grid">
              {filtered.map((script) => (
                <article className="executor-card" key={script.id}>
                  <div className="executor-card-top">
                    <span className="executor-card-icon">
                      {script.game_icon_url
                        ? <img src={script.game_icon_url} alt="" />
                        : <Gamepad2 size={21} />}
                    </span>
                    <span className={`executor-live ${script.live_count ? 'is-live' : ''}`}>
                      <i /> {script.live_count ? 'Live' : 'No activity'}
                    </span>
                  </div>
                  <a className="executor-card-title" href={`/script?id=${encodeURIComponent(script.id)}`}>{script.title}</a>
                  <p><Gamepad2 size={13} /> {script.game_name}</p>
                  <div className="executor-card-count">
                    <strong>{script.live_count.toLocaleString()}</strong>
                    <span>{script.live_count === 1 ? 'executor session' : 'executor sessions'}</span>
                  </div>
                  <div className="executor-card-foot">
                    <span>{script.game_id ? `Place ID ${script.game_id}` : 'Game place unavailable'}</span>
                    <a href={`/script?id=${encodeURIComponent(script.id)}`}>View script</a>
                  </div>
                </article>
              ))}
            </div>
              : <div className="profile-empty">No scripts match your search.</div>}
      </section>
    </PageFrame>
  )
}
