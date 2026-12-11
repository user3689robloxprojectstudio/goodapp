import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowRight, ArrowUpRight, Bookmark, Check, CircleAlert, ChevronDown, Code2,
  Gamepad2, Heart, LogIn, Menu, Plus, Search, ShieldCheck,
  Sparkles, TrendingUp, Upload, UserRound, X,
} from 'lucide-react'
import { AdminPage, CompletedPage, DashboardPage, LegalPage, LoginPage, PageFrame, ProfilePage, ResetPasswordPage, useIsAdmin } from './pages'
import { CreatorsPage } from './creators-page'
import { BanPage, LockdownPage, WarnPage } from './moderation-pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { TurnstileWidget, turnstileSiteKey } from './Turnstile'

type Script = {
  id: string
  title: string
  game_name: string
  description: string
  category: string
  author: string
  authorVerified: boolean
  authorIsMod: boolean
  views: number
  featured: boolean
  likes: number
  updated: string
  thumbnail_url: string | null
  game_icon_url: string | null
  accent: string
  glyph: string
}

const cardAccents = ['lavender', 'blue', 'orange', 'green', 'pink', 'cyan', 'gold', 'violet']
const cardGlyphs = ['◈', '⌘', '▤', '✳', '✦', '◎', '⬡', '♫']

