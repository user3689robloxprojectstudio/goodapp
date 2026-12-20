import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Code2, RefreshCw, Search } from 'lucide-react'
import { PageFrame } from './pages'
import { supabase } from './supabase'

type Executor = {
  id: string
  title: string
  version: string | null
  updatedDate: string | null
  platform: string | null
  cost: string | null
  free: boolean | null
  detected: boolean | null
  updateStatus: boolean | null
  website: string | null
}

function safeWebsite(value: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export function ExecutorsPage() {
  const [executors, setExecutors] = useState<Executor[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const client = supabase
    if (!client) {
      setLoading(false)
      setError('Connect Supabase to load executor statuses.')
      return
    }
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const { data, error: requestError } = await client.functions.invoke<{ executors: Executor[] }>('weao-executors', { method: 'GET' })
        if (!active) return
        if (requestError) {
          let message = requestError.message
          if (requestError.context instanceof Response) {
            const response = requestError.context
            try {
              const body: unknown = await response.clone().json()
              if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
                message = body.error
              } else {
                message = `${message} (HTTP ${response.status})`
              }
            } catch {
              message = `${message} (HTTP ${response.status})`
            }
          }
          if (active) setError(`Could not load WEAO statuses: ${message}`)
          return
        }
        if (!data || !Array.isArray(data.executors)) {
          setError('WEAO returned an unexpected response.')
          return
        }
        setExecutors(data.executors)
      } catch (requestError) {
        if (active) setError(`Could not load WEAO statuses: ${requestError instanceof Error ? requestError.message : 'Network request failed.'}`)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [refresh])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return executors.filter((executor) =>
      executor.title.toLowerCase().includes(query) || (executor.platform ?? '').toLowerCase().includes(query))
  }, [executors, search])

  return (
    <PageFrame current="executors">
      <section className="executor-directory">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        <div className="admin-page-heading">
          <div>
            <span className="standalone-eyebrow"><Code2 size={14} /> WEAO STATUS DIRECTORY</span>
            <h1>Executors</h1>
            <p>Browse executor information and statuses reported by WEAO.</p>
          </div>
          <button className="page-secondary-button" type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        <p className="executor-disclaimer">Data from <a href="https://weao.xyz/" target="_blank" rel="noopener noreferrer">WEAO <ArrowUpRight size={12} /></a>. Statuses are third-party reports, not a guarantee of safety or compatibility. External sites and downloads are not verified by us.</p>
        <label className="creator-search">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search executors or platforms..." aria-label="Search executors or platforms" />
        </label>
        {loading ? <div className="page-loading">Loading WEAO statuses…</div>
          : error ? <div className="page-notice page-notice-error" role="alert">{error}</div>
            : filtered.length ? <>
              <p className="executor-results">Showing {filtered.length} of {executors.length} executors</p>
              <div className="executor-directory-grid">
                {filtered.map((executor) => {
                  const website = safeWebsite(executor.website)
                  return <article className="executor-directory-card" key={executor.id}>
                    <div className="executor-directory-card-heading">
                      <span className="executor-directory-icon"><Code2 size={19} /></span>
                      <div><h2>{executor.title}</h2><span>{executor.platform ?? 'Platform unknown'}</span></div>
                    </div>
                    <div className="executor-statuses">
                      <span className={executor.updateStatus === true ? 'executor-status-good' : 'executor-status-neutral'}>
                        {executor.updateStatus === true ? 'Reported updated' : executor.updateStatus === false ? 'Reported outdated' : 'Update status unknown'}
                      </span>
                      <span className={executor.detected === true ? 'executor-status-warning' : 'executor-status-neutral'}>
                        {executor.detected === true ? 'Reported detected' : executor.detected === false ? 'Reported not detected' : 'Detection unknown'}
                      </span>
                    </div>
                    <dl>
                      <div><dt>Version</dt><dd>{executor.version ?? 'Unknown'}</dd></div>
                      <div><dt>Price</dt><dd>{executor.cost ?? (executor.free === true ? 'Free' : executor.free === false ? 'Paid' : 'Unknown')}</dd></div>
                      <div><dt>Last updated</dt><dd>{executor.updatedDate ?? 'Unknown'}</dd></div>
                    </dl>
                    {website && <a className="executor-website" href={website} target="_blank" rel="noopener noreferrer">Visit website <ArrowUpRight size={13} /></a>}
                  </article>
                })}
              </div>
            </> : <div className="profile-empty">{executors.length ? 'No executors match your search.' : 'WEAO returned no executors.'}</div>}
      </section>
    </PageFrame>
  )
}
