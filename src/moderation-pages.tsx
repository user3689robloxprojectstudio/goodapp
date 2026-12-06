import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, LockKeyhole, Megaphone, ShieldAlert, Trash2, UserRound } from 'lucide-react'
import { PageFrame } from './pages'
import { explainSupabaseError, supabase } from './supabase'

type SessionInfo = { id: string; email?: string }
type AdminUser = {
  id: string
  username: string
  role: string
  is_banned: boolean
  ban_reason: string | null
  posting_locked: boolean
  posting_lock_reason: string | null
  created_at: string
}
type AdminAccess = { loading: boolean; authorized: boolean; session: SessionInfo | null; status: string }

function useAdminPageAccess(): AdminAccess {
  const [access, setAccess] = useState<AdminAccess>({ loading: true, authorized: false, session: null, status: '' })

  useEffect(() => {
    let active = true
    const verify = async () => {
      if (!supabase) {
        setAccess({ loading: false, authorized: false, session: null, status: 'Supabase is not configured.' })
        return
      }
      const { data: authData, error: authError } = await supabase.auth.getSession()
      if (authError) {
        if (active) setAccess({ loading: false, authorized: false, session: null, status: authError.message })
        return
      }
      const authSession = authData.session
      if (!authSession) {
        if (active) setAccess({ loading: false, authorized: false, session: null, status: '' })
        return
      }
      const sessionInfo = { id: authSession.user.id, email: authSession.user.email }
      const { data: profile, error: profileError } = await supabase.from('profiles')
        .select('role').eq('id', sessionInfo.id).maybeSingle()
      if (!active) return
      if (profileError) {
        setAccess({ loading: false, authorized: false, session: sessionInfo, status: explainSupabaseError(profileError) })
      } else {
        setAccess({ loading: false, authorized: profile?.role === 'admin', session: sessionInfo, status: '' })
      }
    }
    void verify()
    return () => { active = false }
  }, [])

  return access
}

function AdminPageGate({ access }: { access: AdminAccess }) {
  if (access.loading) return <div className="page-loading">Verifying administrator access…</div>
  if (access.status) return <div className="page-notice page-notice-error"><ShieldAlert size={17} />{access.status}</div>
  if (!access.session) return <div className="admin-gate"><LockKeyhole size={26} /><h2>Sign in required</h2><p>Log in with an administrator account to continue.</p><a className="page-primary-link" href="/login">Log in <ArrowRight size={15} /></a></div>
  if (!access.authorized) return <div className="admin-gate"><ShieldAlert size={26} /><h2>Administrator access only</h2><p>This account does not have the administrator role.</p><a className="page-secondary-link" href="/home">Return home</a></div>
  return null
}

function ModerationNotice({ children, error = false }: { children: string; error?: boolean }) {
  return <div className={error ? 'page-notice page-notice-error' : 'page-notice'}>{error ? <ShieldAlert size={17} /> : <UserRound size={17} />}{children}</div>
}

async function loadAdminUsers(): Promise<{ users: AdminUser[]; error: string | null }> {
  if (!supabase) return { users: [], error: 'Supabase is not configured.' }
  const [profilesResult, moderationResult] = await Promise.all([
    supabase.from('profiles').select('id,username,role,created_at').order('created_at', { ascending: false }).limit(200),
    supabase.from('account_moderation').select('user_id,is_banned,ban_reason,posting_locked,posting_lock_reason').limit(200),
  ])
  const loadError = profilesResult.error ?? moderationResult.error
  if (loadError) return { users: [], error: explainSupabaseError(loadError) }
  const moderationByUser = new Map((moderationResult.data ?? []).map((row) => [row.user_id, row]))
  const users = (profilesResult.data ?? []).map((profile) => {
    const moderation = moderationByUser.get(profile.id)
    return {
      ...profile,
      is_banned: moderation?.is_banned ?? false,
      ban_reason: moderation?.ban_reason ?? null,
      posting_locked: moderation?.posting_locked ?? false,
      posting_lock_reason: moderation?.posting_lock_reason ?? null,
    }
  }) as AdminUser[]
  return { users, error: null }
}

