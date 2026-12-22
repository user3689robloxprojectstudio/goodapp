import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, ImagePlus, KeyRound, Pencil, ShieldAlert, Trash2, Upload } from 'lucide-react'
import { PageFrame, uploadProfileImage } from './pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { TurnstileWidget, turnstileSiteKey } from './Turnstile'

type Visibility = 'unlisted' | 'private'
type KeyUpload = { id: string; name: string; image_url: string; key_value: string; visibility: Visibility; created_at: string }
type KeyDetail = KeyUpload & { is_owner: boolean }
type SessionInfo = { id: string }

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const keyPageUrl = (id: string) => `/key?id=${encodeURIComponent(id)}`

async function uploadErrorMessage(error: { message: string; context?: unknown }) {
  const message = error.message
  if (!(error.context instanceof Response)) return message === 'One or more script details are invalid.'
    ? 'Key publishing is unavailable on the server. An administrator needs to redeploy the publish-script Supabase Edge Function.'
    : message
  try {
    const body: unknown = await error.context.clone().json()
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error === 'One or more script details are invalid.'
        ? 'Key publishing is unavailable on the server. An administrator needs to redeploy the publish-script Supabase Edge Function.'
        : body.error
    }
  } catch {
    return `${message} (HTTP ${error.context.status})`
  }
  return `${message} (HTTP ${error.context.status})`
}

function KeyNotice({ message, error = false }: { message: string; error?: boolean }) {
  return message ? <div className={error ? 'page-notice page-notice-error' : 'page-notice'} role={error ? 'alert' : 'status'}>{message}</div> : null
}

