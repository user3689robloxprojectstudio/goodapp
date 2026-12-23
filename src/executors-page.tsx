import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Code2, RefreshCw, Search } from 'lucide-react'
import { PageFrame } from './pages'
import RobloxVersions from './RobloxVersions'
import { supabase } from './supabase'
import { SphereExecutorPage } from './sphere-executor-page'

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
  discord?: string | null
  purchase?: string | null
  description?: string | null
  robloxVersion?: string | null
  uncPercentage?: number | null
  suncPercentage?: number | null
  decompiler?: boolean | null
  multiInject?: boolean | null
  keySystem?: boolean | null
}

function safeWebsite(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function useWeaoExecutors(enabled = true) {
  const [executors, setExecutors] = useState<Executor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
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
  }, [enabled, refresh])

  return { executors, loading, error, refresh: () => setRefresh((value) => value + 1) }
}

function ExecutorStatuses({ executor }: { executor: Executor }) {
  return <div className="executor-statuses">
    <span className={executor.updateStatus === true ? 'executor-status-good' : 'executor-status-neutral'}>
      {executor.updateStatus === true ? 'Reported updated' : executor.updateStatus === false ? 'Reported outdated' : 'Update status unknown'}
    </span>
    <span className={executor.detected === true ? 'executor-status-warning' : 'executor-status-neutral'}>
      {executor.detected === true ? 'Reported detected' : executor.detected === false ? 'Reported not detected' : 'Detection unknown'}
    </span>
  </div>
}

function ExecutorDisclaimer() {
  return <p className="executor-disclaimer">Data from <a href="https://weao.xyz/" target="_blank" rel="noopener noreferrer">WEAO <ArrowUpRight size={12} /></a>. Statuses are third-party reports, not a guarantee of safety or compatibility. External sites and downloads are not verified by us.</p>
}

export function ExecutorsPage() {
  const { executors, loading, error, refresh } = useWeaoExecutors()
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return executors.filter((executor) =>
      executor.title.toLowerCase().includes(query) || (executor.platform ?? '').toLowerCase().includes(query))
  }, [executors, search])

  return (
    <PageFrame current="executors" headerContent={<RobloxVersions />}>
      <section className="executor-directory">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        <a className="executor-own-link" href="/executor">
          <img src="/assets/sphere%20executor%20icon.png" alt="" width="42" height="42" />
          <span><strong>Meet Sphere, our executor.</strong><small>Coming soon — a Python interface powered by WeAreDevsAPI.</small></span>
          <ArrowUpRight size={19} />
        </a>
        <div className="admin-page-heading">
          <div>
            <span className="standalone-eyebrow"><Code2 size={14} /> WEAO STATUS DIRECTORY</span>
            <h1>Executors</h1>
            <p>Browse executor information and statuses reported by WEAO.</p>
          </div>
          <button className="page-secondary-button" type="button" disabled={loading} onClick={refresh}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        <ExecutorDisclaimer />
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
                    <ExecutorStatuses executor={executor} />
                    <dl>
                      <div><dt>Version</dt><dd>{executor.version ?? 'Unknown'}</dd></div>
                      <div><dt>Price</dt><dd>{executor.cost ?? (executor.free === true ? 'Free' : executor.free === false ? 'Paid' : 'Unknown')}</dd></div>
                      <div><dt>Last updated</dt><dd>{executor.updatedDate ?? 'Unknown'}</dd></div>
                    </dl>
                    <div className="executor-card-links">
                      <a className="executor-website" href={`/executor?id=${encodeURIComponent(executor.id)}`}>View details <ArrowUpRight size={13} /></a>
                      {website && <a className="executor-website" href={website} target="_blank" rel="noopener noreferrer">Visit website <ArrowUpRight size={13} /></a>}
                    </div>
                  </article>
                })}
              </div>
            </> : <div className="profile-empty">{executors.length ? 'No executors match your search.' : 'WEAO returned no executors.'}</div>}
      </section>
    </PageFrame>
  )
}

function featureValue(value: boolean | null | undefined) {
  return value === true ? 'Yes' : value === false ? 'No' : 'Unknown'
}