export function BanPage() {
  const access = useAdminPageAccess()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [selectedId, setSelectedId] = useState(() => new URLSearchParams(window.location.search).get('user') ?? '')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  const refreshUsers = async () => {
    const result = await loadAdminUsers()
    if (result.error) { setError(true); setStatus(result.error); return }
    setUsers(result.users)
  }

  useEffect(() => {
    if (access.authorized) void refreshUsers()
  }, [access.authorized])

  const submitBan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !selectedId) return
    const user = users.find((item) => item.id === selectedId)
    if (!window.confirm(`Permanently ban ${user?.username ?? 'this account'}? This will permanently delete their scripts, comments, likes, and dislikes. Unbanning will not restore them.`)) return
    setBusy(true); setStatus(''); setError(false)
    const { error: banError } = await supabase.rpc('admin_ban_account', {
      target_user_id: selectedId,
      reason_text: reason.trim(),
    })
    setBusy(false)
    if (banError) { setError(true); setStatus(`Could not ban account: ${banError.message}`); return }
    setStatus('Account banned. Their scripts, comments, likes, and dislikes were permanently deleted. Unbanning will not restore them.')
    setReason('')
    await refreshUsers()
  }

  const unban = async (user: AdminUser) => {
    if (!supabase) return
    setBusy(true); setStatus(''); setError(false)
    const { error: unbanError } = await supabase.from('account_moderation').update({
      is_banned: false,
      ban_reason: null,
      updated_at: new Date().toISOString(),
    }).eq('user_id', user.id)
    setBusy(false)
    if (unbanError) { setError(true); setStatus(`Could not unban account: ${unbanError.message}`); return }
    setStatus('Account unbanned.')
    await refreshUsers()
  }

  const togglePostingLock = async (user: AdminUser) => {
    if (!supabase) return
    let lockReason: string | null = null
    if (!user.posting_locked) {
      const entered = window.prompt(`Why are you locking posting for ${user.username}?`)
      if (entered === null) return
      lockReason = entered.trim()
      if (lockReason.length < 5) { setError(true); setStatus('Enter a posting-lock reason of at least 5 characters.'); return }
    }
    setBusy(true); setStatus(''); setError(false)
    const { error: updateError } = await supabase.from('account_moderation').upsert({
      user_id: user.id,
      posting_locked: !user.posting_locked,
      posting_lock_reason: lockReason,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    setBusy(false)
    if (updateError) { setError(true); setStatus(updateError.message); return }
    setStatus(user.posting_locked ? 'Posting access restored.' : 'Posting locked.')
    await refreshUsers()
  }

  return (
    <PageFrame current="admin">
      <section className="admin-page">
        <a className="back-link" href="/admin"><ArrowLeft size={15} /> Admin dashboard</a>
        <div className="admin-page-heading"><div><span className="standalone-eyebrow"><ShieldAlert size={14} /> ACCOUNT MODERATION</span><h1>Ban & posting access</h1><p>Bans block site access and sign out active sessions. Posting locks allow sign-in but prevent uploads and comments.</p></div><span className="admin-secure"><LockKeyhole size={15} /> Protected</span></div>
        <AdminPageGate access={access} />
        {access.authorized && <>
          {status && <ModerationNotice error={error}>{status}</ModerationNotice>}
          <section className="admin-section"><div className="admin-section-heading"><div><h2>Ban an account</h2><p>Banning permanently deletes the account’s scripts, comments, likes, and dislikes. Unbanning will not restore them.</p></div><LockKeyhole size={19} /></div>
            <form className="moderation-form" onSubmit={submitBan}>
              <label>Creator<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} required><option value="" disabled>Select a user</option>{users.filter((user) => user.role !== 'admin' && !user.is_banned).map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
              <label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={1000} required placeholder="Explain why this account is being banned." /></label>
              <button className="page-danger-button" type="submit" disabled={busy || !selectedId}>{busy ? 'Working…' : 'Ban account'}</button>
            </form>
          </section>
          <section className="admin-section"><div className="admin-section-heading"><div><h2>Account controls</h2><p>Unban accounts or independently lock posting access.</p></div><UserRound size={19} /></div>
            {users.filter((user) => user.role !== 'admin').map((user) => <article className="admin-table-row" key={user.id}><div><b>{user.username}</b><small>{user.is_banned ? `Banned${user.ban_reason ? `: ${user.ban_reason}` : ''}` : user.posting_locked ? `Posting locked${user.posting_lock_reason ? `: ${user.posting_lock_reason}` : ''}` : 'Active'}</small></div><div className="admin-row-actions"><button className={user.is_banned ? 'page-secondary-button' : 'page-danger-button'} onClick={() => user.is_banned ? void unban(user) : setSelectedId(user.id)} disabled={busy}>{user.is_banned ? 'Unban' : 'Select to ban'}</button><button className="page-secondary-button" onClick={() => void togglePostingLock(user)} disabled={busy}>{user.posting_locked ? 'Unlock posting' : 'Lock posting'}</button></div></article>)}
            {!users.some((user) => user.role !== 'admin') && <div className="admin-empty">No creator accounts found.</div>}
          </section>
        </>}
      </section>
    </PageFrame>
  )
}

type AdminWarning = { id: string; user_id: string; reason: string; created_at: string }
type AdminRemovalRequest = {
  id: string
  warning_id: string | null
  user_id: string
  warning_reason: string
  request_message: string
  created_at: string
}

export function WarnPage() {
  const access = useAdminPageAccess()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [warnings, setWarnings] = useState<AdminWarning[]>([])
  const [removalRequests, setRemovalRequests] = useState<AdminRemovalRequest[]>([])
  const [selectedId, setSelectedId] = useState(() => new URLSearchParams(window.location.search).get('user') ?? '')
  const [reason, setReason] = useState('')
  const [positiveMessage, setPositiveMessage] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    const [userResult, warningsResult, requestsResult] = await Promise.all([
      loadAdminUsers(),
      supabase
        ? supabase.from('user_warnings').select('id,user_id,reason,created_at').order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: { message: 'Supabase is not configured.' } }),
      supabase
        ? supabase.from('warning_removal_requests').select('id,warning_id,user_id,warning_reason,request_message,created_at').eq('status', 'pending').order('created_at', { ascending: true })
        : Promise.resolve({ data: [], error: { message: 'Supabase is not configured.' } }),
    ])
    const loadError = userResult.error ?? warningsResult.error?.message ?? requestsResult.error?.message
    if (loadError) { setError(true); setStatus(loadError); return }
    setUsers(userResult.users)
    setWarnings((warningsResult.data ?? []) as AdminWarning[])
    setRemovalRequests((requestsResult.data ?? []) as AdminRemovalRequest[])
  }

  useEffect(() => {
    if (access.authorized) void refresh()
  }, [access.authorized])

  const submitWarning = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !access.session || !selectedId) return
    const warningReason = reason.trim()
    const privateMessage = positiveMessage.trim()
    if (!warningReason && !privateMessage) {
      setError(true)
      setStatus('Enter a warning, a private positive message, or both.')
      return
    }
    if ((warningReason && warningReason.length < 5) || (privateMessage && privateMessage.length < 5)) {
      setError(true)
      setStatus('Each message you provide must contain at least 5 non-space characters.')
      return
    }
    setBusy(true); setStatus(''); setError(false)
    const { error: insertError } = await supabase.rpc('admin_issue_warning', {
      target_user_id: selectedId,
      warning_reason: warningReason || null,
      positive_message: privateMessage || null,
    })
    setBusy(false)
    if (insertError) { setError(true); setStatus(insertError.message); return }
    setStatus(warningReason && privateMessage
      ? 'Warning and private positive message sent.'
      : warningReason
        ? 'Warning sent.'
        : 'Private positive message sent.')
    setReason('')
    setPositiveMessage('')
    await refresh()
  }

  const reviewRemovalRequest = async (request: AdminRemovalRequest, approve: boolean) => {
    if (!supabase) return
    let note = ''
    if (!approve) {
      const enteredNote = window.prompt('Optional note for the creator explaining this decision:')
      if (enteredNote === null) return
      note = enteredNote
    }
    setBusy(true); setStatus(''); setError(false)
    const { error: reviewError } = await supabase.rpc('admin_review_warning_removal', {
      target_request_id: request.id,
      approve,
      review_note: note.trim() || null,
    })
    setBusy(false)
    if (reviewError) { setError(true); setStatus(reviewError.message); return }
    setStatus(approve ? 'Warning removed and request approved.' : 'Removal request denied.')
    await refresh()
  }

  const deleteWarning = async (warning: AdminWarning) => {
    if (!supabase || !window.confirm('Remove this warning from the creator account?')) return
    setBusy(true); setStatus(''); setError(false)
    const { error: deleteError } = await supabase.rpc('admin_delete_warning', { target_warning_id: warning.id })
    setBusy(false)
    if (deleteError) { setError(true); setStatus(deleteError.message); return }
    setStatus('Warning removed from the creator account.')
    await refresh()
  }

  const usernameById = new Map(users.map((user) => [user.id, user.username]))

  return (
    <PageFrame current="admin">
      <section className="admin-page">
        <a className="back-link" href="/admin"><ArrowLeft size={15} /> Admin dashboard</a>
        <div className="admin-page-heading"><div><span className="standalone-eyebrow"><ShieldAlert size={14} /> COMMUNITY MODERATION</span><h1>Warn a creator</h1><p>Warnings are retained for admins and shown to the affected creator.</p></div><span className="admin-secure"><LockKeyhole size={15} /> Protected</span></div>
        <AdminPageGate access={access} />
        {access.authorized && <>
          {status && <ModerationNotice error={error}>{status}</ModerationNotice>}
          <section className="admin-section"><div className="admin-section-heading"><div><h2>Send a warning or encouragement</h2><p>Send a warning, a private positive message, or both.</p></div><ShieldAlert size={19} /></div>
            <form className="moderation-form" onSubmit={submitWarning}>
              <label>Creator<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} required><option value="" disabled>Select a user</option>{users.filter((user) => user.role !== 'admin').map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
              <label>Warning details <small>Optional</small><textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={2000} placeholder="Explain the issue and what should change." /></label>
              <label>Private positive message <small>Optional · Not shown on their profile</small><textarea value={positiveMessage} onChange={(event) => setPositiveMessage(event.target.value)} minLength={5} maxLength={2000} placeholder="Recognize something they do well or encourage their next steps." /></label>
              <button className="page-primary-button" type="submit" disabled={busy || !selectedId || (!reason.trim() && !positiveMessage.trim())}>{busy ? 'Sending…' : reason.trim() && positiveMessage.trim() ? 'Send both' : reason.trim() ? 'Send warning' : 'Send positive message'}</button>
            </form>
          </section>
          <section className="admin-section"><div className="admin-section-heading"><div><h2>Warning removal requests</h2><p>Review creator requests before removing a warning.</p></div><AlertTriangle size={19} /></div>
            {removalRequests.map((request) => <article className="admin-report-row" key={request.id}><div><b>{usernameById.get(request.user_id) ?? 'Former creator'}</b><p><strong>Warning:</strong> {request.warning_reason}</p><p><strong>Request:</strong> {request.request_message}</p><small>{new Date(request.created_at).toLocaleString()}</small></div><div className="admin-row-actions"><button className="page-danger-button" onClick={() => void reviewRemovalRequest(request, true)} disabled={busy}><Trash2 size={14} /> Approve & remove</button><button className="page-secondary-button" onClick={() => void reviewRemovalRequest(request, false)} disabled={busy}>Deny request</button></div></article>)}
            {!removalRequests.length && <div className="admin-empty">No pending removal requests.</div>}
          </section>
          <section className="admin-section"><div className="admin-section-heading"><div><h2>Recent warnings</h2><p>Admins can remove a warning from the creator's account.</p></div><ShieldAlert size={19} /></div>
            {warnings.map((warning) => <article className="admin-report-row" key={warning.id}><div><b>{usernameById.get(warning.user_id) ?? 'Former creator'}</b><p>{warning.reason}</p><small>{new Date(warning.created_at).toLocaleString()}</small></div><button className="page-danger-button" onClick={() => void deleteWarning(warning)} disabled={busy}><Trash2 size={14} /> Remove warning</button></article>)}
            {!warnings.length && <div className="admin-empty">No warnings have been issued.</div>}
          </section>
        </>}
      </section>
    </PageFrame>
  )
}

