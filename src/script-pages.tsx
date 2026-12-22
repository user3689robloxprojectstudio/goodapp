import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, Bookmark, Check, Code2, Copy, Eye, Flag,
  FileCode2, Gamepad2, KeyRound, MessageCircle, Pencil, Play, ShieldAlert, ThumbsDown, ThumbsUp, Trash2, Upload, X,
} from 'lucide-react'
import { PageFrame, uploadProfileImage, useIsAdmin } from './pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { TurnstileWidget, turnstileSiteKey } from './Turnstile'
import { AdSenseAd } from './AdSenseAd'

type SessionInfo = { id: string; email?: string }
type Category = { id: string; name: string }
type EditableScript = {
  id: string
  title: string
  game_name: string
  is_universal: boolean
  game_id: string | null
  game_url: string | null
  game_icon_url: string | null
  video_url: string | null
  has_key_system: boolean
  key_type: 'free' | 'paid'
  description: string
  source_code: string
  category_id: string | null
  visibility: 'public' | 'private'
  thumbnail_url: string | null
}
type ScriptRecord = {
  id: string
  author_id: string
  title: string
  game_name: string
  game_id: string | null
  game_url: string | null
  game_icon_url: string | null
  video_url: string | null
  has_key_system: boolean
  key_type: 'free' | 'paid'
  featured: boolean
  description: string
  source_code: string
  views: number
  created_at: string
  visibility: string
  category: { name: string } | null
  author: { username: string; avatar_url: string | null; verified: boolean; role: string } | null
}
type ScriptComment = { id: string; body: string; created_at: string; author: string; authorVerified: boolean; authorIsMod: boolean }
type Counts = { likes: number; dislikes: number; works: number; notWorking: number }
type ReportTarget = { commentId: string | null; label: string }

const scriptAttribution = '-- This has been taken from scriptsforexe.net'
function formatScriptSource(source: string) {
  const normalized = source.trimStart()
  const body = normalized.startsWith(scriptAttribution)
    ? normalized.slice(scriptAttribution.length).replace(/^\r?\n/, '')
    : normalized
  return `${scriptAttribution}\n${body}`
}

async function getEdgeFunctionErrorMessage(error: { message: string; context?: unknown }) {
  const response = error.context
  if (!(response instanceof Response)) return error.message

  try {
    const body: unknown = await response.clone().json()
    if (body && typeof body === 'object') {
      if ('error' in body && typeof body.error === 'string') return body.error
      if ('message' in body && typeof body.message === 'string') return body.message
    }
  } catch {
    return `${error.message} (HTTP ${response.status})`
  }

  return `${error.message} (HTTP ${response.status})`
}

function getVideoEmbedUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password) return null
    const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
    let videoId: string | undefined
    if (hostname === 'youtube.com' || hostname === 'm.youtube.com') {
      videoId = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]
    } else if (hostname === 'youtu.be') {
      videoId = url.pathname.split('/').filter(Boolean)[0]
    }
    if (videoId && /^[\w-]{11}$/.test(videoId)) return `https://www.youtube-nocookie.com/embed/${videoId}`
    if (hostname === 'vimeo.com' || hostname === 'player.vimeo.com') {
      videoId = url.pathname.match(/\/(?:video\/)?(\d+)(?:\/|$)/)?.[1]
      if (videoId) return `https://player.vimeo.com/video/${videoId}`
    }
  } catch {
    return null
  }
  return null
}

