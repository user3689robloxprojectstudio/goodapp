import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, BadgeCheck, ChartNoAxesCombined, Check, Code2, Eye, FileText, Heart, ImagePlus,
  KeyRound, LayoutDashboard, LockKeyhole, LogIn, LogOut, Mail, Pencil, RefreshCw, Search, Settings, ShieldAlert, Trash2, Upload, UserPlus, UserRound, UserRoundCheck, X,
} from 'lucide-react'
import LegalContent from './LegalContent'
import type { LegalDocument } from './LegalContent'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { TurnstileWidget, turnstileSiteKey } from './Turnstile'
import { showCookieSettings } from './cookie-consent'
import { creatorScriptMetrics, filterCreatorScripts, loadCreatorScripts, rankCreatorScripts } from './dashboard-data'
import type { CreatorScript } from './dashboard-data'

type SessionInfo = { id: string; email?: string }
const socialPlatforms = [
  { key: 'discord', label: 'Discord', placeholder: 'https://discord.gg/your-invite', hosts: ['discord.com', 'discord.gg'] },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@yourchannel', hosts: ['youtube.com', 'youtu.be'] },
  { key: 'x', label: 'X', placeholder: 'https://x.com/yourname', hosts: ['x.com', 'twitter.com'] },
  { key: 'twitch', label: 'Twitch', placeholder: 'https://twitch.tv/yourname', hosts: ['twitch.tv'] },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/yourprofile', hosts: ['facebook.com', 'fb.com'] },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/yourname', hosts: ['instagram.com'] },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@yourname', hosts: ['tiktok.com'] },
  { key: 'github', label: 'GitHub', placeholder: 'https://github.com/yourname', hosts: ['github.com'] },
] as const
type SocialPlatform = typeof socialPlatforms[number]['key']
type SocialLinks = Partial<Record<SocialPlatform, string>>
type Profile = { id: string; username: string; bio: string; avatar_url: string | null; banner_url: string | null; social_links: SocialLinks; created_at: string; role?: string; verified?: boolean }
type UserScript = { id: string; title: string; game_name: string; description: string; views: number; created_at: string; visibility?: string }
type UserWarning = { id: string; reason: string; created_at: string }
type WarningRemovalRequest = { id: string; warning_id: string | null; status: 'pending' | 'approved' | 'denied'; request_message: string; admin_note: string | null; created_at: string }

function safeSocialUrl(platform: SocialPlatform, value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null
  const definition = socialPlatforms.find((item) => item.key === platform)
  if (!definition) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password) return null
    const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
    if (!definition.hosts.some((host) => host === hostname)) return null
    return url.toString()
  } catch {
    return null
  }
}

function SocialLinks({ links }: { links: SocialLinks }) {
  const entries = socialPlatforms.flatMap((platform) => {
    const url = safeSocialUrl(platform.key, links[platform.key])
    return url ? [{ label: platform.label, url }] : []
  })
  if (!entries.length) return null
  return <nav className="social-links" aria-label="Social links">{entries.map((entry) => <a href={entry.url} key={entry.label} target="_blank" rel="noreferrer">{entry.label}<ArrowRight size={12} /></a>)}</nav>
}

function profileUpdateErrorMessage(error: { code?: string; message: string }) {
  if (error.code === '23505' && error.message.includes('profiles_username_ci_unique_idx')) {
    return 'That username is already taken. Usernames are case-insensitive.'
  }
  return error.message
}

export function PageFrame({ children, current, headerContent, hideChrome = false }: { children: ReactNode; current: string; headerContent?: ReactNode; hideChrome?: boolean }) {
  const isAdmin = useIsAdmin()
  const [signedIn, setSignedIn] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const [authMessage, setAuthMessage] = useState('')

  useEffect(() => {
    const client = supabase
    if (!client) {
      setAuthReady(true)
      return
    }
    let active = true
    let authEventReceived = false
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      authEventReceived = true
      if (active) setSignedIn(Boolean(session))
    })
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setAuthMessage(`Could not check sign-in status: ${error.message}`)
      } else if (!authEventReceived) {
        setSignedIn(Boolean(data.session))
      }
      setAuthReady(true)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const signOut = async () => {
    if (!supabase) return
    setAuthMessage('')
    const { error } = await supabase.auth.signOut()
    if (error) {
      setAuthMessage(`Could not log out: ${error.message}`)
      return
    }
    window.location.assign('/home')
  }

  return (
    <div className={hideChrome ? 'standalone-page standalone-page-no-chrome' : 'standalone-page'}>
      {!hideChrome && <header className="standalone-header">
        <a className="brand" href="/home">
          <span className="brand-mark"><img className="brand-icon-image" src="/assets/brand-icon.svg" alt="" /></span>
          <span className="brand-name">scripts<span>for</span>exe<span className="brand-dot">.</span><small>NET</small></span>
        </a>
        <nav className="standalone-nav" aria-label="Main navigation">
          <a href="/home">Discover</a>
          <a href="/creators" className={current === 'creators' ? 'current' : ''}>Creators</a>
          <a href="/executors" className={current === 'executors' ? 'current' : ''}>Executors</a>
          <a href="/executor" className={current === 'sphere' ? 'current' : ''}>Our executor</a>
          <a href="/obfuscator" className={current === 'obfuscator' ? 'current' : ''}>Obfuscator</a>
          <a href="/upload" className={current === 'upload' ? 'current' : ''}><Upload size={14} /> Upload</a>
          <a href="/upload-key" className={current === 'upload-key' ? 'current' : ''}>Key upload</a>
          {authReady && signedIn && <a href="/dashboard" className={['profile', 'dashboard', 'settings', 'uploads', 'analytics'].includes(current) ? 'current' : ''}>Dashboard</a>}
          <a href="/rules" className={current === 'rules' ? 'current' : ''}>Rules</a>
          {isAdmin && <><a href="/admin" className={current === 'admin' ? 'current' : ''}>Admin</a><a href="/lockdown" className={current === 'lockdown' ? 'current' : ''}>Lockdown</a></>}
        </nav>
        {current === 'login'
          ? <a className="standalone-action" href="/home">Back to home <ArrowRight size={15} /></a>
          : !authReady ? <span className="standalone-action-placeholder" aria-hidden="true" />
            : signedIn
              ? <button className="standalone-action" type="button" onClick={signOut}><LogOut size={15} /> Log out</button>
              : <a className="standalone-action" href="/login"><LogIn size={15} /> Log in</a>}
      </header>}
      {headerContent}
      {authMessage && <div className="standalone-auth-status" role="alert">{authMessage}</div>}
      <main className="standalone-main">{children}</main>
      {!hideChrome && <footer className="standalone-footer">
        <span>© 2026 ScriptsForExe.net Built with love from HyperCheat ❤️</span>
        <div><a href="/rules">Community rules</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><button type="button" onClick={showCookieSettings}>Cookie Settings</button><a href="https://scriptsforexe-net-1.betteruptime.com/" target="_blank" rel="noreferrer">Service status</a></div>
      </footer>}
    </div>
  )
}

export function useIsAdmin() {
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    let requestId = 0
    const verifyRole = async (userId: string | null) => {
      const request = ++requestId
      if (!userId) {
        setIsAdmin(false)
        return
      }
      const { data, error } = await client.from('profiles').select('role').eq('id', userId).maybeSingle()
      if (!active || request !== requestId) return
      if (error) {
        console.error('Could not verify administrator role:', error.message)
        setIsAdmin(false)
        return
      }
      setIsAdmin(data?.role === 'admin')
    }

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      void verifyRole(session?.user.id ?? null)
    })
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Could not load session for administrator check:', error.message)
        setIsAdmin(false)
        return
      }
      void verifyRole(data.session?.user.id ?? null)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  return isAdmin
}

function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={error ? 'page-notice page-notice-error' : 'page-notice'}>{error ? <ShieldAlert size={17} /> : <Check size={17} />}{children}</div>
}