export function KeyUploadPage() {
  const editId = new URLSearchParams(window.location.search).get('id')
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [keys, setKeys] = useState<KeyUpload[]>([])
  const [editKey, setEditKey] = useState<KeyUpload | null>(null)
  const [busy, setBusy] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState('')
  const [restriction, setRestriction] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)

  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (!supabase) { setBusy(false); return }
    let active = true
    const load = async () => {
      const { data, error: authError } = await supabase!.auth.getSession()
      if (!active) return
      if (authError) { setError(true); setStatus(authError.message); setBusy(false); return }
      const current = data.session ? { id: data.session.user.id } : null
      setSession(current)
      if (current) {
        const [moderation, uploads] = await Promise.all([
          supabase!.from('account_moderation').select('is_banned,posting_locked,posting_lock_reason').eq('user_id', current.id).maybeSingle(),
          supabase!.from('key_uploads').select('id,name,image_url,key_value,visibility,created_at').eq('owner_id', current.id).order('created_at', { ascending: false }),
        ])
        if (!active) return
        if (moderation.error) {
          setError(true); setStatus(explainSupabaseError(moderation.error))
          setRestriction('Your posting eligibility could not be verified. Refresh after resolving the account-status error.')
        } else if (moderation.data?.is_banned || moderation.data?.posting_locked) {
          setRestriction(moderation.data.posting_lock_reason || 'Your account is currently restricted from posting.')
        }
        if (uploads.error) { setError(true); setStatus(explainSupabaseError(uploads.error)) }
        else setKeys((uploads.data ?? []) as KeyUpload[])
        if (editId) {
          const key = (uploads.data ?? []).find((item) => item.id === editId)
          if (key) setEditKey(key as KeyUpload)
          else if (!uploads.error) { setError(true); setStatus('This key upload is unavailable or does not belong to your account.') }
        }
      }
      setBusy(false)
    }
    void load()
    return () => { active = false }
  }, [editId])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!session) { window.location.assign('/login'); return }
    if (!supabase) return
    if (!editId && (!turnstileSiteKey || !captchaToken)) {
      setError(true); setStatus(!turnstileSiteKey ? 'Cloudflare Turnstile is not configured. Please contact the site administrator.' : 'Complete the Cloudflare security check before publishing.'); return
    }
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const keyValue = String(form.get('key_value') ?? '').trim()
    const visibility = String(form.get('visibility') ?? 'unlisted')
    if (name.length < 3 || name.length > 100 || !keyValue || keyValue.length > 500 || !['unlisted', 'private'].includes(visibility) || (!file && !editKey?.image_url)) {
      setError(true); setStatus('Enter a name (3–100 characters), a key (up to 500 characters), and an image.'); return
    }
    if (editId && !editKey) { setError(true); setStatus('This key upload could not be loaded.'); return }
    setSubmitting(true); setStatus(''); setError(false)
    let imageUrl = editKey?.image_url ?? ''
    let uploadedPath: string | null = null
    if (file) {
      const upload = await uploadProfileImage(file, session.id, 'key-image')
      if (upload.error || !upload.url) { setSubmitting(false); setError(true); setStatus(upload.error ?? 'The image upload did not return a URL.'); return }
      imageUrl = upload.url
      uploadedPath = upload.path
    }
    const fields = { name, image_url: imageUrl, key_value: keyValue, visibility }
    const result = editKey
      ? await supabase.from('key_uploads').update(fields).eq('id', editKey.id).eq('owner_id', session.id).select('id').maybeSingle()
      : await supabase.functions.invoke('publish-script', { body: { kind: 'key', id: crypto.randomUUID(), ...fields, captchaToken } })
    setSubmitting(false)
    if (!editKey) { setCaptchaToken(null); setCaptchaKey((key) => key + 1) }
    if (result.error || !result.data || typeof result.data.id !== 'string') {
      const message = result.error ? await uploadErrorMessage(result.error) : 'The key upload could not be saved. Refresh and try again.'
      let cleanupMessage = ''
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from('profile-media').remove([uploadedPath])
        if (cleanupError) cleanupMessage = ` The uploaded image could not be cleaned up: ${cleanupError.message}`
      }
      setError(true); setStatus(`${message}${cleanupMessage}`); return
    }
    window.location.assign(keyPageUrl(result.data.id))
  }

  const deleteKey = async (key: KeyUpload) => {
    if (!supabase || !session || deleting || !window.confirm(`Permanently delete “${key.name}”? This cannot be undone.`)) return
    setDeleting(key.id); setStatus(''); setError(false)
    const { data, error: deleteError } = await supabase.from('key_uploads').delete().eq('id', key.id).eq('owner_id', session.id).select('id').maybeSingle()
    setDeleting('')
    if (deleteError || !data) { setError(true); setStatus(deleteError ? explainSupabaseError(deleteError) : 'The key upload could not be deleted.'); return }
    setKeys((current) => current.filter((item) => item.id !== key.id))
    const imagePath = key.image_url.split('/storage/v1/object/public/profile-media/')[1]
    if (imagePath?.startsWith(`${session.id}/key-image-`)) {
      const { error: cleanupError } = await supabase.storage.from('profile-media').remove([imagePath])
      if (cleanupError) { setError(true); setStatus(`Key deleted, but its image could not be removed: ${cleanupError.message}`); return }
    }
    setStatus('Key upload deleted.')
  }

  return <PageFrame current="upload-key">
    <section className="upload-page">
      <a className="back-link" href="/upload"><ArrowLeft size={15} /> Back to uploads</a>
      <header className="upload-page-heading"><div className="upload-page-mark"><KeyRound size={23} /></div><div><span className="standalone-eyebrow">KEY UPLOADS</span><h1>{editId ? 'Edit your key' : 'Upload a key'}</h1><p>Give your key a name and image. Share an unlisted link or keep it private.</p></div></header>
      {!isSupabaseConfigured ? <KeyNotice error message="Connect Supabase to publish a key." />
        : busy ? <div className="page-loading">Preparing your key upload…</div>
          : !session ? <div className="upload-login-card"><h2>Sign in to upload a key</h2><p>Your key uploads are linked to your account.</p><a className="page-primary-link" href="/login">Log in or sign up <ArrowRight size={15} /></a></div>
            : restriction ? <KeyNotice error message={restriction} />
              : editId && !editKey ? <KeyNotice error message={status || 'This key upload is unavailable.'} />
                : <form className="upload-page-form" onSubmit={submit}>
                  <div className="upload-form-section">
                    <div className="upload-form-heading"><span>01</span><div><h2>Key details</h2><p>Key uploads never appear in discovery, search, or public profiles.</p></div></div>
                    <label>Name<input name="name" required minLength={3} maxLength={100} defaultValue={editKey?.name ?? ''} placeholder="e.g. My project key" /></label>
                    <label>Key<textarea name="key_value" required maxLength={500} rows={3} defaultValue={editKey?.key_value ?? ''} placeholder="Enter the key to display on its page" /><small>Anyone with an unlisted link can see and copy this key. Do not upload passwords or secrets you need to keep private.</small></label>
                    <label>Visibility<select name="visibility" defaultValue={editKey?.visibility ?? 'unlisted'}><option value="unlisted">Unlisted — anyone with the link can view</option><option value="private">Private — only you can view while signed in</option></select></label>
                    <label className="upload-thumbnail-field">Image <small>JPG, PNG, WebP, or GIF · 5 MB max</small>
                      <input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required={!editKey?.image_url} onChange={(event) => {
                        const selected = event.currentTarget.files?.[0] ?? null
                        if (selected && (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(selected.type) || selected.size > 5 * 1024 * 1024)) {
                          event.currentTarget.value = ''; setFile(null); setError(true); setStatus('Choose a JPG, PNG, WebP, or GIF image up to 5 MB.'); return
                        }
                        setFile(selected); setError(false); setStatus('')
                      }} />
                      {(preview || editKey?.image_url) && <span className="upload-thumbnail-preview"><img src={preview || editKey?.image_url} alt="Selected key image preview" /></span>}
                    </label>
                  </div>
                  {!editKey && <TurnstileWidget key={captchaKey} onTokenChange={setCaptchaToken} />}
                  <div className="upload-submit-row"><p>Only upload keys you have permission to share. See the <a href="/rules">community rules</a>.</p><button className="page-primary-button" type="submit" disabled={submitting || (!editKey && (!turnstileSiteKey || !captchaToken))}><Upload size={15} /> {submitting ? 'Saving…' : editKey ? 'Save changes' : 'Create key page'}</button></div>
                </form>}
      {session && (editKey || !editId) && <KeyNotice message={status} error={error} />}
      {session && !editId && <section className="key-uploads-list"><div className="upload-form-heading"><span><KeyRound size={15} /></span><div><h2>Your key uploads</h2><p>Only you can see this list.</p></div></div>
        {!keys.length ? <p>No key uploads yet.</p> : keys.map((key) => <article className="key-upload-row" key={key.id}><img src={key.image_url} alt="" /><a href={keyPageUrl(key.id)}><b>{key.name}</b><small>{key.visibility === 'private' ? 'Private' : 'Unlisted'} · {new Date(key.created_at).toLocaleDateString()}</small></a><a className="page-secondary-link" href={`/upload-key?id=${encodeURIComponent(key.id)}`}><Pencil size={14} /> Edit</a><button type="button" className="page-danger-button" disabled={Boolean(deleting)} onClick={() => void deleteKey(key)}><Trash2 size={14} /> {deleting === key.id ? 'Deleting…' : 'Delete'}</button></article>)}
      </section>}
    </section>
  </PageFrame>
}