export function UploadPage() {
  const editId = new URLSearchParams(window.location.search).get('id')
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [editScript, setEditScript] = useState<EditableScript | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [busy, setBusy] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null)
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null)
  const [gameUrl, setGameUrl] = useState('')
  const [gameDetails, setGameDetails] = useState<{ id: string; name: string; url: string; icon: string | null } | null>(null)
  const [isUniversal, setIsUniversal] = useState(false)
  const [gameSelectionChanged, setGameSelectionChanged] = useState(false)
  const [removeThumbnail, setRemoveThumbnail] = useState(false)
  const gameLookupId = useRef(0)
  const [resolvingGame, setResolvingGame] = useState(false)
  const [hasKeySystem, setHasKeySystem] = useState(false)
  const [postingRestriction, setPostingRestriction] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreview(null)
      return
    }
    const preview = URL.createObjectURL(thumbnailFile)
    setThumbnailPreview(preview)
    return () => URL.revokeObjectURL(preview)
  }, [thumbnailFile])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) {
        setBusy(false)
        setError(true)
        setStatus('Supabase is not configured. Connect your project before publishing.')
        return
      }
      const [authResult, categoryResult] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('categories').select('id,name').order('name'),
      ])
      if (!active) return
      if (authResult.error) {
        setError(true)
        setStatus(authResult.error.message)
      } else {
        const authSession = authResult.data.session
        setSession(authSession ? { id: authSession.user.id, email: authSession.user.email } : null)
        if (authSession) {
          const { data: moderation, error: moderationError } = await supabase.from('account_moderation')
            .select('is_banned,posting_locked,posting_lock_reason').eq('user_id', authSession.user.id).maybeSingle()
          if (!active) return
          if (moderationError) {
            setError(true)
            setStatus(explainSupabaseError(moderationError))
            setPostingRestriction('Your posting eligibility could not be verified. Refresh after resolving the account-status error.')
          } else if (moderation?.is_banned || moderation?.posting_locked) {
            setPostingRestriction(moderation.posting_lock_reason || 'Your account is currently restricted from posting.')
          }
          if (editId) {
            const { data: existing, error: editError } = await supabase.from('scripts')
              .select('id,title,game_name,is_universal,game_id,game_url,game_icon_url,video_url,has_key_system,key_type,description,source_code,category_id,visibility,thumbnail_url')
              .eq('id', editId).eq('author_id', authSession.user.id).maybeSingle()
            if (!active) return
            if (editError) {
              setError(true)
              setStatus(`Could not load script: ${explainSupabaseError(editError)}`)
            } else if (!existing) {
              setError(true)
              setStatus('This script is unavailable or does not belong to your account.')
            } else {
              const script = existing as EditableScript
              setEditScript(script)
              setIsUniversal(script.is_universal)
              setHasKeySystem(script.has_key_system)
              setGameUrl(script.game_url ?? '')
              if (script.game_id && script.game_url) {
                setGameDetails({ id: script.game_id, name: script.game_name, url: script.game_url, icon: script.game_icon_url })
              }
            }
          }
        }
      }
      if (categoryResult.error) {
        setError(true)
        setStatus(explainSupabaseError(categoryResult.error))
      } else {
        setCategories((categoryResult.data ?? []) as Category[])
      }
      setBusy(false)
    }
    void load()
    return () => { active = false }
  }, [editId])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!session) {
      window.location.assign('/login')
      return
    }
    if (!supabase) {
      setError(true)
      setStatus('Supabase is not configured.')
      return
    }
    if (!editId && (!turnstileSiteKey || !captchaToken)) {
      setError(true)
      setStatus(!turnstileSiteKey
        ? 'Cloudflare Turnstile is not configured. Please contact the site administrator.'
        : 'Complete the Cloudflare security check before publishing.')
      return
    }
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const hasKeySystem = form.get('has_key_system') === 'on'
    const keyType = String(form.get('key_type') ?? 'free')
    const description = String(form.get('description') ?? '').trim()
    const sourceInput = String(form.get('source_code') ?? '')
    const sourceCode = editScript ? sourceInput : sourceInput.trim()
    const videoUrl = String(form.get('video_url') ?? '').trim()
    const categoryId = String(form.get('category_id') ?? '')
    const visibility = String(form.get('visibility') ?? 'public')
    if (videoUrl && !getVideoEmbedUrl(videoUrl)) {
      setError(true)
      setStatus('Enter a supported YouTube or Vimeo video URL.')
      return
    }
    const keepExistingGame = editScript && !editScript.is_universal && !gameSelectionChanged
    if (title.length < 4 || (!isUniversal && !gameDetails && !keepExistingGame) || description.length < 20 || !sourceCode.trim() || !categoryId) {
      setError(true)
      setStatus('Choose a universal script or resolve a valid Roblox game link, and complete all required fields.')
      return
    }
    setSubmitting(true)
    setStatus('')
    setError(false)
    const id = editScript?.id ?? crypto.randomUUID()
    let thumbnailUrl: string | null = removeThumbnail ? null : editScript?.thumbnail_url ?? null
    let uploadedThumbnailPath: string | null = null
    if (thumbnailFile) {
      const upload = await uploadProfileImage(thumbnailFile, session.id, 'script-thumbnail')
      if (upload.error || !upload.url) {
        setSubmitting(false)
        setError(true)
        setStatus(upload.error ?? 'The image upload did not return a URL.')
        return
      }
      thumbnailUrl = upload.url
      uploadedThumbnailPath = upload.path
    }
    const scriptData = {
      title,
      is_universal: isUniversal,
      game_name: isUniversal ? 'Universal' : gameDetails?.name ?? editScript?.game_name ?? '',
      game_id: isUniversal ? null : gameDetails?.id ?? editScript?.game_id ?? null,
      game_url: isUniversal ? null : gameDetails?.url ?? editScript?.game_url ?? null,
      game_icon_url: isUniversal ? null : gameDetails?.icon ?? (gameDetails ? null : editScript?.game_icon_url ?? null),
      has_key_system: hasKeySystem,
      key_type: keyType,
      description,
      source_code: sourceCode,
      category_id: categoryId,
      visibility,
      thumbnail_url: thumbnailUrl,
      video_url: videoUrl || null,
    }
    const result = editScript
      ? await supabase.from('scripts').update(scriptData).eq('id', editScript.id).eq('author_id', session.id).select('id').maybeSingle()
      : await supabase.functions.invoke('publish-script', { body: { ...scriptData, captchaToken, id } })
    setSubmitting(false)
    if (!editScript) {
      setCaptchaToken(null)
      setCaptchaKey((key) => key + 1)
    }
    if (result.error) {
      setError(true)
      const publishErrorMessage = await getEdgeFunctionErrorMessage(result.error)
      if (uploadedThumbnailPath) {
        const { error: cleanupError } = await supabase.storage.from('profile-media').remove([uploadedThumbnailPath])
        setStatus(cleanupError
          ? `${publishErrorMessage} The uploaded image could not be cleaned up: ${cleanupError.message}`
          : publishErrorMessage)
      } else {
        setStatus(publishErrorMessage)
      }
      return
    }
    if (!result.data || typeof result.data.id !== 'string') {
      setError(true)
      if (editScript && uploadedThumbnailPath) {
        const { error: cleanupError } = await supabase.storage.from('profile-media').remove([uploadedThumbnailPath])
        setStatus(cleanupError ? `The script could not be updated, and the uploaded image could not be cleaned up: ${cleanupError.message}` : 'The script could not be updated. Refresh and try again.')
      } else {
        setStatus(editScript ? 'The script could not be updated. Refresh and try again.' : 'The publish request returned an invalid response. Please refresh and check whether your script was published.')
      }
      return
    }
    window.location.assign(`/script?id=${encodeURIComponent(result.data.id)}`)
  }

  const resolveGame = async () => {
    let placeId = ''
    try {
      const parsed = new URL(gameUrl.trim())
      if (!/(^|\.)roblox\.com$/i.test(parsed.hostname)) throw new Error('Use a valid roblox.com game link.')
      placeId = parsed.pathname.match(/\/games\/(\d+)/i)?.[1] ?? parsed.searchParams.get('placeId') ?? parsed.searchParams.get('id') ?? ''
    } catch {
      setError(true)
      setStatus('Enter a valid Roblox game URL, such as https://www.roblox.com/games/123456789/.')
      return
    }
    if (!/^\d+$/.test(placeId)) {
      setError(true)
      setStatus('That Roblox URL does not contain a place ID.')
      return
    }
    setResolvingGame(true)
    const requestId = ++gameLookupId.current
    setGameDetails(null)
    setError(false)
    setStatus('')
    try {
      if (!supabase) throw new Error('Supabase is not configured.')
      const { data, error: lookupError } = await supabase.functions.invoke('roblox-game', { body: { placeId } })
      if (requestId !== gameLookupId.current) return
      if (lookupError) {
        let message = lookupError.message
        if ('context' in lookupError && lookupError.context instanceof Response) {
          const errorBody = await lookupError.context.json() as { error?: string }
          if (errorBody.error) message = errorBody.error
        } else if (lookupError.name === 'FunctionsFetchError') {
          message = 'Could not reach the Roblox lookup service. Deploy supabase/functions/roblox-game to your Supabase project.'
        }
        throw new Error(message)
      }
      if (data?.error) throw new Error(data.error)
      setGameDetails({
        id: data.id,
        name: data.name,
        url: data.url,
        icon: data.icon ?? null,
      })
    } catch (lookupError) {
      if (requestId !== gameLookupId.current) return
      setError(true)
      setStatus(lookupError instanceof Error ? lookupError.message : 'Could not resolve the Roblox game link.')
    } finally {
      if (requestId === gameLookupId.current) setResolvingGame(false)
    }
  }

  return (
    <PageFrame current="upload">
      <section className="upload-page">
        <a className="back-link" href={editId ? '/uploads' : '/home'}><ArrowLeft size={15} /> {editId ? 'Back to your uploads' : 'Back to library'}</a>
        <header className="upload-page-heading">
          <div className="upload-page-mark"><FileCode2 size={23} /></div>
          <div>
            <span className="standalone-eyebrow">ROBLOX LUAU</span>
            <h1>{editId ? 'Edit your script' : 'Share a script'}</h1>
            <p>{editId ? 'Update your published resource.' : 'Publish original Luau scripts and help other creators learn and build.'}</p>
          </div>
        </header>
        {!editId && <div className="key-upload-choice"><KeyRound size={18} /><div><b>Just sharing a key?</b><p>Create an unlisted or private key page with a name and image.</p></div><a className="page-secondary-link" href="/upload-key">Upload a key <ArrowRight size={14} /></a></div>}
        {!isSupabaseConfigured ? <div className="page-notice page-notice-error">Connect Supabase to publish a resource.</div>
          : busy ? <div className="page-loading">Preparing the upload form…</div>
            : postingRestriction ? <div className="upload-login-card"><ShieldAlert size={25} /><h2>Posting is restricted</h2><p>{postingRestriction}</p></div>
              : !session ? <div className="upload-login-card"><h2>Sign in to publish</h2><p>Your scripts will be linked to your creator profile.</p><a className="page-primary-link" href="/login">Log in or sign up <ArrowRight size={15} /></a></div>
              : editId && !editScript ? <div className="upload-login-card"><ShieldAlert size={25} /><h2>Script unavailable</h2><p>{status}</p><a className="page-secondary-link" href="/uploads">Back to your uploads</a></div>
              : <form className="upload-page-form" onSubmit={submit}>
                <div className="upload-form-section">
                  <div className="upload-form-heading"><span>01</span><div><h2>Resource details</h2><p>Tell creators what you made and where it fits.</p></div></div>
                  <label>Title<input name="title" required minLength={4} maxLength={100} defaultValue={editScript?.title ?? ''} placeholder="e.g. Responsive inventory interface" /></label>
                  <label className="key-system-toggle"><span><input type="checkbox" checked={isUniversal} onChange={(event) => { gameLookupId.current++; setResolvingGame(false); setIsUniversal(event.target.checked); setGameSelectionChanged(true); setGameDetails(null); setGameUrl('') }} /> Universal script</span><small>Choose this if the script is not tied to one Roblox game.</small></label>
                  {!isUniversal && <label className="game-link-field">Roblox game link<span className="game-link-controls"><input name="game_url" type="url" required={!editScript || editScript.is_universal || gameSelectionChanged} value={gameUrl} onChange={(event) => { gameLookupId.current++; setResolvingGame(false); setGameUrl(event.target.value); setGameDetails(null); setGameSelectionChanged(true) }} placeholder="https://www.roblox.com/games/..." /><button className="page-secondary-button" type="button" disabled={resolvingGame || !gameUrl.trim()} onClick={resolveGame}>{resolvingGame ? 'Looking up game…' : 'Find game'}</button></span>
                    {gameDetails && <span className="game-link-preview">{gameDetails.icon && <img src={gameDetails.icon} alt="" />}<span><b>{gameDetails.name}</b><small>Place ID: {gameDetails.id}</small></span><a href={gameDetails.url} target="_blank" rel="noreferrer">Open game</a></span>}
                    {!gameDetails && editScript && !editScript.is_universal && !gameSelectionChanged && <small>Existing game: {editScript.game_name}. Find a game to change it.</small>}
                  </label>}
                  <label>Video URL (optional)<input name="video_url" type="url" defaultValue={editScript?.video_url ?? ''} placeholder="https://www.youtube.com/watch?v=..." /><small>Supports YouTube and Vimeo. The video will appear on your post.</small></label>
                  <div className="upload-form-row">
                    <label>Category<select name="category_id" required defaultValue={editScript?.category_id ?? ''}><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                    <label>Visibility<select name="visibility" defaultValue={editScript?.visibility ?? 'public'}><option value="public">Public — listed in the library</option><option value="private">Private — only you can view</option></select></label>
                  </div>
                  <label className="key-system-toggle"><span><input type="checkbox" name="has_key_system" checked={hasKeySystem} onChange={(event) => setHasKeySystem(event.target.checked)} /> Script has a key system</span><small>Leave unchecked if the script does not use a key.</small></label>
                  {hasKeySystem && <label>Key type<select name="key_type" defaultValue={editScript?.key_type ?? 'free'}><option value="free">Free</option><option value="paid">Paid</option></select><small>This describes the key only; the site does not process payments.</small></label>}
                  <label>Description<textarea name="description" required minLength={20} maxLength={2000} rows={5} defaultValue={editScript?.description ?? ''} placeholder="Describe what the code does, how it works, and how to use it." /></label>
                  <label className="upload-thumbnail-field">Cover image <small>Optional · JPG, PNG, WebP, or GIF · 5 MB max</small>
                    <input name="thumbnail_file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => {
                      const file = event.currentTarget.files?.[0] ?? null
                      setThumbnailFile(null)
                      if (!file) return
                      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
                      if (!allowedTypes.includes(file.type)) {
                        setError(true)
                        setStatus('Choose a JPG, PNG, WebP, or GIF image.')
                        event.currentTarget.value = ''
                        return
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        setError(true)
                        setStatus('Images must be 5 MB or smaller.')
                        event.currentTarget.value = ''
                        return
                      }
                      setThumbnailFile(file)
                      setStatus('')
                      setError(false)
                    }} />
                    {(thumbnailPreview || (!removeThumbnail && editScript?.thumbnail_url)) && <span className="upload-thumbnail-preview"><img src={thumbnailPreview ?? editScript?.thumbnail_url ?? ''} alt="Selected cover image preview" /><button type="button" className="page-secondary-button" onClick={() => {
                      setThumbnailFile(null)
                      setRemoveThumbnail(true)
                      const input = document.querySelector<HTMLInputElement>('input[name="thumbnail_file"]')
                      if (input) input.value = ''
                    }}><X size={14} /> Remove image</button></span>}
                  </label>
                </div>
                <div className="upload-form-section">
                <div className="upload-form-heading"><span>02</span><div><h2>Luau source</h2><p>Share your code with the community.</p></div></div>
                  <label>Source code<textarea className="upload-luau-editor" name="source_code" required maxLength={50000} defaultValue={editScript?.source_code ?? ''} spellCheck={false} placeholder="-- Paste your original Luau code here" /></label>
                </div>
                {status && <div className={error ? 'page-notice page-notice-error' : 'page-notice'}>{status}</div>}
                {!editScript && <TurnstileWidget key={captchaKey} onTokenChange={setCaptchaToken} />}
                <div className="upload-submit-row"><p>Only publish code you have permission to share. See the <a href="/rules">community rules</a>.</p><button className="page-primary-button" type="submit" disabled={submitting || resolvingGame || !categories.length || (!editScript && (!turnstileSiteKey || !captchaToken))}><Upload size={15} /> {submitting ? (editScript ? 'Saving…' : 'Publishing…') : editScript ? 'Save changes' : 'Publish resource'}</button></div>
              </form>}
      </section>
    </PageFrame>
  )
}