export function LockdownPage() {
  const access = useAdminPageAccess()
  const [isLocked, setIsLocked] = useState(false)
  const [message, setMessage] = useState('The site is temporarily unavailable while we perform maintenance.')
  const [announcementEnabled, setAnnouncementEnabled] = useState(false)
  const [announcementMessage, setAnnouncementMessage] = useState('')
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [loadingAnnouncement, setLoadingAnnouncement] = useState(true)
  const [busy, setBusy] = useState(false)
  const [announcementBusy, setAnnouncementBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [announcementStatus, setAnnouncementStatus] = useState('')
  const [announcementError, setAnnouncementError] = useState(false)

  useEffect(() => {
    if (!access.authorized || !supabase) return
    let active = true
    supabase.from('site_settings').select('is_locked,lockdown_message').eq('id', 1).maybeSingle()
      .then(({ data, error: settingsError }) => {
        if (!active) return
        if (settingsError) {
          setError(true)
          setStatus(explainSupabaseError(settingsError))
        } else if (data) {
          setIsLocked(data.is_locked)
          setMessage(data.lockdown_message)
        }
        setLoadingSettings(false)
      })
    supabase.from('site_settings').select('announcement_enabled,announcement_message').eq('id', 1).maybeSingle()
      .then(({ data, error: announcementLoadError }) => {
        if (!active) return
        if (announcementLoadError) {
          setAnnouncementError(true)
          setAnnouncementStatus(explainSupabaseError(announcementLoadError))
        } else if (data) {
          setAnnouncementEnabled(data.announcement_enabled)
          setAnnouncementMessage(data.announcement_message)
        }
        setLoadingAnnouncement(false)
      })
    return () => { active = false }
  }, [access.authorized])

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setStatus(''); setError(false)
    const { error: saveError } = await supabase.rpc('admin_set_site_lockdown', {
      lock_enabled: isLocked,
      lock_message: message.trim(),
    })
    setBusy(false)
    if (saveError) {
      setError(true)
      setStatus(saveError.message)
      return
    }
    setStatus(isLocked ? 'Lockdown is enabled. Non-admin visitors will see your message.' : 'Lockdown is disabled. The site is open to everyone.')
  }

  const saveAnnouncement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    const trimmedMessage = announcementMessage.trim()
    if (announcementEnabled && (trimmedMessage.length < 5 || trimmedMessage.length > 280)) {
      setAnnouncementError(true)
      setAnnouncementStatus('An enabled announcement must be between 5 and 280 characters.')
      return
    }
    setAnnouncementBusy(true); setAnnouncementStatus(''); setAnnouncementError(false)
    const { error: saveError } = await supabase.rpc('admin_set_global_announcement', {
      announcement_active: announcementEnabled,
      announcement_content: trimmedMessage,
    })
    setAnnouncementBusy(false)
    if (saveError) {
      setAnnouncementError(true)
      setAnnouncementStatus(saveError.message)
      return
    }
    setAnnouncementMessage(trimmedMessage)
    setAnnouncementStatus(announcementEnabled ? 'Announcement saved and visible to all visitors.' : 'Announcement turned off.')
  }

  return (
    <PageFrame current="lockdown">
      <section className="admin-page">
        <a className="back-link" href="/admin"><ArrowLeft size={15} /> Admin dashboard</a>
        <div className="admin-page-heading"><div><span className="standalone-eyebrow"><LockKeyhole size={14} /> SITE CONTROLS</span><h1>Website lockdown</h1><p>Temporarily restrict the site to administrators and show visitors a custom message.</p></div><span className="admin-secure"><LockKeyhole size={15} /> Protected</span></div>
        <AdminPageGate access={access} />
        {access.authorized && <>
          {status && <ModerationNotice error={error}>{status}</ModerationNotice>}
          {loadingSettings ? <div className="page-loading">Loading site settings…</div> : <section className="admin-section lockdown-settings">
            <div className="admin-section-heading"><div><h2>Access and message</h2><p>Administrators retain access and can turn lockdown off here.</p></div><LockKeyhole size={19} /></div>
            <form className="moderation-form" onSubmit={saveSettings}>
              <label className="lockdown-toggle"><input type="checkbox" checked={isLocked} onChange={(event) => setIsLocked(event.target.checked)} /><span>{isLocked ? 'Lockdown is currently enabled' : 'Enable website lockdown'}</span></label>
              <label>Visitor message<textarea value={message} onChange={(event) => setMessage(event.target.value)} minLength={5} maxLength={2000} required placeholder="Tell visitors why the site is unavailable and when to check back." /></label>
              <button className={isLocked ? 'page-danger-button' : 'page-primary-button'} type="submit" disabled={busy}><Check size={15} />{busy ? 'Saving…' : 'Save lockdown settings'}</button>
            </form>
          </section>}
          {announcementStatus && <ModerationNotice error={announcementError}>{announcementStatus}</ModerationNotice>}
          {loadingAnnouncement ? <div className="page-loading">Loading announcement settings…</div> : <section className="admin-section lockdown-settings">
            <div className="admin-section-heading"><div><h2>Global announcement</h2><p>Show a message in a banner at the top of every page until you turn it off.</p></div><Megaphone size={19} /></div>
            <form className="moderation-form" onSubmit={saveAnnouncement}>
              <label className="lockdown-toggle"><input type="checkbox" checked={announcementEnabled} onChange={(event) => setAnnouncementEnabled(event.target.checked)} /><span>{announcementEnabled ? 'Announcement is currently visible' : 'Enable global announcement'}</span></label>
              <label>Announcement message<textarea value={announcementMessage} onChange={(event) => setAnnouncementMessage(event.target.value)} minLength={announcementEnabled ? 5 : undefined} maxLength={280} required={announcementEnabled} placeholder="Write the message visitors should see." /></label>
              <small className="announcement-character-count">{announcementMessage.length}/280 characters</small>
              <button className="page-primary-button" type="submit" disabled={announcementBusy}><Check size={15} />{announcementBusy ? 'Saving…' : 'Save announcement'}</button>
            </form>
          </section>}
        </>}
      </section>
    </PageFrame>
  )
}