export function KeyDetailPage() {
  const keyId = new URLSearchParams(window.location.search).get('id')
  const [key, setKey] = useState<KeyDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [copied, setCopied] = useState('')

  useEffect(() => {
    if (!supabase) { setLoading(false); setError(true); setStatus('Connect Supabase to view key uploads.'); return }
    if (!keyId || !uuidPattern.test(keyId)) { setLoading(false); setStatus('This key link is missing a valid ID.'); return }
    let active = true
    const load = async () => {
      const { data, error: loadError } = await supabase!.rpc('get_key_upload', { target_key_id: keyId })
      if (!active) return
      if (loadError) { setError(true); setStatus(explainSupabaseError(loadError)) }
      else {
        const row = Array.isArray(data) ? data[0] : null
        if (row) setKey(row as KeyDetail)
        else setStatus('This key is private, unavailable, or has been removed. Private keys require signing in to the owner’s account.')
      }
      setLoading(false)
    }
    void load()
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') window.setTimeout(() => { if (active) void load() }, 0)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [keyId])

  useEffect(() => {
    if (key) document.title = `${key.name} — Key | ScriptsForExe.net`
  }, [key])

  const copy = async (value: string, type: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(type); setError(false); setStatus(type === 'key' ? 'Key copied to clipboard.' : 'Share link copied to clipboard.')
    } catch {
      setError(true); setStatus('Clipboard access is unavailable in this browser. Select and copy the text manually.')
    }
  }

  return <PageFrame current="key">
    <section className="upload-page key-detail-page">
      <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
      {loading ? <div className="page-loading">Loading key…</div>
        : !key ? <div className="upload-login-card"><ShieldAlert size={25} /><h1>Key unavailable</h1><KeyNotice message={status || 'This key could not be loaded.'} error={error} /><a className="page-primary-link" href="/login">Log in <ArrowRight size={15} /></a></div>
          : <>
            <header className="upload-page-heading"><div className="upload-page-mark"><KeyRound size={23} /></div><div><span className="standalone-eyebrow">KEY UPLOAD · {key.visibility === 'private' ? 'PRIVATE' : 'UNLISTED'}</span><h1>{key.name}</h1><p>{key.visibility === 'private' ? 'Only you can view this key while signed in.' : 'Anyone with this link can view this key. It is not listed in discovery.'}</p></div></header>
            <section className="key-detail-card"><img className="key-detail-image" src={key.image_url} alt={key.name} /><div className="key-detail-content"><h2><ImagePlus size={18} /> Key</h2><div className="key-detail-value"><code>{key.key_value}</code><button className="page-secondary-button" type="button" onClick={() => void copy(key.key_value, 'key')}>{copied === 'key' ? <Check size={15} /> : <Copy size={15} />} {copied === 'key' ? 'Copied' : 'Copy key'}</button></div>
              {key.visibility === 'unlisted' && <div className="key-share"><p>Share this page with anyone who needs the key.</p><button className="page-primary-button" type="button" onClick={() => void copy(`${window.location.origin}${keyPageUrl(key.id)}`, 'link')}>{copied === 'link' ? <Check size={15} /> : <Copy size={15} />} {copied === 'link' ? 'Link copied' : 'Copy share link'}</button></div>}
              {key.is_owner && <a className="page-secondary-link" href={`/upload-key?id=${encodeURIComponent(key.id)}`}><Pencil size={14} /> Edit key</a>}
              <KeyNotice message={status} error={error} />
            </div></section>
          </>}
    </section>
  </PageFrame>
}