export function ScriptDetailPage() {
  const isAdmin = useIsAdmin()
  const scriptId = new URLSearchParams(window.location.search).get('id')
  const [script, setScript] = useState<ScriptRecord | null>(null)
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [postingRestriction, setPostingRestriction] = useState('')
  const [comments, setComments] = useState<ScriptComment[]>([])
  const [counts, setCounts] = useState<Counts>({ likes: 0, dislikes: 0, works: 0, notWorking: 0 })
  const [myVote, setMyVote] = useState<number | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [myFeedback, setMyFeedback] = useState<boolean | null>(null)
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [reportReason, setReportReason] = useState('')
  const [reporting, setReporting] = useState(false)
  const [deletingCommentId, setDeletingCommentId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!supabase) {
        setError(true)
        setStatus('Connect Supabase to view script resources.')
        setLoading(false)
        return
      }
      if (!scriptId) {
        setStatus('This script link is missing its ID.')
        setLoading(false)
        return
      }
      const [authResult, scriptResult, commentsResult] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('scripts')
          .select('id,author_id,title,game_name,game_id,game_url,game_icon_url,video_url,has_key_system,key_type,featured,description,source_code,views,created_at,visibility,profiles!scripts_author_id_fkey(username,avatar_url,verified,role),categories(name)')
          .eq('id', scriptId).maybeSingle(),
        supabase.from('comments')
          .select('id,body,created_at,profiles!comments_author_id_fkey(username,verified,role)')
          .eq('script_id', scriptId).is('parent_id', null).order('created_at', { ascending: false }).limit(100),
      ])
      if (!active) return
      if (authResult.error) {
        setError(true)
        setStatus(authResult.error.message)
      } else {
        const authSession = authResult.data.session
        setSession(authSession ? { id: authSession.user.id, email: authSession.user.email } : null)
        if (authSession) {
          const { data: moderation, error: moderationError } = await supabase.from('account_moderation')
            .select('is_banned,posting_locked,posting_lock_reason').eq('user_id', authSession.user.id).maybeSingle()
          if (!active) return
          if (moderationError) {
            setError(true)
            setStatus(explainSupabaseError(moderationError))
          } else if (moderation?.is_banned || moderation?.posting_locked) {
            setPostingRestriction(moderation.posting_lock_reason || 'Your account is currently restricted from posting.')
          }
        }
      }
      if (scriptResult.error) {
        setError(true)
        setStatus(explainSupabaseError(scriptResult.error))
        setLoading(false)
        return
      }
      if (!scriptResult.data) {
        setStatus('This resource is unavailable, private, or has been removed.')
        setLoading(false)
        return
      }
      const row = scriptResult.data as unknown as {
        id: string; author_id: string; title: string; game_name: string; game_id: string | null; game_url: string | null
        game_icon_url: string | null; video_url: string | null; has_key_system: boolean; key_type: 'free' | 'paid'; featured: boolean; description: string
        source_code: string; views: number; created_at: string; visibility: string
        profiles: { username: string; avatar_url: string | null; verified: boolean; role: string } | null
        categories: { name: string } | null
      }
      setScript({
        ...row,
        author: row.profiles,
        category: row.categories,
      })
      if (row.visibility === 'public' && sessionStorage.getItem(`script-viewed:${row.id}`) !== 'true') {
        sessionStorage.setItem(`script-viewed:${row.id}`, 'true')
        const { data: updatedViews, error: viewError } = await supabase.rpc('register_script_view', { target_script_id: row.id })
        if (!active) return
        if (viewError) {
          sessionStorage.removeItem(`script-viewed:${row.id}`)
          setError(true)
          setStatus(`Could not record this view: ${explainSupabaseError(viewError)}`)
        } else if (typeof updatedViews === 'number') {
          setScript((current) => current ? { ...current, views: updatedViews } : current)
        }
      }
      if (commentsResult.error) {
        setError(true)
        setStatus(commentsResult.error.message)
      } else {
        setComments((commentsResult.data ?? []).map((comment) => {
          const author = comment.profiles as unknown as { username: string; verified: boolean; role: string } | null
          return { id: comment.id, body: comment.body, created_at: comment.created_at, author: author?.username ?? 'creator', authorVerified: author?.verified ?? false, authorIsMod: author?.role === 'admin' }
        }))
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [scriptId])

  useEffect(() => {
    const client = supabase
    if (!client || !script) return
    let active = true
    const loadEngagement = async () => {
      const [likesResult, dislikesResult, worksResult, notWorkingResult] = await Promise.all([
        client.from('script_likes').select('script_id', { count: 'exact', head: true }).eq('script_id', script.id).eq('value', 1),
        client.from('script_likes').select('script_id', { count: 'exact', head: true }).eq('script_id', script.id).eq('value', -1),
        client.from('script_feedback').select('script_id', { count: 'exact', head: true }).eq('script_id', script.id).eq('works', true),
        client.from('script_feedback').select('script_id', { count: 'exact', head: true }).eq('script_id', script.id).eq('works', false),
      ])
      const failed = likesResult.error ?? dislikesResult.error ?? worksResult.error ?? notWorkingResult.error
      if (failed) {
        if (active) { setError(true); setStatus(explainSupabaseError(failed)) }
        return
      }
      if (active) setCounts({
        likes: likesResult.count ?? 0,
        dislikes: dislikesResult.count ?? 0,
        works: worksResult.count ?? 0,
        notWorking: notWorkingResult.count ?? 0,
      })
      if (!session) {
        if (active) { setMyVote(null); setIsSaved(false); setMyFeedback(null) }
        return
      }
      const [voteResult, savedResult, feedbackResult] = await Promise.all([
        client.from('script_likes').select('value').eq('script_id', script.id).eq('user_id', session.id).maybeSingle(),
        client.from('saved_scripts').select('script_id').eq('script_id', script.id).eq('user_id', session.id).maybeSingle(),
        client.from('script_feedback').select('works').eq('script_id', script.id).eq('user_id', session.id).maybeSingle(),
      ])
      const personalError = voteResult.error ?? savedResult.error ?? feedbackResult.error
      if (personalError) {
        if (active) { setError(true); setStatus(explainSupabaseError(personalError)) }
        return
      }
      if (active) {
        setMyVote(voteResult.data?.value ?? null)
        setIsSaved(Boolean(savedResult.data))
        setMyFeedback(feedbackResult.data?.works ?? null)
      }
    }
    void loadEngagement()
    return () => { active = false }
  }, [script?.id, session?.id])

  const vote = async (value: 1 | -1) => {
    if (!script || !supabase) return
    if (!session) { window.location.assign('/login'); return }
    if (postingRestriction) return
    const previous = myVote
    const next = previous === value ? null : value
    const result = next === null
      ? await supabase.from('script_likes').delete().eq('script_id', script.id).eq('user_id', session.id)
      : await supabase.from('script_likes').upsert({ script_id: script.id, user_id: session.id, value: next }, { onConflict: 'script_id,user_id' })
    if (result.error) { setError(true); setStatus(result.error.message); return }
    setMyVote(next)
    setCounts((current) => ({
      ...current,
      likes: current.likes + (next === 1 ? 1 : 0) - (previous === 1 ? 1 : 0),
      dislikes: current.dislikes + (next === -1 ? 1 : 0) - (previous === -1 ? 1 : 0),
    }))
    setStatus(next === null ? 'Your reaction was removed.' : next === 1 ? 'You liked this resource.' : 'You marked this resource down.')
    setError(false)
  }

  const toggleSaved = async () => {
    if (!script || !supabase) return
    if (!session) { window.location.assign('/login'); return }
    const result = isSaved
      ? await supabase.from('saved_scripts').delete().eq('script_id', script.id).eq('user_id', session.id)
      : await supabase.from('saved_scripts').insert({ script_id: script.id, user_id: session.id })
    if (result.error) { setError(true); setStatus(result.error.message); return }
    setIsSaved(!isSaved)
    setStatus(isSaved ? 'Removed from your favorites.' : 'Added to your favorites.')
    setError(false)
  }

  const voteWorks = async (works: boolean) => {
    if (!script || !supabase) return
    if (!session) { window.location.assign('/login'); return }
    const previous = myFeedback
    const next = previous === works ? null : works
    const result = next === null
      ? await supabase.from('script_feedback').delete().eq('script_id', script.id).eq('user_id', session.id)
      : await supabase.from('script_feedback').upsert({ script_id: script.id, user_id: session.id, works: next }, { onConflict: 'script_id,user_id' })
    if (result.error) { setError(true); setStatus(explainSupabaseError(result.error)); return }
    setMyFeedback(next)
    setCounts((current) => ({
      ...current,
      works: current.works + (next === true ? 1 : 0) - (previous === true ? 1 : 0),
      notWorking: current.notWorking + (next === false ? 1 : 0) - (previous === false ? 1 : 0),
    }))
    setStatus(next === null ? 'Your feedback was removed.' : 'Thanks for testing this resource.')
    setError(false)
  }

  const postComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!script || !supabase) return
    if (!session) { window.location.assign('/login'); return }
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const body = String(form.get('body') ?? '').trim()
    if (!body) return
    setBusy(true)
    const comment = {
      id: crypto.randomUUID(),
      script_id: script.id,
      author_id: session.id,
      body,
      created_at: new Date().toISOString(),
    }
    const { error: commentError } = await supabase.from('comments').insert(comment)
    setBusy(false)
    if (commentError) { setError(true); setStatus(commentError.message); return }
    setComments((current) => [{ id: comment.id, body, created_at: comment.created_at, author: 'you', authorVerified: false, authorIsMod: isAdmin }, ...current])
    formElement.reset()
    setError(false)
    setStatus('Comment posted.')
  }

  const openReport = (target: ReportTarget) => {
    if (!session) {
      window.location.assign('/login')
      return
    }
    setStatus('')
    setError(false)
    setReportReason('')
    setReportTarget(target)
  }

  const deleteComment = async (comment: ScriptComment) => {
    if (!isAdmin || !supabase || deletingCommentId) return
    if (!window.confirm('Permanently delete this comment and any replies? This cannot be undone.')) return
    setDeletingCommentId(comment.id)
    const { error: deleteError } = await supabase.from('comments').delete().eq('id', comment.id)
    setDeletingCommentId('')
    if (deleteError) {
      setError(true)
      setStatus(`Could not delete comment: ${deleteError.message}`)
      return
    }
    setComments((current) => current.filter((item) => item.id !== comment.id))
    setError(false)
    setStatus('Comment and any replies were deleted.')
  }

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!script || !reportTarget || !supabase || !session) return
    const reason = reportReason.trim()
    if (reason.length < 10) {
      setError(true)
      setStatus('Please provide at least 10 characters explaining the report.')
      return
    }

    setReporting(true)
    setStatus('')
    setError(false)
    const { error: reportError } = await supabase.from('reports').insert({
      reporter_id: session.id,
      script_id: reportTarget.commentId ? null : script.id,
      comment_id: reportTarget.commentId,
      reason,
    })
    setReporting(false)
    if (reportError) {
      setError(true)
      setStatus(`Could not submit report: ${explainSupabaseError(reportError)}`)
      return
    }
    setReportTarget(null)
    setReportReason('')
    setStatus('Report submitted for moderator review.')
  }

  const copySource = async () => {
    if (!script) return
    try {
      await navigator.clipboard.writeText(formatScriptSource(script.source_code))
      setStatus('Luau source copied to clipboard.')
      setError(false)
    } catch {
      setStatus('Clipboard access is unavailable in this browser.')
      setError(true)
    }
  }

  const videoEmbedUrl = script ? getVideoEmbedUrl(script.video_url) : null

  return (
    <PageFrame current="script">
      <section className="script-detail-page">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        {loading ? <div className="page-loading">Loading script…</div>
          : !script ? <div className="upload-login-card"><Code2 size={25} /><h1>Resource unavailable</h1><p>{status || 'This script could not be loaded.'}</p><a className="page-primary-link" href="/home">Browse resources <ArrowRight size={15} /></a></div>
            : <>
              <header className="script-detail-heading">
                <div className="script-detail-kicker"><span>{script.category?.name ?? 'Roblox Lua'}</span><span>·</span><span>Luau</span>{script.visibility === 'private' && <span className="script-private-tag">Private</span>}</div>
                <h1>{script.title}</h1>
                <p>{script.description}</p>
                <div className="script-detail-byline">
                  <a className="script-detail-author" href={`/profile?username=${encodeURIComponent(script.author?.username ?? '')}`}>
                    <span className="script-detail-avatar">{script.author?.avatar_url ? <img src={script.author.avatar_url} alt="" /> : (script.author?.username ?? 'C').slice(0, 1).toUpperCase()}</span>
                    <span><b>{script.author?.username ?? 'Creator'}{script.author?.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{script.author?.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</b><small>Creator</small></span>
                  </a>
                  <span><Eye size={14} /> {Number(script.views).toLocaleString()} views</span>
                  <div className="script-game-link">
                    {script.game_icon_url && <img src={script.game_icon_url} alt="" />}
                    <span>{script.game_name}{script.game_id && <small>Place ID: {script.game_id}</small>}</span>
                    {script.game_id && <a className="script-game-play" href={`https://www.roblox.com/games/${encodeURIComponent(script.game_id)}/`} target="_blank" rel="noopener noreferrer"><Gamepad2 size={13} /> Play game</a>}
                  </div>
                  <span className={`script-key-tag ${script.has_key_system ? script.key_type : 'none'}`}>{script.has_key_system ? `Has key · ${script.key_type === 'paid' ? 'Paid' : 'Free'}` : 'No key'}</span>
                  <span>{new Date(script.created_at).toLocaleDateString()}</span>
                  {session?.id === script.author_id && <a className="page-secondary-link" href={`/upload?id=${encodeURIComponent(script.id)}`}><Pencil size={14} /> Edit</a>}
                  <button className="script-report-button" onClick={() => openReport({ commentId: null, label: 'this resource' })}><Flag size={14} /> Report</button>
                </div>
              </header>

              {script.visibility === 'public' && <AdSenseAd />}
              <div className="script-detail-grid">
                <main className="script-detail-main">
                  {videoEmbedUrl && <section className="script-video-card"><div className="script-section-title"><div><Play size={16} /><h2>Video</h2></div></div><div className="script-video-frame"><iframe src={videoEmbedUrl} title={`${script.title} video`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div></section>}
                  <section className="script-code-card">
                    <div className="script-code-toolbar"><span><Code2 size={15} /> SOURCE CODE <i>Luau</i></span><button className="page-secondary-button" onClick={copySource}><Copy size={14} /> Copy code</button></div>
                    <pre className="script-detail-code"><code>{formatScriptSource(script.source_code)}</code></pre>
                  </section>
                  <section className="script-comments-card">
                    <div className="script-section-title"><div><MessageCircle size={17} /><h2>Comments</h2><span>{comments.length}</span></div></div>
                    {postingRestriction && <div className="page-notice page-notice-error">{postingRestriction}</div>}
                    <form className="script-comment-form" onSubmit={postComment}>
                      <textarea name="body" required maxLength={2000} placeholder={session ? 'Share a helpful comment about this resource…' : 'Sign in to join the conversation'} />
                      <button className="page-primary-button" type="submit" disabled={busy || Boolean(postingRestriction)}><MessageCircle size={14} /> {busy ? 'Posting…' : 'Post comment'}</button>
                    </form>
                    <div className="script-comment-list">
                      {comments.map((comment) => <article className="script-comment" key={comment.id}><span className="script-detail-avatar">{comment.author.slice(0, 1).toUpperCase()}</span><div><b>{comment.author}{comment.authorVerified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{comment.authorIsMod && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</b><time>{new Date(comment.created_at).toLocaleString()}</time><p>{comment.body}</p><button className="script-comment-report" onClick={() => openReport({ commentId: comment.id, label: 'this comment' })}><Flag size={12} /> Report comment</button>{isAdmin && <button className="script-comment-report script-comment-delete" disabled={Boolean(deletingCommentId)} onClick={() => void deleteComment(comment)}><Trash2 size={12} /> {deletingCommentId === comment.id ? 'Deleting…' : 'Delete comment'}</button>}</div></article>)}
                      {!comments.length && <p className="script-comment-empty">No comments yet. Be the first to share constructive feedback.</p>}
                    </div>
                  </section>
                </main>
                <aside className="script-detail-aside">
                  <section className="script-action-card">
                    <div className="script-section-title"><div><Check size={17} /><h2>Community feedback</h2></div></div>
                    <div className="script-vote-row">
                      <button className={myVote === 1 ? 'is-selected' : ''} onClick={() => vote(1)}><ThumbsUp size={16} /> Helpful <b>{counts.likes}</b></button>
                      <button className={myVote === -1 ? 'is-selected' : ''} onClick={() => vote(-1)}><ThumbsDown size={16} /> Not helpful <b>{counts.dislikes}</b></button>
                    </div>
                    <button className={`script-favorite-button ${isSaved ? 'is-selected' : ''}`} onClick={toggleSaved}><Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved to favorites' : 'Add to favorites'}</button>
                    <div className="script-working-poll"><b>Does it work for you?</b><p>Share your result to help other creators.</p><div><button className={myFeedback === true ? 'is-selected' : ''} onClick={() => voteWorks(true)}><Check size={14} /> Works <span>{counts.works}</span></button><button className={myFeedback === false ? 'is-selected' : ''} onClick={() => voteWorks(false)}><X size={14} /> Not yet <span>{counts.notWorking}</span></button></div></div>
                    {status && <div className={error ? 'page-notice page-notice-error' : 'page-notice'}>{status}</div>}
                  </section>
                  <section className="script-detail-note"><Code2 size={17} /><b>Review before use</b><p>User-submitted scripts may not be safe or suitable for your project. Review code before running it.</p><a href="/rules">Read community rules <ArrowRight size={14} /></a></section>
                </aside>
              </div>
              {reportTarget && <div className="modal-backdrop" onMouseDown={(event) => {
                if (event.target === event.currentTarget && !reporting) setReportTarget(null)
              }}>
                <section className="dialog form-dialog report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title">
                  <div className="dialog-head"><span className="dialog-breadcrumb"><span>COMMUNITY</span><span>/</span><span>REPORT</span></span><button className="icon-button" type="button" aria-label="Close report dialog" disabled={reporting} onClick={() => setReportTarget(null)}><X size={16} /></button></div>
                  <div className="dialog-icon"><Flag size={18} /></div>
                  <h2 id="report-dialog-title">Report {reportTarget.label}</h2>
                  <p className="form-subtitle">Tell moderators what needs review. Reports are private and reviewed by the team.</p>
                  <form className="dialog-form" onSubmit={submitReport}>
                    <label htmlFor="report-reason">Reason<textarea id="report-reason" value={reportReason} onChange={(event) => setReportReason(event.target.value)} required minLength={10} maxLength={1000} rows={5} placeholder="Describe the issue (at least 10 characters)." /></label>
                    {status && <div className={error ? 'page-notice page-notice-error' : 'page-notice'}>{status}</div>}
                    <div className="report-dialog-actions"><button className="page-secondary-button" type="button" disabled={reporting} onClick={() => setReportTarget(null)}>Cancel</button><button className="page-primary-button" type="submit" disabled={reporting || reportReason.trim().length < 10}><Flag size={14} /> {reporting ? 'Submitting…' : 'Submit report'}</button></div>
                  </form>
                </section>
              </div>}
            </>}
      </section>
    </PageFrame>
  )
}
