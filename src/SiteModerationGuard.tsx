import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AlertTriangle, Check, Heart, LockKeyhole, Megaphone } from 'lucide-react'
import { explainSupabaseError, supabase } from './supabase'
import { showCookieSettings } from './cookie-consent'

type PendingWarning = { id: string; reason: string; created_at: string }
type PendingGoodMessage = { id: string; message: string; kind: 'encouragement' | 'script_note'; script_title: string | null; created_at: string }
const BAN_REASON_STORAGE_KEY = 'scriptsforexe.ban-reason'

function GlobalAnnouncement({ message, error }: { message: string; error: string }) {
  if (error) return <div className="global-announcement global-announcement-error" role="alert">{error}</div>
  if (!message) return null
  return <div className="global-announcement" role="status" aria-live="polite"><Megaphone size={16} /><span>{message}</span></div>
}

export default function SiteModerationGuard({ children }: { children: ReactNode }) {
  const [blockedReason, setBlockedReason] = useState('')
  const [savedBanReason, setSavedBanReason] = useState(() => window.sessionStorage.getItem(BAN_REASON_STORAGE_KEY) ?? '')
  const [showBanReason, setShowBanReason] = useState(false)
  const [accessError, setAccessError] = useState('')
  const [warningError, setWarningError] = useState('')
  const [warnings, setWarnings] = useState<PendingWarning[]>([])
  const [goodMessages, setGoodMessages] = useState<PendingGoodMessage[]>([])
  const [acknowledging, setAcknowledging] = useState(false)
  const [acknowledgingGood, setAcknowledgingGood] = useState(false)
  const [lockdownMessage, setLockdownMessage] = useState('')
  const [lockdownError, setLockdownError] = useState('')
  const [announcementMessage, setAnnouncementMessage] = useState('')
  const [announcementError, setAnnouncementError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const blockedRef = useRef(false)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    let timer: number | null = null
    let requestId = 0
    const isLoginPage = window.location.pathname.toLowerCase().endsWith('/login')
    const isAuthRecoveryPage = window.location.pathname.toLowerCase().endsWith('/reset-password')

    const checkLockdown = async () => {
      const request = ++requestId
      const { data: settings, error: settingsError } = await client.from('site_settings')
        .select('is_locked,lockdown_message').eq('id', 1).maybeSingle()
      if (!active || request !== requestId) return
      if (settingsError) {
        setLockdownError(explainSupabaseError(settingsError))
        return
      }
      setLockdownError('')
      const { data: announcement, error: announcementLoadError } = await client.from('site_settings')
        .select('announcement_enabled,announcement_message').eq('id', 1).maybeSingle()
      if (!active || request !== requestId) return
      if (announcementLoadError) {
        setAnnouncementMessage('')
        setAnnouncementError(`Global announcement unavailable: ${explainSupabaseError(announcementLoadError)}`)
      } else {
        setAnnouncementError('')
        setAnnouncementMessage(announcement?.announcement_enabled ? announcement.announcement_message : '')
      }
      if (!settings?.is_locked || isLoginPage || isAuthRecoveryPage) {
        setLockdownMessage('')
        return
      }

      const { data: authData, error: authError } = await client.auth.getSession()
      if (!active || request !== requestId) return
      if (authError) {
        setLockdownError(authError.message)
        return
      }
      let isAdmin = false
      if (authData.session) {
        const { data: profile, error: profileError } = await client.from('profiles')
          .select('role').eq('id', authData.session.user.id).maybeSingle()
        if (!active || request !== requestId) return
        if (profileError) {
          setLockdownError(explainSupabaseError(profileError))
          return
        }
        isAdmin = profile?.role === 'admin'
      }
      setLockdownMessage(isAdmin ? '' : settings.lockdown_message || 'The site is temporarily unavailable while we perform maintenance.')
    }

    void checkLockdown()
    timer = window.setInterval(() => { void checkLockdown() }, 15000)
    const { data: authListener } = client.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void checkLockdown() }, 0)
    })
    return () => {
      active = false
      if (timer !== null) window.clearInterval(timer)
      authListener.subscription.unsubscribe()
    }
  }, [retryKey])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    let requestId = 0
    let pollTimer: number | null = null

    const stopPolling = () => {
      if (pollTimer !== null) window.clearInterval(pollTimer)
      pollTimer = null
    }

    const loadWarnings = async (userId: string) => {
      const [warningResult, goodMessageResult] = await Promise.all([
        client.from('user_warnings')
        .select('id,reason,created_at')
        .eq('user_id', userId)
        .is('acknowledged_at', null)
        .order('created_at', { ascending: true }),
        client.from('user_good_messages')
          .select('id,message,kind,script_title,created_at')
          .eq('user_id', userId)
          .is('acknowledged_at', null)
          .order('created_at', { ascending: true }),
      ])
      if (!active) return
      const error = warningResult.error ?? goodMessageResult.error
      if (error) {
        setWarningError(explainSupabaseError(error))
        return
      }
      setWarningError('')
      setWarnings((warningResult.data ?? []) as PendingWarning[])
      setGoodMessages((goodMessageResult.data ?? []) as PendingGoodMessage[])
    }

    const verify = async (session: Session | null) => {
      if (!active) return
      const request = ++requestId
      stopPolling()
      if (!session) {
        if (!blockedRef.current) {
          setBlockedReason('')
          setAccessError('')
          setWarnings([])
          setGoodMessages([])
        }
        return
      }

      const userId = session.user.id
      const { data: moderation, error } = await client.from('account_moderation')
        .select('is_banned,ban_reason').eq('user_id', userId).maybeSingle()
      if (!active || request !== requestId) return
      if (error) {
        setAccessError(explainSupabaseError(error))
        return
      }
      if (moderation?.is_banned) {
        blockedRef.current = true
        const reason = moderation.ban_reason || 'This account has been blocked from accessing the site.'
        setBlockedReason(reason)
        setSavedBanReason(reason)
        window.sessionStorage.setItem(BAN_REASON_STORAGE_KEY, reason)
        const { error: signOutError } = await client.auth.signOut({ scope: 'global' })
        if (!active || request !== requestId) return
        if (signOutError) setAccessError(`Your account is blocked, but sign-out could not complete: ${signOutError.message}`)
        return
      }

      blockedRef.current = false
      setBlockedReason('')
      setAccessError('')
      setSavedBanReason('')
      setShowBanReason(false)
      window.sessionStorage.removeItem(BAN_REASON_STORAGE_KEY)
      await loadWarnings(userId)
      if (!active || request !== requestId) return
      pollTimer = window.setInterval(async () => {
        const { data: currentModeration, error: checkError } = await client.from('account_moderation')
          .select('is_banned,ban_reason').eq('user_id', userId).maybeSingle()
        if (!active) return
        if (checkError) {
          setAccessError(explainSupabaseError(checkError))
          return
        }
        if (currentModeration?.is_banned) {
          void verify(session)
          return
        }
        await loadWarnings(userId)
      }, 20000)
    }

    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        window.setTimeout(() => { void verify(session) }, 0)
      }
    })
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setAccessError(error.message)
      } else {
        void verify(data.session)
      }
    })

    return () => {
      active = false
      stopPolling()
      authListener.subscription.unsubscribe()
    }
  }, [retryKey])

  const acknowledgeWarning = async (warning: PendingWarning) => {
    if (!supabase) return
    setAcknowledging(true)
    setWarningError('')
    const { error } = await supabase.rpc('acknowledge_user_warning', { target_warning_id: warning.id })
    setAcknowledging(false)
    if (error) {
      setWarningError(error.message)
      return
    }
    setWarnings((current) => current.filter((item) => item.id !== warning.id))
  }

  const acknowledgeGoodMessage = async (message: PendingGoodMessage) => {
    if (!supabase) return
    setAcknowledgingGood(true)
    setWarningError('')
    const { error } = await supabase.rpc('acknowledge_user_good_message', { target_message_id: message.id })
    setAcknowledgingGood(false)
    if (error) {
      setWarningError(error.message)
      return
    }
    setGoodMessages((current) => current.filter((item) => item.id !== message.id))
  }

  const isLoginPage = window.location.pathname.toLowerCase().endsWith('/login')
  const isAuthRecoveryPage = window.location.pathname.toLowerCase().endsWith('/reset-password')
  if (accessError || lockdownError) {
    const message = accessError || lockdownError
    return <main className="moderation-block-screen"><div><AlertTriangle size={25} /><h1>Account status unavailable</h1><p>{message}</p><button className="page-primary-button" onClick={() => { setAccessError(''); setLockdownError(''); setRetryKey((key) => key + 1) }}>Retry check</button><button className="page-secondary-button" type="button" onClick={showCookieSettings}>Cookie Settings</button></div></main>
  }
  if (lockdownMessage) {
    return <><GlobalAnnouncement message={announcementMessage} error={announcementError} /><main className="site-lockdown-screen"><section><LockKeyhole size={28} /><span>SCRIPTSFOREXE.NET</span><h1>Temporarily unavailable</h1><p>{lockdownMessage}</p><small>The site team is working to restore access.</small><a className="page-secondary-link" href="/login">Administrator sign in</a><button className="page-secondary-button" type="button" onClick={showCookieSettings}>Cookie Settings</button></section></main></>
  }
  if (blockedReason && !isLoginPage && !isAuthRecoveryPage) {
    return <main className="moderation-block-screen"><div><LockKeyhole size={25} /><h1>Account access blocked</h1><p>{blockedReason}</p><p>Contact the site administrators if you believe this is a mistake.</p><a className="page-primary-link" href="/login">Go to sign in</a><button className="page-secondary-button" type="button" onClick={showCookieSettings}>Cookie Settings</button></div></main>
  }

  return (
    <>
      <GlobalAnnouncement message={announcementMessage} error={announcementError} />
      {isLoginPage && (blockedReason || savedBanReason) && (
        <div className="moderation-login-notice moderation-ban-notice">
          <LockKeyhole size={15} />
          <span>This account is currently blocked.</span>
          <button className="moderation-reason-toggle" type="button" onClick={() => setShowBanReason((visible) => !visible)}>
            {showBanReason ? 'Hide ban reason' : 'View ban reason'}
          </button>
          {showBanReason && <p className="moderation-ban-reason">{blockedReason || savedBanReason}</p>}
        </div>
      )}
      {warningError && warnings.length === 0 && <div className="moderation-login-notice">{warningError}</div>}
      {children}
      {warnings[0] && !blockedReason && (
        <div className="site-warning-backdrop">
          <section className="site-warning-dialog" role="alertdialog" aria-modal="true" aria-labelledby="warning-title">
            <span className="site-warning-kicker"><AlertTriangle size={14} /> COMMUNITY NOTICE · {warnings.length} pending</span>
            <h2 id="warning-title">You received a warning</h2>
            <p className="site-warning-reason">{warnings[0].reason}</p>
            <time>{new Date(warnings[0].created_at).toLocaleString()}</time>
            {warningError && <p className="page-notice page-notice-error">{warningError}</p>}
            <button className="page-primary-button" onClick={() => void acknowledgeWarning(warnings[0])} disabled={acknowledging}>
              <Check size={15} />{acknowledging ? 'Saving…' : 'Acknowledge and continue'}
            </button>
          </section>
        </div>
      )}
      {!warnings.length && goodMessages[0] && !blockedReason && (
        <div className="site-warning-backdrop">
          <section className="site-warning-dialog site-good-message-dialog" role="alertdialog" aria-modal="true" aria-labelledby="good-message-title">
            <span className="site-warning-kicker"><Heart size={14} /> A NOTE FROM THE TEAM</span>
            <h2 id="good-message-title">{goodMessages[0].kind === 'script_note' ? 'A note about your script' : 'We appreciate you'}</h2>
            {goodMessages[0].kind === 'script_note' && goodMessages[0].script_title && <p className="site-script-note-title">Script: {goodMessages[0].script_title}</p>}
            <p className="site-warning-reason">{goodMessages[0].message}</p>
            <time>{new Date(goodMessages[0].created_at).toLocaleString()}</time>
            {warningError && <p className="page-notice page-notice-error">{warningError}</p>}
            <button className="page-primary-button" onClick={() => void acknowledgeGoodMessage(goodMessages[0])} disabled={acknowledgingGood}>
              <Check size={15} />{acknowledgingGood ? 'Saving…' : 'Acknowledge and continue'}
            </button>
          </section>
        </div>
      )}
    </>
  )
}