export async function uploadProfileImage(file: File, userId: string, kind: 'avatar' | 'banner' | 'script-thumbnail' | 'key-image'): Promise<{ url: string | null; path: string | null; error: string | null }> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowedTypes.includes(file.type)) return { url: null, path: null, error: 'Choose a JPG, PNG, WebP, or GIF image.' }
  if (file.size > 5 * 1024 * 1024) return { url: null, path: null, error: 'Images must be 5 MB or smaller.' }
  if (!supabase) return { url: null, path: null, error: 'Supabase is not configured.' }
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1]
  const path = `${userId}/${kind}-${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('profile-media').upload(path, file, { cacheControl: '3600', contentType: file.type })
  if (error) return { url: null, path: null, error: error.message }
  return { url: supabase.storage.from('profile-media').getPublicUrl(path).data.publicUrl, path, error: null }
}

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(() => {
    const requestedMode = new URLSearchParams(window.location.search).get('mode')
    return requestedMode === 'signup' || requestedMode === 'forgot' ? requestedMode : 'login'
  })
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) {
        setError(true)
        setStatus(sessionError.message)
      }
      setSession(data.session ? { id: data.session.user.id, email: data.session.user.email } : null)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next ? { id: next.user.id, email: next.user.email } : null)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    if (!turnstileSiteKey) {
      setError(true)
      setStatus('Cloudflare Turnstile is not configured. Please contact the site administrator.')
      return
    }
    if (!captchaToken) {
      setError(true)
      setStatus('Complete the Cloudflare security check before continuing.')
      return
    }
    setBusy(true)
    setError(false)
    setStatus('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (mode === 'forgot') {
      try {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: new URL('/reset-password', window.location.origin).toString(),
          captchaToken,
        })
        setBusy(false)
        setCaptchaToken(null)
        setCaptchaKey((key) => key + 1)
        if (resetError) {
          setError(true)
          setStatus(resetError.status === 500
            ? 'Supabase Auth returned HTTP 500 while sending the recovery email. Check your SMTP/email provider settings and Supabase Authentication logs.'
            : resetError.message)
          return
        }
        setStatus('If an account exists for that email, a password reset link will be sent.')
      } catch (authError) {
        setBusy(false)
        setCaptchaToken(null)
        setCaptchaKey((key) => key + 1)
        setError(true)
        setStatus(authError instanceof Error ? authError.message : 'Password reset request failed.')
      }
      return
    }
    let result
    try {
      result = mode === 'signup'
        ? await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: new URL('/completed.html', window.location.origin).toString(),
            captchaToken,
          },
        })
        : await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
    } catch (authError) {
      setBusy(false)
      setCaptchaToken(null)
      setCaptchaKey((key) => key + 1)
      setError(true)
      setStatus(authError instanceof Error ? authError.message : 'Authentication request failed.')
      return
    }
    setBusy(false)
    setCaptchaToken(null)
    setCaptchaKey((key) => key + 1)
    if (result.error) {
      setError(true)
      setStatus(result.error.message)
      return
    }
    if (mode === 'signup' && result.data.session) {
      window.location.assign('/info')
      return
    }
    setStatus(mode === 'signup' ? "Check your email to confirm your account. If you don't see it, check your spam or junk folder. After confirming, you'll set up your profile." : 'You are signed in.')
  }

  return (
    <PageFrame current="login">
      <section className="auth-page-card">
        <div className="auth-page-emblem"><LockKeyhole size={23} /></div>
        <div className="standalone-eyebrow">YOUR CREATOR ACCOUNT</div>
        <h1>{mode === 'signup' ? 'Join the community.' : mode === 'forgot' ? 'Reset your password.' : 'Welcome back.'}</h1>
        <p className="standalone-intro">{mode === 'signup' ? 'Create an account to publish and save scripts.' : mode === 'forgot' ? 'Enter your email and we’ll send you a secure password reset link.' : 'Log in to continue to your creator account.'}</p>
        {session ? (
          <div className="page-session">
            <Notice>You are signed in to your creator account.</Notice>
            <a className="page-primary-link" href="/dashboard"><LayoutDashboard size={16} /> Go to your dashboard <ArrowRight size={16} /></a>
            <button className="page-secondary-button" onClick={async () => {
              const { error: signOutError } = await supabase!.auth.signOut()
              if (signOutError) { setError(true); setStatus(signOutError.message) }
              else { setSession(null); setStatus('You have signed out.') }
            }}>Sign out</button>
          </div>
        ) : !isSupabaseConfigured ? (
          <Notice error>Authentication is unavailable until Supabase is configured. Add the project URL and anon key to your environment, then restart the app.</Notice>
        ) : (
          <form className="standalone-form" onSubmit={submit}>
            <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
            {mode !== 'forgot' && <label>Password<input name="password" type="password" required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder="At least 8 characters" /></label>}
            {mode === 'login' && <button className="auth-forgot-link" type="button" onClick={() => { setCaptchaToken(null); setCaptchaKey((key) => key + 1); setMode('forgot'); setStatus(''); window.history.replaceState(null, '', '/login?mode=forgot') }}>Forgot password?</button>}
            <TurnstileWidget key={captchaKey} onTokenChange={setCaptchaToken} />
            <button className="page-primary-button" type="submit" disabled={busy || !turnstileSiteKey || !captchaToken}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Log in'} <ArrowRight size={16} /></button>
          </form>
        )}
        {status && <Notice error={error}>{status}</Notice>}
        {!session && isSupabaseConfigured && <p className="auth-page-switch">{mode === 'signup' ? 'Already have an account?' : mode === 'forgot' ? 'Remembered your password?' : 'New to ScriptsForExe.net?'} <button onClick={() => { setCaptchaToken(null); setCaptchaKey((key) => key + 1); setMode(mode === 'signup' ? 'login' : mode === 'forgot' ? 'login' : 'signup'); setStatus(''); setError(false); window.history.replaceState(null, '', mode === 'signup' || mode === 'forgot' ? '/login' : '/login?mode=signup') }}>{mode === 'signup' || mode === 'forgot' ? 'Log in' : 'Create an account'}</button></p>}
        <p className="auth-page-legal">By continuing, you agree to the <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.</p>
      </section>
    </PageFrame>
  )
}

export function ResetPasswordPage() {
  const [ready, setReady] = useState(false)
  const [hasSession, setHasSession] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [updated, setUpdated] = useState(false)

  useEffect(() => {
    document.title = 'Reset password — ScriptsForExe.net'
    if (!supabase) {
      setError(true)
      setStatus('Password reset is unavailable because Supabase is not configured.')
      setReady(true)
      return
    }
    let active = true
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setHasSession(Boolean(session))
      setReady(true)
    })
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      setHasSession(Boolean(data.session))
      if (sessionError) {
        setError(true)
        setStatus(sessionError.message)
      } else if (!data.session) {
        const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description')
        setError(true)
        setStatus(linkError || 'This password reset link is invalid or expired. Request a new one to continue.')
      }
      setReady(true)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !hasSession) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const confirmation = String(form.get('confirm_password') ?? '')
    if (password.length < 8) {
      setError(true)
      setStatus('Your password must be at least 8 characters.')
      return
    }
    if (password !== confirmation) {
      setError(true)
      setStatus('The passwords do not match.')
      return
    }
    setBusy(true)
    setError(false)
    setStatus('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(true)
        setStatus(updateError.message)
        return
      }
      setUpdated(true)
      setStatus('Your password has been updated.')
    } catch (updateError) {
      setError(true)
      setStatus(updateError instanceof Error ? updateError.message : 'Password update failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageFrame current="login">
      <section className="auth-page-card">
        <div className="auth-page-emblem"><LockKeyhole size={23} /></div>
        <div className="standalone-eyebrow">ACCOUNT SECURITY</div>
        <h1>{updated ? 'Password updated.' : 'Choose a new password.'}</h1>
        <p className="standalone-intro">{updated ? 'Your account is ready to use with your new password.' : 'Set a new password for your creator account.'}</p>
        {!ready ? <div className="page-loading">Checking your reset link…</div>
          : hasSession && !updated ? (
            <form className="standalone-form" onSubmit={submit}>
              <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /></label>
              <label>Confirm new password<input name="confirm_password" type="password" required minLength={8} autoComplete="new-password" placeholder="Re-enter your new password" /></label>
              <button className="page-primary-button" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'} <ArrowRight size={16} /></button>
            </form>
          ) : null}
        {status && <Notice error={error}>{status}</Notice>}
        {updated ? <a className="page-primary-link" href="/dashboard"><LayoutDashboard size={16} /> Go to your dashboard <ArrowRight size={16} /></a>
          : !hasSession && ready && <a className="page-primary-link" href="/login?mode=forgot">Request another reset link <ArrowRight size={16} /></a>}
      </section>
    </PageFrame>
  )
}

export function CompletedPage() {
  const [status, setStatus] = useState('Confirming your email…')
  const [error, setError] = useState(false)

  useEffect(() => {
    const client = supabase
    if (!client) {
      setError(true)
      setStatus('Email confirmation is unavailable because Supabase is not configured.')
      return
    }

    let active = true
    let redirecting = false
    const redirectToProfileSetup = () => {
      if (redirecting) return
      redirecting = true
      window.location.replace('/info')
    }
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (session) redirectToProfileSetup()
    })

    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) {
        setError(true)
        setStatus(`Could not complete email confirmation: ${sessionError.message}`)
      } else if (data.session) {
        redirectToProfileSetup()
      } else {
        setError(true)
        setStatus('The email link was opened, but no signed-in session was returned. Please log in to continue.')
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  return (
    <PageFrame current="login">
      <section className="auth-page-card">
        <div className="auth-page-emblem"><Check size={23} /></div>
        <div className="standalone-eyebrow">ACCOUNT CONFIRMATION</div>
        <h1>Email confirmed.</h1>
        <p className="standalone-intro">Your account is ready. Let’s set up your creator profile.</p>
        <Notice error={error}>{status}</Notice>
        {error && <a className="page-primary-link" href="/login">Go to login <ArrowRight size={16} /></a>}
      </section>
    </PageFrame>
  )
}

const onboardingGames = [
  { name: '99 Nights in the Forest', icon: 'https://tr.rbxcdn.com/180DAY-56bf01c094511178285e3dadfcf02d81/150/150/Image/Png/noFilter' },
  { name: 'Blox Fruits', icon: 'https://tr.rbxcdn.com/180DAY-8c9483d381a2da30608e6b1bce490bef/150/150/Image/Png/noFilter' },
  { name: 'Brookhaven RP', icon: 'https://tr.rbxcdn.com/180DAY-8f854b6f28a58adeb23dd20be763601e/150/150/Image/Png/noFilter' },
  { name: 'Adopt Me!', icon: 'https://tr.rbxcdn.com/180DAY-e054340c55906809d1f4c31a4b5b8fd0/150/150/Image/Png/noFilter' },
  { name: 'DOORS', icon: 'https://tr.rbxcdn.com/180DAY-162de85b0d395c94c02f367b52dc5ddd/150/150/Image/Png/noFilter' },
  { name: 'Murder Mystery 2', icon: 'https://tr.rbxcdn.com/180DAY-3ac5af325970a745b0156a5358174169/150/150/Image/Png/noFilter' },
  { name: 'Grow a Garden', icon: 'https://tr.rbxcdn.com/180DAY-8ed3a1277a603fe6391a19ac49d52714/150/150/Image/Png/noFilter' },
  { name: 'Blade Ball', icon: 'https://tr.rbxcdn.com/180DAY-f9dbacfa4682961674a9e2eb0d5cd4a2/150/150/Image/Png/noFilter' },
  { name: 'Fisch', icon: 'https://tr.rbxcdn.com/180DAY-342222772a7272761d4953d6a58aca79/150/150/Image/Png/noFilter' },
  { name: 'Tower of Hell', icon: 'https://tr.rbxcdn.com/180DAY-9704151d8c8a70e7ebe0ced8cb2b95c1/150/150/Image/Png/noFilter' },
]

type OnboardingProfile = Pick<Profile, 'id' | 'username' | 'bio' | 'avatar_url' | 'banner_url'> & { onboarding_complete: boolean }

export function InfoPage() {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [profile, setProfile] = useState<OnboardingProfile | null>(null)
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    document.title = 'Set up your profile — ScriptsForExe.net'
    const client = supabase
    if (!client) {
      setError(true)
      setStatus('Profile setup is unavailable because Supabase is not configured.')
      setBusy(false)
      return
    }
    let active = true
    const loadProfile = async () => {
      const { data: authData, error: authError } = await client.auth.getSession()
      if (!active) return
      if (authError) {
        setError(true)
        setStatus(`Could not check your sign-in status: ${authError.message}`)
        setBusy(false)
        return
      }
      if (!authData.session) {
        setBusy(false)
        setStatus('Confirm your email and sign in to continue setting up your profile.')
        return
      }
      const currentSession = { id: authData.session.user.id, email: authData.session.user.email }
      setSession(currentSession)
      const { data, error: profileError } = await client.from('profiles')
        .select('id,username,bio,avatar_url,banner_url,onboarding_complete').eq('id', currentSession.id).maybeSingle()
      if (!active) return
      if (profileError) {
        setError(true)
        setStatus(`Could not load your profile: ${explainSupabaseError(profileError)}`)
      } else if (!data) {
        setError(true)
        setStatus('Your confirmed account does not have a profile yet. Please contact the site administrator to update the Supabase signup trigger.')
      } else {
        const loadedProfile = data as OnboardingProfile
        setProfile(loadedProfile)
        setName(loadedProfile.onboarding_complete ? loadedProfile.username : '')
        setBio(loadedProfile.bio)
      }
      setBusy(false)
    }
    void loadProfile()
    return () => { active = false }
  }, [])

  const finishSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const client = supabase
    if (!client || !session || !profile) return
    const cleanName = name.trim()
    if (cleanName.length < 3 || cleanName.length > 24) {
      setError(true)
      setStatus('Your name must be between 3 and 24 characters.')
      return
    }
    setBusy(true)
    setError(false)
    setStatus('')
    try {
      let avatarUrl = profile.avatar_url
      let bannerUrl = profile.banner_url
      if (avatarFile) {
        const upload = await uploadProfileImage(avatarFile, session.id, 'avatar')
        if (upload.error) {
          setError(true)
          setStatus(upload.error)
          return
        }
        avatarUrl = upload.url
      }
      if (bannerFile) {
        const upload = await uploadProfileImage(bannerFile, session.id, 'banner')
        if (upload.error) {
          setError(true)
          setStatus(upload.error)
          return
        }
        bannerUrl = upload.url
      }
      const { data, error: updateError } = await client.from('profiles').update({
        username: cleanName,
        bio: bio.trim(),
        avatar_url: avatarUrl,
        banner_url: bannerUrl,
        onboarding_complete: true,
      }).eq('id', session.id).select('id,username,bio,avatar_url,banner_url,onboarding_complete').single()
      if (updateError) {
        setError(true)
        setStatus(profileUpdateErrorMessage(updateError))
        return
      }
      setProfile(data as OnboardingProfile)
      setError(false)
      setStatus('')
      setStep(2)
    } catch (saveError) {
      setError(true)
      setStatus(saveError instanceof Error ? saveError.message : 'Profile setup could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageFrame current="profile">
      <section className="onboarding-page">
        <div className="onboarding-game-wall" aria-hidden="true">
          {onboardingGames.map((game) => (
            <div className="onboarding-game-tile" key={game.name}>
              <span>{game.name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('')}</span>
              <img src={game.icon} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
            </div>
          ))}
        </div>
        <div className="onboarding-content">
          <div className="onboarding-progress" aria-label={`Step ${Math.min(step + 1, 3)} of 3`}>
            {[0, 1, 2].map((item) => <span className={item <= step ? 'active' : ''} key={item} />)}
          </div>
          {busy && !profile ? <div className="page-loading">Getting your profile ready…</div>
            : !profile ? (
              <div className="onboarding-step">
                <div className="auth-page-emblem"><UserRound size={23} /></div>
                <div className="standalone-eyebrow">PROFILE SETUP</div>
                <h1>We couldn’t load your profile.</h1>
                <p className="standalone-intro">Your account must be confirmed and signed in before setup can continue.</p>
              </div>
            ) : step === 0 ? (
              <div className="onboarding-step" key="name">
                <div className="auth-page-emblem"><UserRound size={23} /></div>
                <div className="standalone-eyebrow">LET’S GET TO KNOW YOU</div>
                <h1>What’s your name?</h1>
                <p className="standalone-intro">Choose the name creators will see on your profile.</p>
                <label className="onboarding-field">Your name<input autoFocus required minLength={3} maxLength={24} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your creator name" /></label>
                <button className="page-primary-button" type="button" disabled={name.trim().length < 3} onClick={() => { setError(false); setStatus(''); setStep(1) }}>Continue <ArrowRight size={16} /></button>
              </div>
            ) : step === 1 ? (
              <form className="onboarding-step" key="profile" onSubmit={finishSetup}>
                <div className="auth-page-emblem"><ImagePlus size={23} /></div>
                <div className="standalone-eyebrow">MAKE IT YOURS</div>
                <h1>Want to add a bio, image, and banner?</h1>
                <p className="standalone-intro">These are optional, and you can change them anytime in your profile settings.</p>
                <label className="onboarding-field">Bio <small>Optional · 280 characters max</small><textarea maxLength={280} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Tell the community a little about yourself…" /></label>
                <label className="onboarding-field">Profile image <small>Optional · JPG, PNG, WebP, or GIF · up to 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setAvatarFile(event.target.files?.[0] ?? null)} /></label>
                <label className="onboarding-field">Profile banner <small>Optional · JPG, PNG, WebP, or GIF · up to 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setBannerFile(event.target.files?.[0] ?? null)} /></label>
                <div className="onboarding-actions">
                  <button className="page-secondary-button" type="button" onClick={() => { setError(false); setStatus(''); setStep(0) }}>Back</button>
                  <button className="page-primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Finish setup'} <ArrowRight size={16} /></button>
                </div>
              </form>
            ) : (
              <div className="onboarding-step onboarding-finished" key="done">
                <div className="auth-page-emblem"><Check size={23} /></div>
                <div className="standalone-eyebrow">YOU’RE ALL SET</div>
                <h1>Yay! Start creating!</h1>
                <p className="standalone-intro">Welcome to the community, {profile?.username}. Remember to always follow the <a href="/rules">community rules</a>.</p>
                <a className="page-primary-link" href="/upload"><Upload size={16} /> Start creating <ArrowRight size={16} /></a>
                <a className="onboarding-dashboard-link" href="/dashboard">Go to your dashboard</a>
              </div>
            )}
          {status && <Notice error={error}>{status}</Notice>}
          {!session && !busy && <a className="page-primary-link" href="/login">Go to login <ArrowRight size={16} /></a>}
        </div>
      </section>
    </PageFrame>
  )
}

export function LegalPage({ document }: { document: LegalDocument }) {
  const titles = { rules: 'Official Platform Rules', terms: 'Terms of service', privacy: 'Privacy policy' }
  return (
    <PageFrame current={document === 'rules' ? 'rules' : ''}>
      <section className="legal-page-card">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to ScriptsForExe.net</a>
        <div className="standalone-eyebrow"><FileText size={14} /> SCRIPTSFOREXE.NET POLICIES</div>
        <h1>{titles[document]}</h1>
        <LegalContent document={document} />
      </section>
    </PageFrame>
  )
}

export function ProfilePage() {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [scripts, setScripts] = useState<UserScript[]>([])
  const [likedScripts, setLikedScripts] = useState<UserScript[]>([])
  const [savedScripts, setSavedScripts] = useState<UserScript[]>([])
  const [warnings, setWarnings] = useState<UserWarning[]>([])
  const [warningRemovalRequests, setWarningRemovalRequests] = useState<WarningRemovalRequest[]>([])
  const [removalReasons, setRemovalReasons] = useState<Record<string, string>>({})
  const [requestingWarningId, setRequestingWarningId] = useState('')
  const [postingLockReason, setPostingLockReason] = useState('')
  const [totalLikes, setTotalLikes] = useState(0)
  const [totalViews, setTotalViews] = useState(0)
  const [followerCount, setFollowerCount] = useState(0)
  const [followingCount, setFollowingCount] = useState(0)
  const [isFollowingProfile, setIsFollowingProfile] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [activeTab, setActiveTab] = useState<'uploads' | 'liked' | 'saved'>(() => new URLSearchParams(window.location.search).get('tab') === 'saved' ? 'saved' : 'uploads')
  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const usernameQuery = new URLSearchParams(window.location.search).get('username')

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) {
        setBusy(false)
        setStatus('Profile data is unavailable until Supabase is configured.')
        return
      }
      const { data: authData, error: authError } = await supabase.auth.getSession()
      if (authError) {
        setError(true); setStatus(authError.message); setBusy(false); return
      }
      const viewer = authData.session ? { id: authData.session.user.id, email: authData.session.user.email } : null
      if (!active) return
      setSession(viewer)
      if (!usernameQuery && !viewer) {
        setBusy(false)
        setStatus('Log in to view your profile, or visit a public profile with ?username=name.')
        return
      }
      let profileQuery = supabase.from('profiles').select('id,username,bio,avatar_url,banner_url,social_links,created_at,role,verified')
      profileQuery = usernameQuery ? profileQuery.eq('username', usernameQuery) : profileQuery.eq('id', viewer!.id)
      const { data: found, error: profileError } = await profileQuery.maybeSingle()
      if (profileError) {
        if (active) { setError(true); setStatus(explainSupabaseError(profileError)); setBusy(false) }
        return
      }
      if (!found) {
        if (active) { setStatus('This creator profile could not be found.'); setBusy(false) }
        return
      }
      const userProfile = found as Profile
      if (active) setProfile(userProfile)
      const viewingOwnProfile = viewer?.id === userProfile.id
      const [followersResult, followingResult] = await Promise.all([
        supabase.from('creator_follows').select('follower_id', { count: 'exact', head: true }).eq('followed_id', userProfile.id),
        supabase.from('creator_follows').select('followed_id', { count: 'exact', head: true }).eq('follower_id', userProfile.id),
      ])
      const followsError = followersResult.error ?? followingResult.error
      if (followsError) {
        if (active) { setError(true); setStatus(explainSupabaseError(followsError)); setBusy(false) }
        return
      }
      if (followersResult.count === null || followingResult.count === null) {
        if (active) { setError(true); setStatus('Supabase returned no creator follow counts.'); setBusy(false) }
        return
      }
      let viewerFollowsProfile = false
      if (viewer && !viewingOwnProfile) {
        const { data: followRow, error: followError } = await supabase.from('creator_follows')
          .select('followed_id').eq('follower_id', viewer.id).eq('followed_id', userProfile.id).maybeSingle()
        if (followError) {
          if (active) { setError(true); setStatus(explainSupabaseError(followError)); setBusy(false) }
          return
        }
        viewerFollowsProfile = Boolean(followRow)
      }
      if (active) {
        setFollowerCount(followersResult.count)
        setFollowingCount(followingResult.count)
        setIsFollowingProfile(viewerFollowsProfile)
      }
      if (viewingOwnProfile) {
        const [moderationResult, warningsResult, requestsResult] = await Promise.all([
          supabase.from('account_moderation').select('posting_locked,posting_lock_reason').eq('user_id', userProfile.id).maybeSingle(),
          supabase.from('user_warnings').select('id,reason,created_at').eq('user_id', userProfile.id).order('created_at', { ascending: false }).limit(50),
          supabase.from('warning_removal_requests').select('id,warning_id,status,request_message,admin_note,created_at').eq('user_id', userProfile.id).order('created_at', { ascending: false }).limit(100),
        ])
        const moderationError = moderationResult.error ?? warningsResult.error ?? requestsResult.error
        if (moderationError) {
          if (active) { setError(true); setStatus(explainSupabaseError(moderationError)); setBusy(false) }
          return
        }
        if (active) {
          setPostingLockReason(moderationResult.data?.posting_locked ? moderationResult.data.posting_lock_reason ?? 'Your account is currently restricted from posting.' : '')
          setWarnings((warningsResult.data ?? []) as UserWarning[])
          setWarningRemovalRequests((requestsResult.data ?? []) as WarningRemovalRequest[])
        }
      }
      let uploadsQuery = supabase.from('scripts')
        .select('id,title,game_name,description,views,created_at,visibility')
        .eq('author_id', userProfile.id).order('created_at', { ascending: false })
      if (!viewingOwnProfile) uploadsQuery = uploadsQuery.eq('visibility', 'public')
      const { data: uploads, error: uploadsError } = await uploadsQuery.limit(50)
      if (uploadsError) {
        if (active) { setError(true); setStatus(uploadsError.message); setBusy(false) }
        return
      }
      const ownScripts = (uploads ?? []) as UserScript[]
      const ids = ownScripts.map((script) => script.id)
      const [likeCount, viewCount, likesResult, savedResult] = await Promise.all([
        ids.length ? supabase.from('script_likes').select('script_id', { count: 'exact', head: true }).in('script_id', ids).eq('value', 1) : Promise.resolve({ count: 0, error: null }),
        Promise.resolve(ownScripts.reduce((sum, script) => sum + Number(script.views), 0)),
        supabase.from('script_likes').select('script_id').eq('user_id', userProfile.id).eq('value', 1),
        viewingOwnProfile ? supabase.from('saved_scripts').select('script_id').eq('user_id', userProfile.id) : Promise.resolve({ data: [], error: null }),
      ])
      const listError = likesResult.error ?? savedResult.error
      if (listError) {
        if (active) { setError(true); setStatus(listError.message); setBusy(false) }
        return
      }
      const likedIds = (likesResult.data ?? []).map((like) => like.script_id)
      const { data: likedRows, error: likedError } = likedIds.length
        ? await supabase.from('scripts').select('id,title,game_name,description,views,created_at').in('id', likedIds).eq('visibility', 'public').limit(50)
        : { data: [], error: null }
      if (likedError) {
        if (active) { setError(true); setStatus(likedError.message); setBusy(false) }
        return
      }
      const savedIds = (savedResult.data ?? []).map((item) => item.script_id)
      const { data: savedRows, error: savedScriptsError } = savedIds.length
        ? await supabase.from('scripts').select('id,title,game_name,description,views,created_at,visibility').in('id', savedIds).limit(50)
        : { data: [], error: null }
      if (savedScriptsError) {
        if (active) { setError(true); setStatus(savedScriptsError.message); setBusy(false) }
        return
      }
      if (active) {
        setScripts(ownScripts)
        setLikedScripts((likedRows ?? []) as UserScript[])
        setSavedScripts((savedRows ?? []) as UserScript[])
        setTotalLikes(likeCount.count ?? 0)
        setTotalViews(viewCount)
        setBusy(false)
      }
    }
    void load()
    return () => { active = false }
  }, [usernameQuery])

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !session || !profile || profile.id !== session.id) return
    const form = new FormData(event.currentTarget)
    let avatarUrl = profile.avatar_url
    let bannerUrl = profile.banner_url
    const avatarFile = form.get('avatar_file')
    if (avatarFile instanceof File && avatarFile.size > 0) {
      const upload = await uploadProfileImage(avatarFile, session.id, 'avatar')
      if (upload.error) { setError(true); setStatus(upload.error); return }
      avatarUrl = upload.url
    }
    const bannerFile = form.get('banner_file')
    if (bannerFile instanceof File && bannerFile.size > 0) {
      const upload = await uploadProfileImage(bannerFile, session.id, 'banner')
      if (upload.error) { setError(true); setStatus(upload.error); return }
      bannerUrl = upload.url
    }
    const updates = {
      username: String(form.get('username') ?? '').trim(),
      bio: String(form.get('bio') ?? '').trim(),
      avatar_url: avatarUrl,
      banner_url: bannerUrl,
    }
    const { data, error: updateError } = await supabase.from('profiles').update(updates)
      .eq('id', session.id).select('id,username,bio,avatar_url,banner_url,social_links,created_at,role,verified').single()
    if (updateError) { setError(true); setStatus(profileUpdateErrorMessage(updateError)); return }
    setProfile(data as Profile)
    setStatus('Profile updated.')
    setError(false)
  }

  const deleteOwnScript = async (script: UserScript) => {
    if (!supabase || !isOwner) return
    if (!window.confirm(`Permanently delete "${script.title}"? This cannot be undone.`)) return
    const { data, error: deleteError } = await supabase.from('scripts').delete().eq('id', script.id).select('id').maybeSingle()
    if (deleteError) { setError(true); setStatus(deleteError.message); return }
    if (!data) { setError(true); setStatus('This script could not be deleted. Refresh your profile and try again.'); return }
    const remaining = scripts.filter((item) => item.id !== script.id)
    setScripts(remaining)
    setTotalViews(remaining.reduce((total, item) => total + Number(item.views), 0))
    const remainingIds = remaining.map((item) => item.id)
    const likesResult = remainingIds.length
      ? await supabase.from('script_likes').select('script_id', { count: 'exact', head: true }).in('script_id', remainingIds).eq('value', 1)
      : { count: 0, error: null }
    if (likesResult.error) { setError(true); setStatus(`Script deleted, but profile stats could not be refreshed: ${likesResult.error.message}`); return }
    setTotalLikes(likesResult.count ?? 0)
    setStatus('Your script was deleted.')
    setError(false)
  }

  const requestWarningRemoval = async (event: FormEvent<HTMLFormElement>, warning: UserWarning) => {
    event.preventDefault()
    if (!supabase || !session) return
    const requestMessage = removalReasons[warning.id]?.trim() ?? ''
    setRequestingWarningId(warning.id)
    const { data, error: requestError } = await supabase.rpc('request_warning_removal', {
      target_warning_id: warning.id,
      request_details: requestMessage,
    })
    setRequestingWarningId('')
    if (requestError) { setError(true); setStatus(requestError.message); return }
    setWarningRemovalRequests((current) => [{
      id: data,
      warning_id: warning.id,
      status: 'pending',
      request_message: requestMessage,
      admin_note: null,
      created_at: new Date().toISOString(),
    }, ...current])
    setRemovalReasons((current) => ({ ...current, [warning.id]: '' }))
    setStatus('Your warning removal request was sent to the moderators for review.')
    setError(false)
  }

  const toggleProfileFollow = async () => {
    if (!supabase || !session || !profile || profile.id === session.id || followBusy) return
    setFollowBusy(true)
    setStatus('')
    setError(false)
    const result = isFollowingProfile
      ? await supabase.from('creator_follows').delete().eq('follower_id', session.id).eq('followed_id', profile.id)
      : await supabase.from('creator_follows').insert({ follower_id: session.id, followed_id: profile.id })
    setFollowBusy(false)
    if (result.error) {
      setError(true)
      setStatus(explainSupabaseError(result.error))
      return
    }
    setIsFollowingProfile(!isFollowingProfile)
    setFollowerCount((count) => Math.max(0, count + (isFollowingProfile ? -1 : 1)))
  }

  const isOwner = Boolean(session && profile && session.id === profile.id)
  const rows = activeTab === 'uploads' ? scripts : activeTab === 'liked' ? likedScripts : savedScripts
  return (
    <PageFrame current="profile">
      <section className="profile-page">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        {busy ? <div className="page-loading">Loading profile…</div> : profile ? (
          <>
            <header className="profile-hero-card">
              <div className="profile-banner" style={profile.banner_url ? { backgroundImage: `linear-gradient(90deg, #09090b99, #09090b22), url("${profile.banner_url}")` } : undefined} />
              <div className="profile-avatar-large">
                {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.username.slice(0, 1).toUpperCase()}
              </div>
              <div className="profile-overview">
                <div className="standalone-eyebrow">CREATOR PROFILE</div>
                <h1>{profile.username} {profile.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{profile.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</h1>
                <p>{profile.bio || 'This creator has not added a bio yet.'}</p>
                <SocialLinks links={profile.social_links} />
                <span>Member since {new Date(profile.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}</span>
              </div>
              {isOwner ? <span className="profile-owner-badge"><BadgeCheck size={15} /> Your profile</span>
                : session
                  ? <button className={`profile-follow-button ${isFollowingProfile ? 'following' : ''}`} type="button" disabled={followBusy} onClick={toggleProfileFollow}>
                    {isFollowingProfile ? <UserRoundCheck size={15} /> : <UserPlus size={15} />}
                    {followBusy ? 'Please wait…' : isFollowingProfile ? 'Following' : 'Follow'}
                  </button>
                  : <a className="profile-follow-button" href="/login"><UserPlus size={15} /> Log in to follow</a>}
            </header>
            <div className="profile-stats">
              <div><strong>{scripts.length}</strong><span>Scripts uploaded</span></div>
              <div><strong>{totalLikes}</strong><span>Likes received</span></div>
              <div><strong>{totalViews.toLocaleString()}</strong><span>Total views</span></div>
              <div><strong>{followerCount.toLocaleString()}</strong><span>Followers</span></div>
              <div><strong>{followingCount.toLocaleString()}</strong><span>Following</span></div>
            </div>
            {isOwner && postingLockReason && <div className="page-notice page-notice-error">Posting is locked for this account. {postingLockReason}</div>}
            {isOwner && (
              <form className="profile-edit-card" onSubmit={saveProfile}>
                <div><h2>Edit profile</h2><p>Update your public creator details.</p></div>
                <label>Username<input name="username" required minLength={3} maxLength={24} defaultValue={profile.username} /></label>
                <label>Biography<textarea name="bio" maxLength={280} defaultValue={profile.bio} placeholder="A short introduction (280 characters max)" /></label>
                <label><span><ImagePlus size={14} /> Profile icon <small>JPG, PNG, WebP or GIF · up to 5 MB</small></span><input name="avatar_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
                <label><span><ImagePlus size={14} /> Profile banner <small>JPG, PNG, WebP or GIF · up to 5 MB</small></span><input name="banner_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
                <button className="page-primary-button" type="submit"><ImagePlus size={15} /> Save profile</button>
              </form>
            )}
            {isOwner && warnings.length > 0 && <section className="profile-warnings"><h2>Account warnings</h2>{warnings.map((warning) => {
              const removalRequest = warningRemovalRequests.find((request) => request.warning_id === warning.id)
              return <article key={warning.id}><b>Community warning</b><time>{new Date(warning.created_at).toLocaleString()}</time><p>{warning.reason}</p>
                {removalRequest?.status === 'pending'
                  ? <p className="warning-request-status">Removal request pending review.</p>
                  : <form className="warning-removal-form" onSubmit={(event) => void requestWarningRemoval(event, warning)}>
                    {removalRequest?.status === 'denied' && <p className="warning-request-status">Your previous request was not approved.{removalRequest.admin_note ? ` ${removalRequest.admin_note}` : ''}</p>}
                    <label>Request removal<textarea value={removalReasons[warning.id] ?? ''} onChange={(event) => setRemovalReasons((current) => ({ ...current, [warning.id]: event.target.value }))} minLength={5} maxLength={1000} required placeholder="Explain why you believe this warning should be removed." /></label>
                    <button className="page-secondary-button" type="submit" disabled={requestingWarningId === warning.id}>{requestingWarningId === warning.id ? 'Sending…' : 'Request removal'}</button>
                  </form>}
              </article>
            })}</section>}
            <div className="profile-list-heading">
              <div><span className="standalone-eyebrow">CREATOR ACTIVITY</span><h2>Scripts</h2></div>
              <div className="profile-tabs"><button className={activeTab === 'uploads' ? 'selected' : ''} onClick={() => setActiveTab('uploads')}>Uploads</button><button className={activeTab === 'liked' ? 'selected' : ''} onClick={() => setActiveTab('liked')}>Liked scripts</button>{isOwner && <button className={activeTab === 'saved' ? 'selected' : ''} onClick={() => setActiveTab('saved')}>Favorites</button>}</div>
            </div>
            <div className="profile-script-list">
              {rows.map((script) => <article className="profile-script-row" key={script.id}>
                <a className="profile-script-open" href={`/script?id=${encodeURIComponent(script.id)}`}><span className="profile-script-icon"><Code2 size={18} /></span><span className="profile-script-info"><b>{script.title}</b><small>{script.game_name} · {new Date(script.created_at).toLocaleDateString()} {script.visibility === 'private' ? '· Private' : ''}</small></span><span className="profile-script-views">{Number(script.views).toLocaleString()} views</span><ArrowRight size={16} /></a>
                {isOwner && activeTab === 'uploads' && <><a className="page-secondary-link" href={`/upload?id=${encodeURIComponent(script.id)}`}><Pencil size={14} /> Edit</a><button className="page-danger-button" onClick={() => deleteOwnScript(script)}><Trash2 size={14} /> Delete</button></>}
              </article>)}
              {!rows.length && <div className="profile-empty">No {activeTab === 'uploads' ? 'uploads' : activeTab === 'liked' ? 'liked public scripts' : 'favorites'} to show.</div>}
            </div>
          </>
        )         : <div className="profile-empty-page"><UserRound size={26} /><h1>{error ? 'Database setup required' : 'Profile unavailable'}</h1><p>{status}</p>{!session && <a className="page-primary-link" href="/login">Log in <ArrowRight size={15} /></a>}</div>}
        {status && profile && <Notice error={error}>{status}</Notice>}
      </section>
    </PageFrame>
  )
}