function niceCount(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k` : String(value)
}

function HomePage({ explore = false }: { explore?: boolean }) {
  const isAdmin = useIsAdmin()
  const [scripts, setScripts] = useState<Script[]>([])
  const [communityStats, setCommunityStats] = useState<{ scripts: number; members: number; weeklyScripts: number } | null>(null)
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('search') ?? '')
  const [activeTab, setActiveTab] = useState('Discover')
  const [modal, setModalState] = useState<'login' | 'signup' | null>(null)
  const [toast, setToast] = useState('')
  const [toastError, setToastError] = useState(false)
  const [session, setSession] = useState<{ id: string; email?: string } | null>(null)
  const [saved, setSaved] = useState<string[]>([])
  const [liked, setLiked] = useState<string[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [authCaptchaToken, setAuthCaptchaToken] = useState<string | null>(null)
  const [authCaptchaKey, setAuthCaptchaKey] = useState(0)
  const [authBusy, setAuthBusy] = useState(false)
  const setModal = (value: 'login' | 'signup' | null) => {
    setModalState(value)
    setAuthCaptchaToken(null)
    setAuthCaptchaKey((key) => key + 1)
  }

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setToastError(true)
        setToast(error.message)
      }
      setSession(data.session ? { id: data.session.user.id, email: data.session.user.email } : null)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ? { id: nextSession.user.id, email: nextSession.user.email } : null)
    })
    supabase.from('scripts').select('id,title,game_name,game_icon_url,featured,description,thumbnail_url,views,created_at,category_id,profiles!scripts_author_id_fkey(username,verified,role),categories(name),script_likes(value)')
      .eq('visibility', 'public').eq('moderation_status', 'active').order('featured', { ascending: false }).order('views', { ascending: false }).order('created_at', { ascending: false }).limit(explore ? 1000 : 50)
      .then(({ data, error }) => {
        if (error) {
          setScripts([])
          setLoadError(explainSupabaseError(error))
          setIsLoading(false)
          setToastError(true)
          setToast(`Could not load scripts: ${explainSupabaseError(error)}`)
          return
        }
        if (data) {
          const mapped = data.map((item, index) => {
            const profile = item.profiles as unknown as { username: string; verified: boolean; role: string } | null
            const cat = item.categories as unknown as { name: string } | null
            const likes = item.script_likes as unknown as { value: number }[] | null
            return {
              id: item.id, title: item.title, game_name: item.game_name, description: item.description,
              category: cat?.name ?? 'Learning', author: profile?.username ?? 'creator', authorVerified: profile?.verified ?? false, authorIsMod: profile?.role === 'admin',
              views: Number(item.views), featured: Boolean(item.featured),
              game_icon_url: item.game_icon_url, likes: likes?.filter((like) => like.value === 1).length ?? 0,
              updated: 'Recently', thumbnail_url: item.thumbnail_url,
              accent: cardAccents[index % cardAccents.length],
              glyph: cardGlyphs[index % cardGlyphs.length],
            }
          })
          setScripts(mapped)
          setLoadError('')
          setIsLoading(false)
        }
      }, (error: Error) => {
        setScripts([])
        setLoadError(explainSupabaseError(error))
        setIsLoading(false)
        notify(`Could not load scripts: ${explainSupabaseError(error)}`, true)
      })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || explore) return
    let active = true
    const loadCommunityStats = async () => {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      const [scriptResult, memberResult, weeklyResult] = await Promise.all([
        client.from('scripts').select('id', { count: 'exact', head: true }).eq('visibility', 'public').eq('moderation_status', 'active'),
        client.from('profiles').select('id', { count: 'exact', head: true }),
        client.from('scripts').select('id', { count: 'exact', head: true }).eq('visibility', 'public').eq('moderation_status', 'active').gte('created_at', weekAgo),
      ])
      if (!active) return
      const error = scriptResult.error ?? memberResult.error ?? weeklyResult.error
      if (error) {
        setToastError(true)
        setToast(`Could not load community statistics: ${explainSupabaseError(error)}`)
        return
      }
      if (scriptResult.count === null || memberResult.count === null || weeklyResult.count === null) {
        setToastError(true)
        setToast('Could not load community statistics: Supabase returned no count.')
        return
      }
      setCommunityStats({ scripts: scriptResult.count, members: memberResult.count, weeklyScripts: weeklyResult.count })
    }
    void loadCommunityStats()
    return () => { active = false }
  }, [explore])

  useEffect(() => {
    if (!supabase || !session) return
    Promise.all([
      supabase.from('script_likes').select('script_id').eq('user_id', session.id).eq('value', 1),
      supabase.from('saved_scripts').select('script_id').eq('user_id', session.id),
    ]).then(([likesResult, savedResult]) => {
      if (likesResult.error) notify(likesResult.error.message, true)
      else setLiked((likesResult.data ?? []).map((item) => item.script_id))
      if (savedResult.error) notify(savedResult.error.message, true)
      else setSaved((savedResult.data ?? []).map((item) => item.script_id))
    })
  }, [session?.id])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    const searchTerm = query.trim().toLowerCase()
    if (!searchTerm) return scripts
    return scripts.filter((script) => `${script.title} ${script.game_name} ${script.description} ${script.author}`.toLowerCase().includes(searchTerm))
  }, [query, scripts])

  const notify = (message: string, isError = false) => {
    setToastError(isError)
    setToast(message)
  }
  const openScript = (script: Script) => window.location.assign(`/script?id=${encodeURIComponent(script.id)}`)
  const searchScripts = () => {
    const search = query.trim()
    if (explore) {
      document.getElementById('scripts')?.scrollIntoView({ behavior: 'smooth' })
      return
    }
    window.location.assign(`/explore${search ? `?search=${encodeURIComponent(search)}` : ''}`)
  }
  const goToScripts = () => {
    if (!explore) {
      window.location.assign('/explore')
      return
    }
    document.getElementById('scripts')?.scrollIntoView({ behavior: 'smooth' })
    setActiveTab('Discover')
    setMobileMenu(false)
  }
  const toggleLike = async (script: Script) => {
    if (!session) return setModal('login')
    if (!supabase) return notify('Add Supabase credentials to enable likes.', true)
    const already = liked.includes(script.id)
    const result = already
      ? await supabase.from('script_likes').delete().eq('script_id', script.id).eq('user_id', session.id)
      : await supabase.from('script_likes').upsert({ script_id: script.id, user_id: session.id, value: 1 })
    if (result.error) return notify(result.error.message, true)
    setLiked(already ? liked.filter((id) => id !== script.id) : [...liked, script.id])
    setScripts((items) => items.map((item) => item.id === script.id ? { ...item, likes: item.likes + (already ? -1 : 1) } : item))
  }
  const toggleSave = async (script: Script) => {
    if (!session) return setModal('login')
    if (!supabase) return notify('Add Supabase credentials to enable saved scripts.', true)
    const already = saved.includes(script.id)
    const result = already
      ? await supabase.from('saved_scripts').delete().eq('script_id', script.id).eq('user_id', session.id)
      : await supabase.from('saved_scripts').insert({ script_id: script.id, user_id: session.id })
    if (result.error) return notify(result.error.message, true)
    setSaved(already ? saved.filter((id) => id !== script.id) : [...saved, script.id])
    notify(already ? 'Removed from your collection.' : 'Saved to your collection.')
  }
  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) notify(error.message, true)
    else notify('You have been signed out.')
  }
  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return notify('Configure Supabase in .env to enable accounts.', true)
    if (!turnstileSiteKey) return notify('Cloudflare Turnstile is not configured. Please contact the site administrator.', true)
    if (!authCaptchaToken) return notify('Complete the Cloudflare security check before continuing.', true)
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')
    const username = String(form.get('username') ?? '')
    setAuthBusy(true)
    try {
      const result = modal === 'signup'
        ? await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username },
            emailRedirectTo: new URL('/completed.html', window.location.origin).toString(),
            captchaToken: authCaptchaToken,
          },
        })
        : await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: authCaptchaToken } })
      if (result.error) {
        notify(result.error.message, true)
        return
      }
      setModal(null)
      notify(modal === 'signup' ? 'Check your email to confirm your new account.' : 'Welcome back.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Authentication request failed.', true)
    } finally {
      setAuthBusy(false)
      setAuthCaptchaToken(null)
      setAuthCaptchaKey((key) => key + 1)
    }
  }
  const Card = ({ script, index }: { script: Script; index: number }) => (
    <article className={`script-card accent-${script.accent}`} style={{ animationDelay: `${index * 45}ms` }}>
      <button className={`card-art ${script.thumbnail_url ? 'has-thumbnail' : ''}`} onClick={() => openScript(script)} aria-label={`View ${script.title}`}>
        {script.thumbnail_url || script.game_icon_url ? <img className="card-thumbnail" src={script.thumbnail_url ?? script.game_icon_url ?? ''} alt="" /> : <><div className="art-glow" /><span className="art-glyph">{script.glyph}</span></>}
        <div className="art-top"><span className="tag">{script.category}</span>{script.featured && <span className="verified"><TrendingUp size={13} /> Trending</span>}</div>
        <span className="art-game"><Gamepad2 size={13} /> {script.game_name}</span>
      </button>
      <div className="card-body">
        <button className="card-title" onClick={() => openScript(script)}>{script.title}</button>
        <p className="card-desc">{script.description}</p>
        <div className="card-author"><span className={`avatar avatar-${index % 5}`}>{script.author.slice(0, 1).toUpperCase()}</span><span>{script.author}{script.authorVerified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{script.authorIsMod && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</span><span className="author-dot">·</span><span>{script.updated}</span></div>
        <div className="card-foot">
          <div className="card-stats"><span><TrendingUp size={14} /> {niceCount(script.views)}</span><button onClick={() => toggleLike(script)} className={liked.includes(script.id) ? 'liked' : ''}><Heart size={14} fill={liked.includes(script.id) ? 'currentColor' : 'none'} /> {niceCount(script.likes)}</button></div>
          <button className={`save-button ${saved.includes(script.id) ? 'is-saved' : ''}`} onClick={() => toggleSave(script)} aria-label="Save script"><Bookmark size={15} /></button>
        </div>
      </div>
    </article>
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <span className="brand-mark"><img className="brand-icon-image" src="/assets/brand-icon.svg" alt="" /></span>
          <span className="brand-name">scripts<span>for</span>exe<span className="brand-dot">.</span><small>NET</small></span>
        </a>
        <nav className={`main-nav ${mobileMenu ? 'nav-open' : ''}`}>
          {['Discover', 'Browse', 'Collections', 'Creators'].map((item) =>
            <button key={item} className={activeTab === item ? 'nav-link active' : 'nav-link'} onClick={() => {
              setActiveTab(item)
              if (item === 'Browse') goToScripts()
              else if (item === 'Collections' && !session) setModal('login')
              else if (item === 'Collections') window.location.assign('/profile?tab=saved')
              else if (item === 'Creators') window.location.assign('/creators')
              setMobileMenu(false)
            }}>{item}</button>
          )}
          <a className="nav-link page-nav-link" href="/rules">Rules</a>
          {session && <a className="nav-link page-nav-link" href="/profile">Profile</a>}
          {isAdmin && <a className="nav-link page-nav-link" href="/admin">Admin</a>}
        </nav>
        <div className="top-actions">
          <a className="discord-link" href="https://discord.com" target="_blank" rel="noreferrer"><img className="discord-icon" src="/assets/discord-mark.svg" alt="" /> Discord <ArrowUpRight size={12} /></a>
          <span className="top-divider" />
          {session
            ? <div className="user-menu"><a className="user-pill" href="/dashboard" aria-label="Open dashboard"><span className="user-avatar">U</span><ChevronDown size={14} /></a><button className="signout-button" onClick={signOut}>Sign out</button></div>
            : <a className="login-button" href="/login"><LogIn size={15} /> Log in</a>}
          <a className="signup-button" href={session ? '/upload' : '/login?mode=signup'}>{session ? <Upload size={16} /> : <Plus size={16} />} {session ? 'Upload script' : 'Sign up'}</a>
        </div>
        <button className="mobile-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation">{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> COMMUNITY SCRIPT LIBRARY</div>
              <h1>Roblox scripts,<br /><span>made by creators.</span></h1>
              <p className="hero-description">{communityStats
                ? `Explore ${communityStats.scripts.toLocaleString()} public scripts shared by the community, with ${communityStats.weeklyScripts.toLocaleString()} added this week.`
                : 'Explore scripts shared by the community, find your next idea, and share what you build.'}</p>
              <form className={`hero-search ${searchOpen ? 'search-focused' : ''}`} onSubmit={(event) => { event.preventDefault(); searchScripts() }}>
                <Search size={19} />
                <input value={query} onFocus={() => setSearchOpen(true)} onBlur={() => setSearchOpen(false)} onChange={(event) => setQuery(event.target.value)} placeholder="Search scripts, games, or creators..." aria-label="Search scripts" />
                {query && <button className="clear-search" type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
                <button className="search-submit" type="submit">Search <span>↵</span></button>
              </form>
              <div className="home-upload-cta">
                <h2>Ready to share something?</h2>
                <p>Publish your script and add to the library.</p>
                <a className="home-upload-button" href={session ? '/upload' : '/login?mode=signup'}><Upload size={15} /> Upload a script <ArrowRight size={14} /></a>
              </div>
            </div>
          </div>
          <div className="hero-bottom-line" />
        </section>

        {!explore && <section className="home-highlights" aria-label="Community at a glance">
          <article className="home-highlight-card"><span className="home-highlight-icon"><UserRound size={20} /></span><span className="home-highlight-copy"><b>Creator community</b><span>Share projects, learn from others, and help each other build.</span></span></article>
          <article className="home-highlight-card"><span className="home-highlight-icon"><Code2 size={20} /></span><span className="home-highlight-copy"><b>Scripts to explore</b><span>Find resources by game, creator, popularity, and views.</span></span></article>
          <article className="home-highlight-card"><span className="home-highlight-icon"><Sparkles size={20} /></span><span className="home-highlight-copy"><b>Make it yours</b><span>Give your post a custom cover image and game icon.</span></span></article>
        </section>}

        {!explore && <div className="home-stats-strip" aria-label="Community statistics">
          <span className="home-stats-label"><span className="online-dot" /> COMMUNITY STATS</span>
          <span><b>{communityStats ? communityStats.scripts.toLocaleString() : '—'}</b> public scripts</span>
          <span><b>{communityStats ? communityStats.members.toLocaleString() : '—'}</b> registered members</span>
          <span><b>{communityStats ? communityStats.weeklyScripts.toLocaleString() : '—'}</b> added this week</span>
        </div>}

        <div className="page-layout library-only">
          <section className="content" id="scripts">
            <div className="content-heading">
              <div><div className="section-kicker"><span /> {explore ? 'THE FULL LIBRARY' : 'THE SCRIPT LIBRARY'}</div><h2>{explore ? <>Explore <span>scripts.</span></> : <>Find your next <span>favorite.</span></>}</h2><p>{explore ? 'Search the community library, ranked by admin picks and views.' : 'Community-made Roblox Lua scripts. Clear, readable, and ready to explore.'}</p></div>
              <button className="upload-outline" onClick={() => session ? window.location.assign('/upload') : setModal('login')}><Upload size={15} /> Share a script</button>
            </div>
            <div className="library-toolbar">
              <div className="results-count"><span className={isSupabaseConfigured ? 'results-live' : 'results-offline'} /> <b>{filtered.length}</b> public scripts <span className="toolbar-divider">·</span> {isSupabaseConfigured ? 'trending and most viewed' : 'database not connected'}</div>
            </div>
            {isLoading
              ? <div className="script-grid">{Array.from({ length: 6 }, (_, index) => <div className="script-skeleton" key={index}><div className="skeleton-art" /><div className="skeleton-line skeleton-title" /><div className="skeleton-line" /><div className="skeleton-line skeleton-short" /></div>)}</div>
              : filtered.length
              ? <div className="script-grid">{filtered.map((script, index) => <Card script={script} index={index} key={script.id} />)}</div>
              : <div className="empty-state"><div>{loadError ? <CircleAlert size={24} /> : isSupabaseConfigured ? <Search size={24} /> : <Code2 size={24} />}</div><h3>{loadError ? 'Scripts could not be loaded' : isSupabaseConfigured ? 'No scripts found' : 'Connect your database'}</h3><p>{loadError || (isSupabaseConfigured ? 'Try another search.' : 'Add Supabase credentials to load real public scripts.')}</p>{isSupabaseConfigured && !loadError && <button onClick={() => setQuery('')}>Clear search</button>}</div>}
            <div className="catalog-foot"><span>{isSupabaseConfigured ? explore ? <>Showing <b>{filtered.length}</b> of {scripts.length} public scripts</> : <>Showing the top <b>{filtered.length}</b> scripts</> : 'Public scripts load from your Supabase project'}</span>{explore ? <a className="page-secondary-link" href="/home">Back home</a> : <a className="page-secondary-link" href="/explore">Explore all scripts <ArrowRight size={14} /></a>}</div>
            {explore && <section className="community-banner"><div className="banner-art"><div className="banner-spark spark-a">✳</div><div className="banner-spark spark-b">✦</div><div className="banner-code"><Code2 size={25} /></div><div className="banner-orbit" /></div><div className="banner-copy"><span>MADE BETTER TOGETHER</span><h3>Got something good<br />to share?</h3><p>Help another creator build something great.</p><button onClick={() => session ? window.location.assign('/upload') : setModal('signup')}>Share your first script <ArrowRight size={15} /></button></div><div className="banner-stat"><strong><Code2 size={19} /></strong><small>Roblox Lua</small><span className="stat-divider" /><strong><ShieldCheck size={18} /></strong><small>Creator community</small></div></section>}
          </section>
        </div>
      </main>

      <footer className="footer">
        <div className="footer-main">
          <a className="brand footer-brand" href="#"><span className="brand-mark"><img className="brand-icon-image" src="/assets/brand-icon.svg" alt="" /></span><span className="brand-name">scripts<span>for</span>exe<span className="brand-dot">.</span><small>NET</small></span></a>
          <p>The home of Roblox scripts.<br />Made for the people who make things.</p>
          <div className="footer-social">
            <a href="https://discord.gg/pFDgWDjeq6" target="_blank" rel="noreferrer"><img className="discord-icon" src="/assets/discord-mark.svg" alt="" /> Discord <ArrowUpRight size={12} /></a>
          </div>
        </div>
        <div className="footer-links">
          <div><b>EXPLORE</b><button onClick={goToScripts}>Browse scripts</button><a href="/creators">Creators</a></div>
          <div><b>COMMUNITY</b><a href="/home">About us</a><a href="/rules">Community rules</a></div>
          <div><b>LEGAL</b><a href="/terms">Terms of service</a><a href="/privacy">Privacy policy</a><a href="/rules">Responsible use</a></div>
        </div>
        <div className="footer-bottom"><span>© 2026 ScriptsForExe.net. Built with love from HyperCheat ❤️.</span><span>Not affiliated with Roblox Corporation.</span></div>
      </footer>

      {modal && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}>
          <section className="dialog form-dialog">
            <div className="dialog-head">
              <a className="brand mini-brand" href="#"><span className="brand-mark"><img className="brand-icon-image" src="/assets/brand-icon.svg" alt="" /></span><span className="brand-name">scripts<span>for</span>exe<span className="brand-dot">.</span><small>NET</small></span></a>
              <button className="icon-button" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <div className="dialog-icon"><UserRound size={20} /></div>
            <h2>{modal === 'signup' ? 'Join the community.' : 'Welcome back.'}</h2>
            <p className="form-subtitle">{modal === 'signup' ? 'Your next big idea starts here.' : 'Pick up right where you left off.'}</p>
            <form className="dialog-form" onSubmit={handleAuth}>
              {modal === 'signup' && <label>Username<input name="username" required minLength={3} maxLength={24} placeholder="your_creator_name" /></label>}
              <label>Email address<input name="email" type="email" required placeholder="you@example.com" /></label>
              <label>Password<input name="password" type="password" required minLength={8} placeholder="At least 8 characters" /></label>
              {modal === 'login' && <a className="dialog-forgot-link" href="/login?mode=forgot">Forgot password?</a>}
              <TurnstileWidget key={authCaptchaKey} onTokenChange={setAuthCaptchaToken} />
              <button className="primary-action form-submit" type="submit" disabled={authBusy || !turnstileSiteKey || !authCaptchaToken}><LogIn size={15} /> {authBusy ? 'Please wait…' : modal === 'signup' ? 'Create account' : 'Log in'}</button>
            </form>
            <p className="auth-switch">{modal === 'signup' ? 'Already have an account?' : 'New around here?'} <button onClick={() => setModal(modal === 'signup' ? 'login' : 'signup')}>{modal === 'signup' ? 'Log in' : 'Create an account'}</button></p>
            <p className="config-hint">{isSupabaseConfigured ? 'Secure sign-in powered by Supabase.' : 'Accounts activate after connecting your Supabase project.'}</p>
          </section>
        </div>
      )}

      {toast && <div className={toastError ? 'toast toast-error' : 'toast'}><span className="toast-icon">{toastError ? <CircleAlert size={14} /> : <Check size={14} />}</span>{toast}<button onClick={() => setToast('')}><X size={14} /></button></div>}
    </div>
  )
}

function App() {
  const page = window.location.pathname.replace(/\/+$/, '').split('/').pop()?.toLowerCase()
  if (page === 'explore') return <HomePage explore />
  if (page === 'creators') return <CreatorsPage />
  if (page === 'dashboard') return <DashboardPage />
  if (page === 'login') return <LoginPage />
  if (page === 'reset-password') return <ResetPasswordPage />
  if (page === 'completed') return <CompletedPage />
  if (page === 'profile') return <ProfilePage />
  if (page === 'admin') return <AdminPage />
  if (page === 'ban') return <BanPage />
  if (page === 'warn') return <WarnPage />
  if (page === 'lockdown') return <LockdownPage />
  if (page === 'rules') return <LegalPage document="rules" />
  if (page === 'terms') return <LegalPage document="terms" />
  if (page === 'privacy') return <LegalPage document="privacy" />
  if (window.location.pathname === '/' || page === 'home' || page === 'index') return <HomePage />
  return <NotFoundPage />
}

function NotFoundPage() {
  const requestedPath = window.location.pathname

  useEffect(() => {
    document.title = '404 — Page not found | ScriptsForExe.net'
  }, [])

  return (
    <PageFrame current="">
      <section className="not-found-page" aria-labelledby="not-found-title">
        <div className="not-found-hero">
          <div className="not-found-copy">
            <p className="standalone-eyebrow"><span className="not-found-pulse" /> ERROR 404 <span className="not-found-eyebrow-divider">/</span> PAGE NOT FOUND</p>
            <h1 id="not-found-title">Oops, my <span>code broke!</span></h1>
            <p className="not-found-description">We followed the link, checked the stack, and still couldn’t find this page. It may have moved, or there might be a tiny typo in the URL.</p>
            <div className="not-found-actions">
              <a className="page-primary-link" href="/home">Back to home <ArrowRight size={16} /></a>
              <a className="page-secondary-link" href="/explore">Explore scripts <ArrowUpRight size={15} /></a>
            </div>
          </div>

          <div className="not-found-terminal" aria-label="404 route diagnostic">
            <div className="not-found-terminal-top">
              <span className="not-found-terminal-dots"><i /><i /><i /></span>
              <span><Code2 size={13} /> route-check.ts</span>
              <span className="not-found-error-tag">NOT FOUND</span>
            </div>
            <div className="not-found-terminal-body">
              <div className="not-found-error-mark"><Code2 size={25} /></div>
              <p className="not-found-trace-label">REQUESTED PATH</p>
              <code className="not-found-path">{requestedPath}</code>
              <div className="not-found-code">
                <span>01</span><code>const page = await findRoute();</code>
                <span>02</span><code className="not-found-code-error">throw new Error('Page not found');</code>
                <span>03</span><code className="not-found-code-muted">// don’t worry, it happens</code>
              </div>
            </div>
          </div>
        </div>

        <div className="not-found-help">
          <div className="not-found-help-heading">
            <span className="section-kicker"><span /> QUICK DEBUG</span>
            <h2>Let’s get you <span>back on track.</span></h2>
          </div>
          <div className="not-found-tips">
            <article><span className="not-found-tip-number">01</span><div><h3>Check the URL</h3><p>Look for a typo or an outdated bookmark.</p></div></article>
            <article><span className="not-found-tip-number">02</span><div><h3>Browse the library</h3><p>Find something useful in the community scripts.</p></div></article>
            <article><span className="not-found-tip-number">03</span><div><h3>Start fresh</h3><p>Head back to the homepage and try another route.</p></div></article>
          </div>
        </div>
      </section>
    </PageFrame>
  )
}

export default App
