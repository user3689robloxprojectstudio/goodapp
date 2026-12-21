import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowRight, ArrowUpRight, Bookmark, Check, CircleAlert, ChevronDown, Code2,
  Gamepad2, Heart, LogIn, Menu, Plus, Search, ShieldCheck,
  Sparkles, TrendingUp, Upload, UserRound, X,
} from 'lucide-react'
import { AdminPage, CompletedPage, DashboardPage, InfoPage, LegalPage, LoginPage, PageFrame, ProfilePage, ResetPasswordPage, useIsAdmin } from './pages'
import { CreatorsPage } from './creators-page'
import { BanPage, LockdownPage, WarnPage } from './moderation-pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { TurnstileWidget, turnstileSiteKey } from './Turnstile'
import { showCookieSettings } from './cookie-consent'
import { AdSenseAd } from './AdSenseAd'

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

const featuredHeroGames: { name: string; icon: string }[] = [
  { name: '99 Nights in the Forest', icon: 'https://tr.rbxcdn.com/180DAY-56bf01c094511178285e3dadfcf02d81/150/150/Image/Png/noFilter' },
  { name: 'Blox Fruits', icon: 'https://tr.rbxcdn.com/180DAY-8c9483d381a2da30608e6b1bce490bef/150/150/Image/Png/noFilter' },
  { name: 'Brookhaven RP', icon: 'https://tr.rbxcdn.com/180DAY-8f854b6f28a58adeb23dd20be763601e/150/150/Image/Png/noFilter' },
  { name: 'Adopt Me!', icon: 'https://tr.rbxcdn.com/180DAY-e054340c55906809d1f4c31a4b5b8fd0/150/150/Image/Png/noFilter' },
  { name: 'DOORS', icon: 'https://tr.rbxcdn.com/180DAY-162de85b0d395c94c02f367b52dc5ddd/150/150/Image/Png/noFilter' },
  { name: 'Murder Mystery 2', icon: 'https://tr.rbxcdn.com/180DAY-3ac5af325970a745b0156a5358174169/150/150/Image/Png/noFilter' },
  { name: 'Dress to Impress', icon: 'https://tr.rbxcdn.com/180DAY-b40b3e9d6559765d61f170d529ce0abe/150/150/Image/Png/noFilter' },
  { name: 'Grow a Garden', icon: 'https://tr.rbxcdn.com/180DAY-8ed3a1277a603fe6391a19ac49d52714/150/150/Image/Png/noFilter' },
  { name: 'Blade Ball', icon: 'https://tr.rbxcdn.com/180DAY-f9dbacfa4682961674a9e2eb0d5cd4a2/150/150/Image/Png/noFilter' },
  { name: 'Fisch', icon: 'https://tr.rbxcdn.com/180DAY-342222772a7272761d4953d6a58aca79/150/150/Image/Png/noFilter' },
  { name: 'Piggy', icon: 'https://tr.rbxcdn.com/180DAY-6af6327c94d7c59f9b025607f3d266b8/150/150/Image/Png/noFilter' },
  { name: 'Tower of Hell', icon: 'https://tr.rbxcdn.com/180DAY-9704151d9c8a70e7ebe0ced8cb2b95c1/150/150/Image/Png/noFilter' },
  { name: 'Bee Swarm Simulator', icon: 'https://tr.rbxcdn.com/180DAY-179d98906814942ca4c9ba6e09930d71/150/150/Image/Png/noFilter' },
  { name: 'Arsenal', icon: 'https://tr.rbxcdn.com/180DAY-1ad5d291ecd4ff84d5fd5c2f6f6c91ed/150/150/Image/Png/noFilter' },
  { name: 'Pet Simulator 99', icon: 'https://tr.rbxcdn.com/180DAY-18b3347e5c3369039cb504950345cc68/150/150/Image/Png/noFilter' },
  { name: 'BedWars', icon: 'https://tr.rbxcdn.com/180DAY-6b84dd707b7aeae097f1cd160be5d3c7/150/150/Image/Png/noFilter' },
  { name: 'Jailbreak', icon: 'https://tr.rbxcdn.com/180DAY-a47e4b9e95e4ce919d309b285078b162/150/150/Image/Png/noFilter' },
  { name: 'The Strongest Battlegrounds', icon: 'https://tr.rbxcdn.com/180DAY-7b7874f4274e0a0ea39a3957c419d7ff/150/150/Image/Png/noFilter' },
  { name: 'Evade', icon: 'https://tr.rbxcdn.com/180DAY-bf95a86e5f5e37bf61a5f33401e95deb/150/150/Image/Png/noFilter' },
  { name: 'Royale High', icon: 'https://tr.rbxcdn.com/180DAY-0a969341ddaf68c71b3998073de05a2f/150/150/Image/Png/noFilter' },
  { name: 'Tower Defense Simulator', icon: 'https://tr.rbxcdn.com/180DAY-0efae9ee67ecaf0128be8e88f1633ac8/150/150/Image/Png/noFilter' },
  { name: 'Shindo Life', icon: 'https://tr.rbxcdn.com/180DAY-27a9fd834f7e94186ca1ea1f2f16e66a/150/150/Image/Png/noFilter' },
  { name: 'Natural Disaster Survival', icon: 'https://tr.rbxcdn.com/180DAY-ac1c764a99cfae201fd4fe916170a218/150/150/Image/Png/noFilter' },
  { name: 'Work at a Pizza Place', icon: 'https://tr.rbxcdn.com/180DAY-ae06e2703a3f516a9946173e656912c0/150/150/Image/Png/noFilter' },
  { name: 'Build A Boat For Treasure', icon: 'https://tr.rbxcdn.com/180DAY-88172459d6aec8bf28e99556fc0562a8/150/150/Image/Png/noFilter' },
  { name: 'MeepCity', icon: 'https://tr.rbxcdn.com/180DAY-731dbe3846054b35c2407d2d128f4701/150/150/Image/Png/noFilter' },
  { name: 'Welcome to Bloxburg', icon: 'https://tr.rbxcdn.com/180DAY-f5530c603bca45490eb6de1df8defce1/150/150/Image/Png/noFilter' },
  { name: 'Survive the Killer', icon: 'https://t5.rbxcdn.com/180DAY-26de3a6f3be928df6691f27dc32575c9/150/150/GameIcon6/Png/noFilter' },
  { name: 'Flee the Facility', icon: 'https://tr.rbxcdn.com/180DAY-eb6620f8d115e01c579e54b21d289834/150/150/Image/Png/noFilter' },
  { name: 'Pet Simulator X', icon: 'https://tr.rbxcdn.com/180DAY-0553034b9a65832dec398a5904e7e38c/150/150/Image/Png/noFilter' },
  { name: 'Epic Minigames', icon: 'https://tr.rbxcdn.com/180DAY-a7cb7bb15c8f29fcfcf39d83800a60df/150/150/Image/Png/noFilter' },
  { name: 'Funky Friday', icon: 'https://tr.rbxcdn.com/180DAY-784f451219a50dff7d0a5166067812b6/150/150/Image/Png/noFilter' },
  { name: 'Combat Warriors', icon: 'https://tr.rbxcdn.com/180DAY-7deabbbc0355bf92762af1733156468a/150/150/Image/Png/noFilter' },
  { name: 'The Mimic', icon: 'https://tr.rbxcdn.com/180DAY-20c057112e5fa6f9d1c67426df4e6722/150/150/Image/Png/noFilter' },
  { name: 'Theme Park Tycoon 2', icon: 'https://tr.rbxcdn.com/180DAY-cdddc8bcd502f7c749cd5ea7692ba940/150/150/Image/Png/noFilter' },
  { name: 'Restaurant Tycoon 2', icon: 'https://tr.rbxcdn.com/180DAY-4ff114a926d7d19bd73b52e5fc7b8170/150/150/Image/Png/noFilter' },
  { name: 'Speed Run 4', icon: 'https://tr.rbxcdn.com/180DAY-ffcf22e41a17051fdc1628c6c545c0b7/150/150/Image/Png/noFilter' },
  { name: 'Sonic Speed Simulator', icon: 'https://tr.rbxcdn.com/180DAY-5f24634bcb604ad7569d135799fefda2/150/150/Image/Png/noFilter' },
]