export function ExecutorDetailPage() {
  const id = new URLSearchParams(window.location.search).get('id')
  const { executors, loading, error, refresh } = useWeaoExecutors(Boolean(id))

  useEffect(() => {
    if (!id) return
    document.title = 'Executor details — ScriptsForExe.net'
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (description) description.content = 'View executor details reported by WEAO on ScriptsForExe.net.'
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (icon) {
      icon.type = 'image/svg+xml'
      icon.href = '/assets/brand-icon.svg'
    }
  }, [id])

  if (!id) return <SphereExecutorPage />

  const executor = executors.find((item) => item.id === id)
  const links = executor ? [
    { label: 'Website', url: safeWebsite(executor.website) },
    { label: 'Discord', url: safeWebsite(executor.discord) },
    { label: 'Purchase', url: safeWebsite(executor.purchase) },
  ].filter((link): link is { label: string; url: string } => link.url !== null) : []

  return (
    <PageFrame current="executors">
      <section className="executor-directory">
        <a className="back-link" href="/executors"><ArrowLeft size={15} /> Back to executors</a>
        {loading ? <div className="page-loading">Loading executor details…</div>
          : error ? <><div className="page-notice page-notice-error" role="alert">{error}</div><button className="page-secondary-button" type="button" onClick={refresh}><RefreshCw size={14} /> Try again</button></>
            : !executor ? <div className="profile-empty">{id ? 'This executor is not available in the WEAO directory.' : 'This executor link is missing its ID.'}</div>
              : <>
                <div className="admin-page-heading">
                  <div><span className="standalone-eyebrow"><Code2 size={14} /> WEAO EXECUTOR DETAILS</span><h1>{executor.title}</h1><p>{executor.platform ?? 'Platform unknown'}</p></div>
                </div>
                <ExecutorDisclaimer />
                <div className="executor-detail-grid">
                  <div className="executor-detail-main">
                    <section className="executor-detail-panel">
                      <h2>About {executor.title}</h2>
                      <p className="executor-description">{executor.description ?? 'WEAO has not provided a description for this executor.'}</p>
                    </section>
                    <section className="executor-detail-panel">
                      <h2>Features reported by WEAO</h2>
                      <dl className="executor-details">
                        <div><dt>UNC</dt><dd>{executor.uncPercentage != null ? `${executor.uncPercentage}%` : 'Unknown'}</dd></div>
                        <div><dt>sUNC</dt><dd>{executor.suncPercentage != null ? `${executor.suncPercentage}%` : 'Unknown'}</dd></div>
                        <div><dt>Decompiler</dt><dd>{featureValue(executor.decompiler)}</dd></div>
                        <div><dt>Multi-instance</dt><dd>{featureValue(executor.multiInject)}</dd></div>
                        <div><dt>Key system</dt><dd>{featureValue(executor.keySystem)}</dd></div>
                      </dl>
                    </section>
                  </div>
                  <aside className="executor-detail-main">
                    <section className="executor-detail-panel">
                      <h2>Status and details</h2>
                      <ExecutorStatuses executor={executor} />
                      <dl className="executor-details">
                        <div><dt>Version</dt><dd>{executor.version ?? 'Unknown'}</dd></div>
                        <div><dt>Roblox version</dt><dd>{executor.robloxVersion ?? 'Unknown'}</dd></div>
                        <div><dt>Price</dt><dd>{executor.cost ?? (executor.free === true ? 'Free' : executor.free === false ? 'Paid' : 'Unknown')}</dd></div>
                        <div><dt>Last updated</dt><dd>{executor.updatedDate ?? 'Unknown'}</dd></div>
                      </dl>
                    </section>
                    <section className="executor-detail-panel">
                      <h2>External links</h2>
                      {links.length ? <div className="executor-detail-links">{links.map((link) => <a className="page-secondary-link" href={link.url} key={link.label} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={14} /></a>)}</div>
                        : <p>No links were provided by WEAO.</p>}
                    </section>
                  </aside>
                </div>
              </>}
      </section>
    </PageFrame>
  )
}