type DashboardSection = 'dashboard' | 'settings' | 'uploads' | 'analytics'

export function DashboardPage({ section = 'dashboard' }: { section?: DashboardSection }) {
  const isAdmin = useIsAdmin()
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [creatorData, setCreatorData] = useState<{ scripts: CreatorScript[]; likesByScript: Record<string, number> }>({ scripts: [], likesByScript: {} })
  const [scriptsLoading, setScriptsLoading] = useState(section !== 'settings')
  const [scriptsStatus, setScriptsStatus] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [uploadQuery, setUploadQuery] = useState('')
  const [uploadFilter, setUploadFilter] = useState('all')
  const [deletingScript, setDeletingScript] = useState('')
  const [scriptStatus, setScriptStatus] = useState('')
  const [scriptError, setScriptError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [accountSaving, setAccountSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [accountStatus, setAccountStatus] = useState('')
  const [accountError, setAccountError] = useState(false)

  useEffect(() => {
    if (section === 'dashboard' && window.location.hash === '#settings') window.location.replace('/settings')
  }, [section])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) {
        setError(true)
        setStatus('Supabase is not configured.')
        setLoading(false)
        return
      }
      const { data: authData, error: authError } = await supabase.auth.getSession()
      if (!active) return
      if (authError) {
        setError(true)
        setStatus(authError.message)
        setLoading(false)
        return
      }
      const currentSession = authData.session
      if (!currentSession) {
        setLoading(false)
        return
      }
      setSession({ id: currentSession.user.id, email: currentSession.user.email })
      const { data, error: profileError } = await supabase.from('profiles')
        .select('id,username,bio,avatar_url,banner_url,social_links,created_at,role,verified')
        .eq('id', currentSession.user.id).maybeSingle()
      if (!active) return
      if (profileError) {
        setError(true)
        setStatus(explainSupabaseError(profileError))
      } else if (!data) {
        setError(true)
        setStatus('Your account profile could not be found.')
      } else {
        setProfile(data as Profile)
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !session || section === 'settings') return
    let active = true
    let inFlight = false
    const refresh = async () => {
      if (inFlight) return
      inFlight = true
      setScriptsLoading(true)
      try {
        const data = await loadCreatorScripts(client, session.id)
        if (active) {
          setCreatorData(data)
          setScriptsStatus('')
          setLastUpdated(new Date())
        }
      } catch (loadError) {
        if (active) setScriptsStatus(loadError instanceof Error ? loadError.message : 'Could not load your uploads.')
      } finally {
        inFlight = false
        if (active) setScriptsLoading(false)
      }
    }
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 60000)
    const onFocus = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('focus', onFocus)
    void refresh()
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('focus', onFocus)
    }
  }, [session?.id, section, refreshKey])

  const deleteOwnScript = async (script: CreatorScript) => {
    if (!supabase || !session || deletingScript) return
    if (!window.confirm(`Permanently delete "${script.title}"? This cannot be undone.`)) return
    setDeletingScript(script.id)
    setScriptStatus('')
    setScriptError(false)
    const { data, error: deleteError } = await supabase.from('scripts').delete().eq('id', script.id).eq('author_id', session.id).select('id').maybeSingle()
    setDeletingScript('')
    if (deleteError || !data) {
      setScriptError(true)
      setScriptStatus(deleteError ? explainSupabaseError(deleteError) : 'This script could not be deleted. Refresh your uploads and try again.')
      return
    }
    setCreatorData((current) => {
      const likesByScript = { ...current.likesByScript }
      delete likesByScript[script.id]
      return { scripts: current.scripts.filter((item) => item.id !== script.id), likesByScript }
    })
    setRefreshKey((key) => key + 1)
    setScriptStatus(`"${script.title}" was deleted.`)
  }

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !session || !profile) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const username = String(form.get('username') ?? '').trim()
    if (username.length < 3 || username.length > 24) {
      setError(true)
      setStatus('Your username must be between 3 and 24 characters.')
      return
    }
    const socialLinks: SocialLinks = {}
    for (const platform of socialPlatforms) {
      const value = String(form.get(`social_${platform.key}`) ?? '').trim()
      if (!value) continue
      const url = safeSocialUrl(platform.key, value)
      if (!url) {
        setError(true)
        setStatus(`Enter a valid HTTPS ${platform.label} URL.`)
        return
      }
      socialLinks[platform.key] = url
    }
    setSaving(true)
    setStatus('')
    setError(false)
    let avatarUrl = profile.avatar_url
    let bannerUrl = profile.banner_url
    const uploadedPaths: string[] = []
    const avatarFile = form.get('avatar_file')
    if (avatarFile instanceof File && avatarFile.size > 0) {
      const upload = await uploadProfileImage(avatarFile, session.id, 'avatar')
      if (upload.error || !upload.url) {
        setSaving(false)
        setError(true)
        setStatus(upload.error ?? 'The avatar upload did not return a URL.')
        return
      }
      avatarUrl = upload.url
      if (upload.path) uploadedPaths.push(upload.path)
    }
    const bannerFile = form.get('banner_file')
    if (bannerFile instanceof File && bannerFile.size > 0) {
      const upload = await uploadProfileImage(bannerFile, session.id, 'banner')
      if (upload.error || !upload.url) {
        const cleanup = uploadedPaths.length ? await supabase.storage.from('profile-media').remove(uploadedPaths) : null
        setSaving(false)
        setError(true)
        const uploadMessage = upload.error ?? 'The banner upload did not return a URL.'
        setStatus(cleanup?.error ? `${uploadMessage} The previously uploaded image could not be cleaned up: ${cleanup.error.message}` : uploadMessage)
        return
      }
      bannerUrl = upload.url
      if (upload.path) uploadedPaths.push(upload.path)
    }
    const { data, error: updateError } = await supabase.from('profiles').update({
      username,
      bio: String(form.get('bio') ?? '').trim(),
      avatar_url: avatarUrl,
      banner_url: bannerUrl,
      social_links: socialLinks,
    }).eq('id', session.id).select('id,username,bio,avatar_url,banner_url,social_links,created_at,role,verified').single()
    setSaving(false)
    if (updateError) {
      const cleanup = uploadedPaths.length ? await supabase.storage.from('profile-media').remove(uploadedPaths) : null
      setError(true)
      const message = profileUpdateErrorMessage(updateError)
      setStatus(cleanup?.error
        ? `${message} The newly uploaded image could not be cleaned up: ${cleanup.error.message}`
        : message)
      return
    }
    setProfile(data as Profile)
    setFormKey((key) => key + 1)
    setStatus('Your profile settings were saved.')
  }

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !session) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const password = String(form.get('new_password') ?? '')
    const confirmation = String(form.get('confirm_password') ?? '')
    if (password.length < 8) {
      setAccountError(true)
      setAccountStatus('Your password must be at least 8 characters.')
      return
    }
    if (password !== confirmation) {
      setAccountError(true)
      setAccountStatus('The passwords do not match.')
      return
    }
    setAccountSaving(true)
    setAccountError(false)
    setAccountStatus('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setAccountError(true)
        setAccountStatus(updateError.message)
        return
      }
      formElement.reset()
      setAccountStatus('Your password has been updated.')
    } catch (updateError) {
      setAccountError(true)
      setAccountStatus(updateError instanceof Error ? updateError.message : 'Password update failed.')
    } finally {
      setAccountSaving(false)
    }
  }

  const deleteAccount = async () => {
    if (!supabase || !session) return
    const confirmation = window.prompt('This permanently deletes your account, scripts, comments, and profile. Type DELETE to confirm.')
    if (confirmation !== 'DELETE') return
    setDeleting(true)
    setStatus('')
    setError(false)
    const { data, error: deleteError } = await supabase.functions.invoke('delete-account', { body: { confirmation } })
    setDeleting(false)
    if (deleteError) {
      let message = deleteError.message
      if ('context' in deleteError && deleteError.context instanceof Response) {
        const errorBody = await deleteError.context.json() as { error?: string }
        if (errorBody.error) message = errorBody.error
      } else if (deleteError.name === 'FunctionsFetchError') {
        message = 'Could not reach the account deletion service. Deploy supabase/functions/delete-account to your Supabase project.'
      }
      setError(true)
      setStatus(message)
      return
    }
    if (data?.error) {
      setError(true)
      setStatus(data.error)
      return
    }
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
    if (signOutError) {
      setError(true)
      setStatus(`Your account was deleted, but this browser session could not be cleared: ${signOutError.message}`)
      return
    }
    window.location.assign('/home')
  }

  const metrics = creatorScriptMetrics(creatorData)
  const rankedScripts = rankCreatorScripts(creatorData)
  const filteredScripts = filterCreatorScripts(creatorData.scripts, uploadQuery, uploadFilter)
  const heading = section === 'settings' ? 'Settings' : section === 'uploads' ? 'Your uploads' : section === 'analytics' ? 'Analytics' : `Hello, ${profile?.username ?? 'creator'}`
  const description = section === 'settings' ? 'Manage your profile, account security, and personal data.'
    : section === 'uploads' ? 'Manage your published and private scripts in one place.'
      : section === 'analytics' ? 'See how your scripts are performing across the community.'
        : 'See what’s happening with your scripts and manage your creator account.'
  const statCards = <>
    <div><span><Upload size={16} /> Uploads</span><strong>{scriptsLoading && !lastUpdated ? '—' : metrics.uploads.toLocaleString()}</strong><small>{metrics.publicUploads.toLocaleString()} public · {metrics.privateUploads.toLocaleString()} private</small></div>
    <div><span><Eye size={16} /> Total views</span><strong>{scriptsLoading && !lastUpdated ? '—' : metrics.views.toLocaleString()}</strong><small>Across all your scripts</small></div>
    <div><span><Heart size={16} /> Likes received</span><strong>{scriptsLoading && !lastUpdated ? '—' : metrics.likes.toLocaleString()}</strong><small>Positive reactions from creators</small></div>
  </>
  const scriptRows = (items: CreatorScript[], manage = false) => <div className="dashboard-script-list">
    {items.map((script) => <article className="dashboard-script-row" key={script.id}>
      <a className="dashboard-script-open" href={`/script?id=${encodeURIComponent(script.id)}`}><span className="profile-script-icon"><Code2 size={18} /></span><span className="profile-script-info"><b>{script.title}</b><small>{script.game_name} · {new Date(script.created_at).toLocaleDateString()}</small></span></a>
      <span className={`dashboard-script-badge ${script.moderation_status === 'banned' ? 'hidden' : script.visibility}`}>{script.moderation_status === 'banned' ? 'Hidden' : script.visibility === 'private' ? 'Private' : 'Public'}</span>
      <span className="dashboard-script-count"><Eye size={13} /> {Number(script.views).toLocaleString()}<span> views</span></span>
      <span className="dashboard-script-count"><Heart size={13} /> {(creatorData.likesByScript[script.id] ?? 0).toLocaleString()}<span> likes</span></span>
      {manage && <div className="dashboard-script-actions"><a className="page-secondary-link" href={`/upload?id=${encodeURIComponent(script.id)}`}><Pencil size={14} /> Edit</a><button className="page-danger-button" type="button" disabled={Boolean(deletingScript)} onClick={() => void deleteOwnScript(script)}><Trash2 size={14} /> {deletingScript === script.id ? 'Deleting…' : 'Delete'}</button></div>}
    </article>)}
  </div>

  return (
    <PageFrame current={section}>
      <section className="dashboard-page">
        {loading ? <div className="page-loading">Loading your workspace…</div>
          : !session ? <div className="admin-gate"><LockKeyhole size={26} /><h2>Sign in to continue</h2><p>Your dashboard, uploads, analytics, and account settings are available after you log in.</p><a className="page-primary-link" href="/login">Log in <ArrowRight size={15} /></a></div>
            : !profile ? <div className="admin-gate"><ShieldAlert size={26} /><h2>Dashboard unavailable</h2><p>{status || 'Your account profile could not be loaded.'}</p></div>
              : <>
                <header className="dashboard-page-heading">
                  <span className="standalone-eyebrow"><LayoutDashboard size={14} /> CREATOR DASHBOARD</span>
                  <h1>{heading} {section === 'dashboard' && profile.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{section === 'dashboard' && profile.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</h1>
                  <p>{description}</p>
                </header>
                <div className="dashboard-layout">
                  <aside className="dashboard-sidebar" aria-label="Dashboard navigation">
                    <span className="dashboard-sidebar-label">WORKSPACE</span>
                    <a href="/dashboard" className={section === 'dashboard' ? 'current' : ''} aria-current={section === 'dashboard' ? 'page' : undefined}><LayoutDashboard size={16} /> Overview</a>
                    <a href="/uploads" className={section === 'uploads' ? 'current' : ''} aria-current={section === 'uploads' ? 'page' : undefined}><Code2 size={16} /> Your uploads</a>
                    <a href="/analytics" className={section === 'analytics' ? 'current' : ''} aria-current={section === 'analytics' ? 'page' : undefined}><ChartNoAxesCombined size={16} /> Analytics</a>
                    <a href="/upload"><Upload size={16} /> Upload</a>
                    <a href="/upload-key"><KeyRound size={16} /> Key uploads</a>
                    {isAdmin && <a href="/admin"><ShieldAlert size={16} /> Admin panel</a>}
                    <a href="/settings" className={section === 'settings' ? 'current' : ''} aria-current={section === 'settings' ? 'page' : undefined}><Settings size={16} /> Settings</a>
                  </aside>
                  <div className="dashboard-content">
                    {section === 'dashboard' && <section className="dashboard-welcome-card" id="overview">
                      <div className="dashboard-welcome-profile">
                        <span className="dashboard-avatar">{profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.username.slice(0, 1).toUpperCase()}</span>
                        <div><h2>Welcome back, {profile.username} {profile.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{profile.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</h2><p>{profile.bio || 'Add a short bio in Settings to introduce yourself.'}</p></div>
                      </div>
                      <a className="page-secondary-link" href="/profile">View public profile <ArrowRight size={14} /></a>
                    </section>}
                    {section === 'dashboard' && <section className="dashboard-quick-links" aria-label="Quick actions">
                      <a href="/upload"><Upload size={18} /><span><b>Upload a script</b><small>Share something with the community.</small></span><ArrowRight size={15} /></a>
                      <a href="/uploads"><Code2 size={18} /><span><b>Your uploads</b><small>View, edit, or delete your scripts.</small></span><ArrowRight size={15} /></a>
                      <a href="/analytics"><ChartNoAxesCombined size={18} /><span><b>Analytics</b><small>Track views and likes on your scripts.</small></span><ArrowRight size={15} /></a>
                      {isAdmin && <a href="/admin"><ShieldAlert size={18} /><span><b>Admin panel</b><small>Manage scripts, users, and reports.</small></span><ArrowRight size={15} /></a>}
                      <a href="/settings"><Settings size={18} /><span><b>Account settings</b><small>Update your profile or delete your account.</small></span><ArrowRight size={15} /></a>
                    </section>}
                    {section !== 'settings' && <div className="dashboard-data-toolbar"><span aria-live="polite">{scriptsLoading ? 'Refreshing activity…' : lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · refreshes automatically` : 'Loading activity…'}</span><button className="page-secondary-button" type="button" disabled={scriptsLoading} onClick={() => setRefreshKey((key) => key + 1)}><RefreshCw size={14} /> Refresh</button></div>}
                    {section !== 'settings' && scriptsStatus && <Notice error>{scriptsStatus}</Notice>}
                    {section !== 'settings' && <section className="dashboard-stats" aria-label="Your script activity">{statCards}</section>}
                    {section === 'dashboard' && <section className="dashboard-panel"><header><div><h2>Recent uploads</h2><p>Your latest scripts and how they’re doing.</p></div><a className="page-secondary-link" href="/uploads">Manage uploads <ArrowRight size={14} /></a></header>
                      {creatorData.scripts.length ? scriptRows(creatorData.scripts.slice(0, 5)) : <div className="dashboard-empty"><Code2 size={25} /><h3>{scriptsLoading ? 'Loading your uploads…' : 'Your first upload starts here'}</h3><p>{scriptsStatus ? 'Your uploads could not be loaded.' : 'Share a script with the community and see its activity here.'}</p>{!scriptsLoading && !scriptsStatus && <a className="page-primary-link" href="/upload"><Upload size={15} /> Upload a script</a>}</div>}
                    </section>}
                    {section === 'uploads' && <section className="dashboard-panel"><header><div><h2>Manage uploads</h2><p>Open a script, make changes, or permanently delete it.</p></div><a className="page-primary-link" href="/upload"><Upload size={15} /> Upload a script</a></header>
                      <div className="dashboard-upload-controls"><label><Search size={15} /><input type="search" placeholder="Search your uploads" aria-label="Search your uploads" value={uploadQuery} onChange={(event) => setUploadQuery(event.target.value)} /></label><label>Visibility<select value={uploadFilter} onChange={(event) => setUploadFilter(event.target.value)}><option value="all">All uploads</option><option value="public">Public</option><option value="private">Private</option><option value="hidden">Hidden by moderation</option></select></label></div>
                      {scriptStatus && <Notice error={scriptError}>{scriptStatus}</Notice>}
                      {filteredScripts.length ? scriptRows(filteredScripts, true) : <div className="dashboard-empty"><Code2 size={25} /><h3>{scriptsLoading && !creatorData.scripts.length ? 'Loading your uploads…' : scriptsStatus && !creatorData.scripts.length ? 'Uploads unavailable' : creatorData.scripts.length ? 'No matching uploads' : 'No uploads yet'}</h3><p>{creatorData.scripts.length ? 'Try another search or visibility filter.' : scriptsStatus ? 'Refresh to try loading your uploads again.' : 'Your published and private scripts will appear here.'}</p>{!creatorData.scripts.length && !scriptsLoading && !scriptsStatus && <a className="page-primary-link" href="/upload"><Upload size={15} /> Upload a script</a>}</div>}
                    </section>}
                    {section === 'analytics' && <section className="dashboard-panel"><header><div><h2>Script performance</h2><p>Ranked by views, then likes. Includes public and private uploads.</p></div><a className="page-secondary-link" href="/uploads">Manage uploads <ArrowRight size={14} /></a></header>
                      {rankedScripts.length ? <><div className="dashboard-performance-summary"><span><strong>{metrics.publicUploads.toLocaleString()}</strong> public</span><span><strong>{metrics.privateUploads.toLocaleString()}</strong> private</span><span><strong>{metrics.hiddenUploads.toLocaleString()}</strong> hidden by moderation</span></div>{scriptRows(rankedScripts)}</> : <div className="dashboard-empty"><ChartNoAxesCombined size={25} /><h3>{scriptsLoading ? 'Loading your analytics…' : 'No analytics yet'}</h3><p>{scriptsStatus ? 'Refresh to try loading your analytics again.' : 'Upload a script to start tracking views and likes.'}</p>{!scriptsLoading && !scriptsStatus && <a className="page-primary-link" href="/upload"><Upload size={15} /> Upload a script</a>}</div>}
                    </section>}
                    {section === 'settings' && <><section className="dashboard-settings" id="settings">
                      <header><h2>Profile settings</h2><p>Change your username, biography, images, and social links.</p></header>
                      <form className="profile-edit-card dashboard-settings-form" key={formKey} onSubmit={saveSettings}>
                        <label>Username<input name="username" required minLength={3} maxLength={24} defaultValue={profile.username} /></label>
                        <label>Biography<textarea name="bio" maxLength={280} defaultValue={profile.bio} placeholder="A short introduction (280 characters max)" /></label>
                        <label><span><ImagePlus size={14} /> Profile icon <small>JPG, PNG, WebP or GIF · up to 5 MB</small></span>{profile.avatar_url ? <span className="dashboard-image-preview"><img src={profile.avatar_url} alt="Current profile icon" /><small>Current icon saved. Choose a file only to replace it.</small></span> : <small className="dashboard-no-image">No icon saved yet.</small>}<input name="avatar_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
                        <label><span><ImagePlus size={14} /> Profile banner <small>JPG, PNG, WebP or GIF · up to 5 MB</small></span>{profile.banner_url ? <span className="dashboard-image-preview banner-preview"><img src={profile.banner_url} alt="Current profile banner" /><small>Current banner saved. Choose a file only to replace it.</small></span> : <small className="dashboard-no-image">No banner saved yet.</small>}<input name="banner_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
                        <div className="dashboard-social-fields"><h3>Social links</h3><p>Optional links shown on your public profile.</p>{socialPlatforms.map((platform) => <label key={platform.key}>{platform.label}<input name={`social_${platform.key}`} type="url" defaultValue={profile.social_links?.[platform.key] ?? ''} placeholder={platform.placeholder} /></label>)}</div>
                        <button className="page-primary-button" type="submit" disabled={saving}><Check size={15} /> {saving ? 'Saving…' : 'Save settings'}</button>
                      </form>
                      <div className="dashboard-account-settings">
                        <header><h3>Account security</h3><p>Update the email and password used to sign in.</p></header>
                        <div className="profile-edit-card dashboard-settings-form dashboard-email-change-disabled" aria-disabled="true">
                          <p className="dashboard-current-email">Current email: <strong>{session.email || 'Unavailable'}</strong></p>
                          <button className="page-secondary-button" type="button" disabled>Change email</button>
                          <p className="dashboard-email-change-note">Changing your email is currently unavailable.</p>
                        </div>
                        <form className="profile-edit-card dashboard-settings-form" onSubmit={changePassword}>
                          <label>New password<input name="new_password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /></label>
                          <label>Confirm new password<input name="confirm_password" type="password" required minLength={8} autoComplete="new-password" placeholder="Re-enter your new password" /></label>
                          <button className="page-secondary-button" type="submit" disabled={accountSaving}>{accountSaving ? 'Saving…' : 'Change password'}</button>
                        </form>
                        {accountStatus && <Notice error={accountError}>{accountStatus}</Notice>}
                      </div>
                    </section>
                    <section className="dashboard-danger-zone">
                      <div><h2>Delete account</h2><p>Permanently delete your account, profile, scripts, comments, and uploaded images. This cannot be undone.</p></div>
                      <button className="page-danger-button" type="button" onClick={() => void deleteAccount()} disabled={deleting}><Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete account'}</button>
                    </section></>}
                  </div>
                </div>
              </>}
        {status && <Notice error={error}>{status}</Notice>}
      </section>
    </PageFrame>
  )
}

type AdminScript = { id: string; title: string; game_name: string; views: number; featured: boolean; visibility: 'public' | 'private'; moderation_status: 'active' | 'banned'; thumbnail_url: string | null; created_at: string }
type AdminReport = { id: string; reason: string; status: string; created_at: string; script_id: string | null; comment_id: string | null; reporter_id: string }
type AdminUser = { id: string; username: string; role: string; verified: boolean; is_banned: boolean; ban_reason: string | null; posting_locked: boolean; posting_lock_reason: string | null; avatar_url: string | null; banner_url: string | null; created_at: string }

const scriptRemovalNote = 'Hi! Thanks for sharing your script with the community. It was removed from the library. If it wasn’t working as expected, you’re welcome to update it and submit it again when it’s ready. If you have any questions, please feel free to reach out. Thanks for understanding!'

export function AdminPage() {
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [scripts, setScripts] = useState<AdminScript[]>([])
  const [reports, setReports] = useState<AdminReport[]>([])
  const [counts, setCounts] = useState({ users: 0, scripts: 0, views: 0, reports: 0 })
  const [emailRecipientId, setEmailRecipientId] = useState('')
  const [emailSubject, setEmailSubject] = useState('')
  const [emailText, setEmailText] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState('')
  const [emailError, setEmailError] = useState(false)
  const [noteUsername, setNoteUsername] = useState('')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteText, setNoteText] = useState(scriptRemovalNote)
  const [sendingNote, setSendingNote] = useState(false)
  const [noteStatus, setNoteStatus] = useState('')
  const [noteError, setNoteError] = useState(false)

  const loadDashboard = async () => {
    if (!supabase) return
    const [usersResult, moderationResult, scriptsResult, viewsResult, reportsResult] = await Promise.all([
      supabase.from('profiles').select('id,username,role,verified,avatar_url,banner_url,created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(50),
      supabase.from('account_moderation').select('user_id,is_banned,ban_reason,posting_locked,posting_lock_reason').limit(200),
      supabase.from('scripts').select('id,title,game_name,views,featured,visibility,moderation_status,thumbnail_url,created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(50),
      supabase.rpc('admin_dashboard_stats'),
      supabase.from('reports').select('id,reason,status,created_at,script_id,comment_id,reporter_id').order('created_at', { ascending: false }).limit(50),
    ])
    const failed = usersResult.error ?? moderationResult.error ?? scriptsResult.error ?? viewsResult.error ?? reportsResult.error
    if (failed) { setError(true); setStatus(explainSupabaseError(failed)); return }
    const moderationByUser = new Map((moderationResult.data ?? []).map((row) => [row.user_id, row]))
    const userRows = (usersResult.data ?? []).map((user) => {
      const moderation = moderationByUser.get(user.id)
      return {
        ...user,
        is_banned: moderation?.is_banned ?? false,
        ban_reason: moderation?.ban_reason ?? null,
        posting_locked: moderation?.posting_locked ?? false,
        posting_lock_reason: moderation?.posting_lock_reason ?? null,
      }
    }) as AdminUser[]
    const scriptRows = (scriptsResult.data ?? []) as AdminScript[]
    const reportRows = (reportsResult.data ?? []) as AdminReport[]
    setUsers(userRows)
    setScripts(scriptRows)
    setReports(reportRows)
    setCounts({
      users: usersResult.count ?? userRows.length,
      scripts: scriptsResult.count ?? scriptRows.length,
      views: Number(viewsResult.data?.[0]?.total_views ?? 0),
      reports: Number(viewsResult.data?.[0]?.open_reports ?? reportRows.filter((report) => report.status === 'open').length),
    })
  }

  useEffect(() => {
    let active = true
    const verify = async () => {
      if (!supabase) { setLoading(false); return }
      const { data: authData, error: authError } = await supabase.auth.getSession()
      if (authError) { if (active) { setError(true); setStatus(authError.message); setLoading(false) }; return }
      const authSession = authData.session
      if (!authSession) { if (active) { setLoading(false) }; return }
      const current = { id: authSession.user.id, email: authSession.user.email }
      const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', current.id).single()
      if (profileError) { if (active) { setError(true); setStatus(explainSupabaseError(profileError)); setLoading(false) }; return }
      if (profile.role !== 'admin') { if (active) { setSession(current); setLoading(false) }; return }
      if (active) {
        setSession(current)
        setAuthorized(true)
        await loadDashboard()
        setLoading(false)
      }
    }
    void verify()
    return () => { active = false }
  }, [])

  const mutate = async (action: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    setStatus('')
    setError(false)
    const result = await action()
    if (result.error) { setError(true); setStatus(result.error.message); return }
    setStatus(success)
    await loadDashboard()
  }

  const deleteScript = async (script: AdminScript) => {
    if (!window.confirm(`Permanently delete "${script.title}" and send its creator a polite private note? This cannot be undone.`) || !supabase) return
    await mutate(() => supabase!.rpc('admin_delete_script', { target_script_id: script.id }), 'Script deleted and a private note was sent to its creator.')
  }

  const sendScriptNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || sendingNote) return
    const username = noteUsername.trim()
    const title = noteTitle.trim()
    const note = noteText.trim()
    if (!username || note.length < 5 || note.length > 2000 || title.length > 100) {
      setNoteError(true)
      setNoteStatus('Enter a creator username, an optional script title up to 100 characters, and a note between 5 and 2000 characters.')
      return
    }
    setSendingNote(true)
    setNoteStatus('')
    setNoteError(false)
    const { error: sendError } = await supabase.rpc('admin_send_script_note', {
      target_username: username,
      script_title: title || null,
      note,
    })
    setSendingNote(false)
    if (sendError) {
      setNoteError(true)
      setNoteStatus(explainSupabaseError(sendError))
      return
    }
    setNoteStatus(`A private script note was sent to ${username}.`)
    setNoteUsername('')
    setNoteTitle('')
    setNoteText(scriptRemovalNote)
  }

  const setFeatured = async (script: AdminScript) => {
    if (!supabase) return
    await mutate(() => supabase!.from('scripts').update({ featured: !script.featured }).eq('id', script.id), script.featured ? 'Script removed from trending.' : 'Script added to trending.')
  }

  const setScriptModeration = async (script: AdminScript) => {
    if (!supabase) return
    const banned = script.moderation_status !== 'banned'
    await mutate(
      () => supabase!.from('scripts').update({ moderation_status: banned ? 'banned' : 'active' }).eq('id', script.id),
      banned ? 'Script hidden from the public library.' : 'Script restored to the public library.',
    )
  }

  const setVerified = async (user: AdminUser) => {
    if (!supabase) return
    await mutate(
      () => supabase!.from('profiles').update({ verified: !user.verified }).eq('id', user.id),
      user.verified ? 'Verification badge removed.' : 'Creator verified.',
    )
  }

  const setAdminRole = async (user: AdminUser) => {
    if (!supabase) return
    const nextRole = user.role === 'admin' ? 'user' : 'admin'
    if (user.id === session?.id && nextRole === 'user') {
      setError(true)
      setStatus('You cannot remove your own administrator access.')
      return
    }
    const action = nextRole === 'admin' ? 'grant administrator access to' : 'remove administrator access from'
    if (!window.confirm(`Are you sure you want to ${action} ${user.username}?`)) return
    await mutate(
      () => supabase!.from('profiles').update({ role: nextRole }).eq('id', user.id),
      nextRole === 'admin' ? `${user.username} is now an administrator.` : `${user.username} is no longer an administrator.`,
    )
  }

  const removeProfileImage = async (user: AdminUser, field: 'avatar_url' | 'banner_url') => {
    if (!supabase) return
    const imageUrl = user[field]
    if (!imageUrl) return
    const marker = '/storage/v1/object/public/profile-media/'
    const markerIndex = imageUrl.indexOf(marker)
    if (markerIndex >= 0) {
      const objectPath = decodeURIComponent(imageUrl.slice(markerIndex + marker.length))
      const { error: storageError } = await supabase.storage.from('profile-media').remove([objectPath])
      if (storageError) { setError(true); setStatus(`Could not remove stored image: ${storageError.message}`); return }
    }
    const label = field === 'avatar_url' ? 'avatar' : 'banner'
    await mutate(
      () => supabase!.from('profiles').update({ [field]: null }).eq('id', user.id),
      `Profile ${label} removed.`,
    )
  }

  const removeScriptThumbnail = async (script: AdminScript) => {
    if (!supabase || !script.thumbnail_url) return
    await mutate(() => supabase!.from('scripts').update({ thumbnail_url: null }).eq('id', script.id), 'Script thumbnail removed.')
  }

  const resolveReport = async (report: AdminReport) => {
    if (!supabase) return
    await mutate(() => supabase!.from('reports').update({ status: 'reviewed' }).eq('id', report.id), 'Report marked reviewed.')
  }

  const sendAdminEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !emailRecipientId) return
    setSendingEmail(true)
    setEmailStatus('')
    setEmailError(false)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-send-email', {
        body: { recipientUserId: emailRecipientId, subject: emailSubject.trim(), text: emailText.trim() },
      })
      if (invokeError) {
        let message = invokeError.message
        if ('context' in invokeError && invokeError.context instanceof Response) {
          const responseBody = await invokeError.context.json() as { error?: string }
          if (responseBody.error) message = responseBody.error
        }
        setEmailError(true)
        setEmailStatus(message)
        return
      }
      if (data?.error) {
        setEmailError(true)
        setEmailStatus(data.error)
        return
      }
      const recipient = users.find((user) => user.id === emailRecipientId)
      setEmailStatus(`Email sent to ${recipient?.username ?? 'the selected user'}.`)
      setEmailSubject('')
      setEmailText('')
    } catch (sendError) {
      setEmailError(true)
      setEmailStatus(sendError instanceof Error ? sendError.message : 'Email could not be sent.')
    } finally {
      setSendingEmail(false)
    }
  }

  return (
    <PageFrame current="admin">
      <section className="admin-page">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        <div className="admin-page-heading"><div><span className="standalone-eyebrow"><LayoutDashboard size={14} /> ADMINISTRATION</span><h1>Admin dashboard</h1><p>Moderate the community and review platform activity.</p></div><span className="admin-secure"><LockKeyhole size={15} /> Protected</span></div>
        {!isSupabaseConfigured ? <Notice error>Supabase is not configured. Admin data and controls are unavailable.</Notice>
          : loading ? <div className="page-loading">Verifying administrator access…</div>
            : !session ? <div className="admin-gate"><LockKeyhole size={26} /><h2>Sign in required</h2><p>Log in with an administrator account to continue.</p><a className="page-primary-link" href="/login">Log in <ArrowRight size={15} /></a></div>
              : !authorized ? <div className="admin-gate"><ShieldAlert size={26} /><h2>Administrator access only</h2><p>This account does not have the administrator role.</p><a className="page-secondary-link" href="/home">Return home</a></div>
                : <>
                  {status && <Notice error={error}>{status}</Notice>}
                  <div className="admin-stat-grid">
                    <div><span>Registered users</span><strong>{counts.users.toLocaleString()}</strong></div>
                    <div><span>Total scripts</span><strong>{counts.scripts.toLocaleString()}</strong></div>
                    <div><span>Total views</span><strong>{counts.views.toLocaleString()}</strong></div>
                    <div><span>Open reports</span><strong>{counts.reports.toLocaleString()}</strong></div>
                  </div>
                  <section className="admin-section"><div className="admin-section-heading"><div><h2>Reports</h2><p>Review user-submitted content reports.</p></div><ShieldAlert size={19} /></div>
                    {reports.filter((report) => report.status === 'open').length ? reports.filter((report) => report.status === 'open').map((report) => <article className="admin-report-row" key={report.id}><div><b>{report.script_id ? 'Script report' : 'Comment report'}</b><p>{report.reason}</p><small>Submitted {new Date(report.created_at).toLocaleString()}</small></div><button className="page-secondary-button" onClick={() => resolveReport(report)}>Mark reviewed</button></article>) : <div className="admin-empty">No open reports.</div>}
                  </section>
                  <section className="admin-section"><div className="admin-section-heading"><div><h2>Scripts</h2><p>Choose trending scripts, hide, or remove scripts and thumbnails.</p></div><Code2 size={19} /></div>
                    {scripts.map((script) => <article className="admin-table-row" key={script.id}><div><b>{script.title}</b><small>{script.game_name} · {Number(script.views).toLocaleString()} views · {new Date(script.created_at).toLocaleDateString()} · <span className="admin-script-visibility">{script.visibility === 'private' ? 'Private' : 'Public'}</span>{script.moderation_status === 'banned' && <> · <span className="admin-script-hidden">Hidden</span></>}</small></div><div className="admin-row-actions">{script.visibility === 'private' && <a className="page-secondary-link" href={`/script?id=${encodeURIComponent(script.id)}`} aria-label={`View private script: ${script.title}`}>View script <ArrowRight size={14} /></a>}<button className="page-secondary-button" onClick={() => setFeatured(script)}>{script.featured ? 'Remove trending' : 'Make trending'}</button><button className="page-secondary-button" onClick={() => setScriptModeration(script)}>{script.moderation_status === 'banned' ? 'Restore' : 'Hide'}</button>{script.thumbnail_url && <button className="page-secondary-button" onClick={() => removeScriptThumbnail(script)}>Remove thumbnail</button>}<button className="page-danger-button" onClick={() => deleteScript(script)}><X size={14} /> Delete</button></div></article>)}
                    {!scripts.length && <div className="admin-empty">No scripts have been published.</div>}
                  </section>
                  <section className="admin-section" id="script-note"><div className="admin-section-heading"><div><h2>Send a script note</h2><p>Send a private, polite note to a creator, even if you already deleted their script. It is not a warning.</p></div><Mail size={19} /></div>
                    <form className="moderation-form" onSubmit={sendScriptNote}>
                      <label>Creator username<input value={noteUsername} onChange={(event) => setNoteUsername(event.target.value)} required minLength={3} maxLength={24} placeholder="Exact username" /></label>
                      <label>Script title <small>Optional, including scripts already deleted</small><input value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} maxLength={100} placeholder="Enter the script title" /></label>
                      <label>Private note<textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} required minLength={5} maxLength={2000} /></label>
                      <button className="page-primary-button" type="submit" disabled={sendingNote}><Mail size={15} /> {sendingNote ? 'Sending…' : 'Send private note'}</button>
                    </form>
                    {noteStatus && <div role={noteError ? 'alert' : 'status'}><Notice error={noteError}>{noteStatus}</Notice></div>}
                  </section>
                  <section className="admin-section">
                    <div className="admin-section-heading"><div><h2>Send an email</h2><p>Send a private email to one recently registered account.</p></div><Mail size={19} /></div>
                    <form className="moderation-form admin-email-form" onSubmit={sendAdminEmail}>
                      <label>Recipient account
                        <select value={emailRecipientId} onChange={(event) => setEmailRecipientId(event.target.value)} required>
                          <option value="">Choose a user</option>
                          {users.map((user) => <option value={user.id} key={user.id}>{user.username}{user.role === 'admin' ? ' (admin)' : ''}</option>)}
                        </select>
                      </label>
                      <label>Subject<input value={emailSubject} onChange={(event) => setEmailSubject(event.target.value)} required maxLength={160} /></label>
                      <label>Message<textarea value={emailText} onChange={(event) => setEmailText(event.target.value)} required maxLength={10000} placeholder="Write your message…" /></label>
                      <button className="page-primary-button" type="submit" disabled={sendingEmail || !users.length}><Mail size={15} /> {sendingEmail ? 'Sending…' : 'Send email'}</button>
                    </form>
                    {emailStatus && <Notice error={emailError}>{emailStatus}</Notice>}
                  </section>
                  <section className="admin-section"><div className="admin-section-heading"><div><h2>Users</h2><p>Recent registered creator accounts. Manage administrator access, bans, warnings, posting locks, verification, and profile images.</p></div><UserRound size={19} /></div>
                    <div className="admin-row-actions admin-management-links"><a className="page-secondary-link" href="/ban">Manage bans</a><a className="page-secondary-link" href="/warn">Send a warning</a><a className="page-secondary-link" href="/lockdown">Website lockdown</a></div>
                    {users.map((user) => <article className="admin-table-row admin-user-row" key={user.id}><div><b>{user.username} {user.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{user.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</b><small>Joined {new Date(user.created_at).toLocaleDateString()} · {user.is_banned ? 'Banned' : user.posting_locked ? 'Posting locked' : 'Active'}</small></div><div className="admin-row-actions"><span className={user.role === 'admin' ? 'role-chip admin-role' : 'role-chip'}>{user.role}</span><button className="page-secondary-button" disabled={user.id === session.id} onClick={() => setAdminRole(user)}>{user.role === 'admin' ? 'Remove admin' : 'Make admin'}</button><button className="page-secondary-button" onClick={() => setVerified(user)}>{user.verified ? 'Unverify' : 'Verify'}</button><a className="page-secondary-link" href={`/warn?user=${encodeURIComponent(user.id)}`}>Warn</a>{user.avatar_url && <button className="page-secondary-button" onClick={() => removeProfileImage(user, 'avatar_url')}>Remove avatar</button>}{user.banner_url && <button className="page-secondary-button" onClick={() => removeProfileImage(user, 'banner_url')}>Remove banner</button>}</div></article>)}
                  </section>
                </>}
        {status && !authorized && error && <Notice error>{status}</Notice>}
      </section>
    </PageFrame>
  )
}