const cardAccents = ['lavender', 'blue', 'orange', 'green', 'pink', 'cyan', 'gold', 'violet']
const cardGlyphs = ['◈', '⌘', '▤', '✳', '✦', '◎', '⬡', '♫']

function niceCount(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k` : String(value)
}

function HeroTypingText() {
  const phrase = 'made by creators.'
  const [text, setText] = useState(phrase)

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer = 0
    let length = 0
    let direction = 1

    const tick = () => {
      length += direction
      setText(phrase.slice(0, length))
      let delay = direction === 1 ? 100 : 60
      if (length === phrase.length) {
        direction = -1
        delay = 2000
      } else if (length === 0) {
        direction = 1
        delay = 300
      }
      timer = window.setTimeout(tick, delay)
    }

    const restart = () => {
      window.clearTimeout(timer)
      length = 0
      direction = 1
      if (motionPreference.matches) {
        setText(phrase)
      } else {
        setText('')
        timer = window.setTimeout(tick, 100)
      }
    }

    restart()
    motionPreference.addEventListener('change', restart)
    return () => {
      window.clearTimeout(timer)
      motionPreference.removeEventListener('change', restart)
    }
  }, [])

  return <span className="hero-typing" aria-hidden="true">
    <span className="hero-typing-placeholder">{phrase}</span>
    <span className="hero-typing-visible">{text}</span>
  </span>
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
  const heroGameTiles = useMemo(() => {
    const iconsByGame = new Map(scripts.flatMap((script): [string, string][] => (
      script.game_icon_url ? [[script.game_name.trim().toLowerCase(), script.game_icon_url]] : []
    )))
    const tiles = featuredHeroGames.map((game) => ({
      name: game.name,
      icon: iconsByGame.get(game.name.toLowerCase()) ?? game.icon,
    }))
    const includedGames = new Set(featuredHeroGames.map((game) => game.name.toLowerCase()))
    scripts.forEach((script) => {
      const name = script.game_name.trim()
      const normalizedName = name.toLowerCase()
      if (script.game_icon_url && name && !includedGames.has(normalizedName)) {
        tiles.push({ name, icon: script.game_icon_url })
        includedGames.add(normalizedName)
      }
    })
    return tiles
  }, [scripts])
  const setModal = (value: 'login' | 'signup' | null) => {
    setModalState(value)
    setAuthCaptchaToken(null)
    setAuthCaptchaKey((key) => key + 1)
  }
  const handleHeroPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    event.currentTarget.style.setProperty('--hero-pointer-x', `${(x * 100).toFixed(1)}%`)
    event.currentTarget.style.setProperty('--hero-pointer-y', `${(y * 100).toFixed(1)}%`)
    event.currentTarget.style.setProperty('--hero-shift-x', `${((x - 0.5) * -18).toFixed(1)}px`)
    event.currentTarget.style.setProperty('--hero-shift-y', `${((y - 0.5) * -12).toFixed(1)}px`)
  }
  const resetHeroPointer = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.style.setProperty('--hero-pointer-x', '50%')
    event.currentTarget.style.setProperty('--hero-pointer-y', '50%')
    event.currentTarget.style.setProperty('--hero-shift-x', '0px')
    event.currentTarget.style.setProperty('--hero-shift-y', '0px')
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
    setAuthBusy(true)
    try {
      const result = modal === 'signup'
        ? await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: new URL('/completed.html', window.location.origin).toString(),
            captchaToken: authCaptchaToken,
          },
        })
        : await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: authCaptchaToken } })
      if (result.error) {
        notify(result.error.message, true)
        return
      }
      if (modal === 'signup' && result.data.session) {
        window.location.assign('/info')
        return
      }
      setModal(null)
      notify(modal === 'signup' ? "Check your email to confirm your account. If you don't see it, check your spam or junk folder. After confirming, you'll set up your profile." : 'Welcome back.')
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
        <span className="art-game" title={script.game_name}><Gamepad2 size={13} /><span>{script.game_name}</span></span>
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
          <a className="nav-link page-nav-link" href="/executors">Executors</a>
          <a className="nav-link page-nav-link" href="/obfuscator">Obfuscator</a>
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
        <section className="hero" onPointerMove={!explore ? handleHeroPointerMove : undefined} onPointerLeave={!explore ? resetHeroPointer : undefined}>
          {!explore && <div className="hero-game-wall" aria-hidden="true">
            {heroGameTiles.map((game, index) => (
              <div className="hero-game-tile" key={`${game.name}-${index}`}>
                <span className="hero-game-initials">{game.name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('')}</span>
                <img src={game.icon} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
                <span className="hero-game-name">{game.name}</span>
              </div>
            ))}
          </div>}
          <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
          <div className="hero-inner">
            <div className="hero-copy">
              <div className="holiday-greeting">Merry Christmas from our community</div>
              <div className="eyebrow"><span className="eyebrow-dot" /> COMMUNITY SCRIPT LIBRARY</div>
              <h1 aria-label="Roblox scripts, made by creators.">Roblox scripts,<br /><HeroTypingText /></h1>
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

        <AdSenseAd />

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
          <div><b>EXPLORE</b><button onClick={goToScripts}>Browse scripts</button><a href="/creators">Creators</a><a href="/obfuscator">Obfuscator</a></div>
          <div><b>COMMUNITY</b><a href="/home">About us</a><a href="/rules">Community rules</a><a href="https://scriptsforexe-net-1.betteruptime.com/" target="_blank" rel="noreferrer">Service status</a></div>
          <div><b>LEGAL</b><a href="/terms">Terms of service</a><a href="/privacy">Privacy policy</a><button type="button" onClick={showCookieSettings}>Cookie Settings</button><a href="/rules">Responsible use</a></div>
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
              <label>Email address<input name="email" type="email" required placeholder="you@example.com" /></label>
              <label>Password<input name="password" type="password" required minLength={8} placeholder="At least 8 characters" /></label>
              {modal === 'login' && <a className="dialog-forgot-link" href="/login?mode=forgot">Forgot password?</a>}
              <TurnstileWidget key={authCaptchaKey} onTokenChange={setAuthCaptchaToken} />
              <button className="primary-action form-submit" type="submit" disabled={authBusy || !turnstileSiteKey || !authCaptchaToken}><LogIn size={15} /> {authBusy ? 'Please wait…' : modal === 'signup' ? 'Create account' : 'Log in'}</button>
            </form>
            <p className="auth-switch">{modal === 'signup' ? 'Already have an account?' : 'New around here?'} <button onClick={() => setModal(modal === 'signup' ? 'login' : 'signup')}>{modal === 'signup' ? 'Log in' : 'Create an account'}</button></p>
            {!isSupabaseConfigured && <p className="config-hint">Accounts activate after connecting your Supabase project.</p>}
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
  if (page === 'dashboard') return <DashboardPage key="dashboard" />
  if (page === 'settings') return <DashboardPage key="settings" section="settings" />
  if (page === 'uploads') return <DashboardPage key="uploads" section="uploads" />
  if (page === 'analytics') return <DashboardPage key="analytics" section="analytics" />
  if (page === 'login') return <LoginPage />
  if (page === 'reset-password') return <ResetPasswordPage />
  if (page === 'completed') return <CompletedPage />
  if (page === 'info') return <InfoPage />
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
