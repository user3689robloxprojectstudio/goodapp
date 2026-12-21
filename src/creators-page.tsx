import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Search, UserPlus, UserRound, UserRoundCheck } from 'lucide-react'
import { PageFrame } from './pages'
import { explainSupabaseError, isSupabaseConfigured, supabase } from './supabase'
import { AdSenseAd } from './AdSenseAd'

type Creator = {
  id: string
  username: string
  bio: string
  avatar_url: string | null
  verified: boolean
  role: string
}

type ViewerSession = { id: string }

export function CreatorsPage() {
  const [session, setSession] = useState<ViewerSession | null>(null)
  const [creators, setCreators] = useState<Creator[]>([])
  const [followingIds, setFollowingIds] = useState<string[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(true)
  const [busyCreatorId, setBusyCreatorId] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const { data: listener } = client.auth.onAuthStateChange((_event, authSession) => {
      if (active) setSession(authSession ? { id: authSession.user.id } : null)
    })
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) {
        setError(true)
        setStatus(`Could not check sign-in status: ${sessionError.message}`)
      } else {
        setSession(data.session ? { id: data.session.user.id } : null)
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) {
      setBusy(false)
      return
    }
    let active = true
    const loadCreators = async () => {
      setBusy(true)
      setStatus('')
      setError(false)
      let query = client.from('profiles')
        .select('id,username,bio,avatar_url,verified,role')
        .order('username')
        .limit(50)
      const searchTerm = search.trim().replace(/[\\%_]/g, '\\$&')
      if (searchTerm) query = query.ilike('username', `%${searchTerm}%`)
      const { data, error: creatorsError } = await query
      if (!active) return
      if (creatorsError) {
        setCreators([])
        setBusy(false)
        setError(true)
        setStatus(explainSupabaseError(creatorsError))
        return
      }
      const results = (data ?? []) as Creator[]
      setCreators(results)
      if (session && results.length) {
        const { data: follows, error: followsError } = await client.from('creator_follows')
          .select('followed_id')
          .eq('follower_id', session.id)
          .in('followed_id', results.map((creator) => creator.id))
        if (!active) return
        if (followsError) {
          setBusy(false)
          setError(true)
          setStatus(explainSupabaseError(followsError))
          return
        }
        setFollowingIds((follows ?? []).map((follow) => follow.followed_id))
      } else {
        setFollowingIds([])
      }
      setBusy(false)
    }
    void loadCreators()
    return () => { active = false }
  }, [search, session?.id])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSearch(searchInput.trim())
  }

  const toggleFollow = async (creator: Creator) => {
    const client = supabase
    if (!session) {
      window.location.assign('/login')
      return
    }
    if (!client || busyCreatorId) return
    setBusyCreatorId(creator.id)
    setStatus('')
    setError(false)
    const isFollowing = followingIds.includes(creator.id)
    const result = isFollowing
      ? await client.from('creator_follows').delete().eq('follower_id', session.id).eq('followed_id', creator.id)
      : await client.from('creator_follows').insert({ follower_id: session.id, followed_id: creator.id })
    setBusyCreatorId('')
    if (result.error) {
      setError(true)
      setStatus(explainSupabaseError(result.error))
      return
    }
    setFollowingIds((current) => isFollowing
      ? current.filter((id) => id !== creator.id)
      : [...current, creator.id])
  }

  return (
    <PageFrame current="creators">
      <section className="creators-page">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        <div className="admin-page-heading">
          <div><span className="standalone-eyebrow"><UserRound size={14} /> COMMUNITY</span><h1>Find creators</h1><p>Search creator profiles and follow the people whose work you enjoy.</p></div>
          <a className="page-secondary-link" href="/profile">Your profile <ArrowRight size={14} /></a>
        </div>
        <form className="creator-search" onSubmit={submitSearch}>
          <Search size={18} />
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search creators by username..." aria-label="Search creators by username" />
          <button className="page-primary-button" type="submit">Search</button>
        </form>
        <AdSenseAd />
        {status && <div className={`page-notice ${error ? 'page-notice-error' : ''}`} role={error ? 'alert' : 'status'}>{status}</div>}
        {!isSupabaseConfigured ? <div className="page-notice page-notice-error">Connect Supabase to search creator profiles.</div>
          : busy ? <div className="page-loading">Searching creators…</div>
            : creators.length ? <div className="creator-grid">
              {creators.map((creator) => {
                const isSelf = creator.id === session?.id
                const isFollowing = followingIds.includes(creator.id)
                return <article className="creator-card" key={creator.id}>
                  <a className="creator-card-profile" href={`/profile?username=${encodeURIComponent(creator.username)}`}>
                    <span className="creator-avatar">{creator.avatar_url ? <img src={creator.avatar_url} alt="" /> : creator.username.slice(0, 1).toUpperCase()}</span>
                    <span className="creator-card-copy"><b>{creator.username}{creator.verified && <img className="verified-badge-icon" src="/assets/verified-badge.svg" alt="Verified creator" />}{creator.role === 'admin' && <img className="mod-badge-icon" src="/assets/moderator-badge.svg" alt="Moderator" />}</b><span>{creator.bio || 'This creator has not added a bio yet.'}</span></span>
                  </a>
                  <div className="creator-card-actions">
                    {isSelf
                      ? <span className="creator-you"><UserRoundCheck size={14} /> You</span>
                      : <button className={isFollowing ? 'creator-follow-button following' : 'creator-follow-button'} type="button" disabled={Boolean(busyCreatorId)} onClick={() => toggleFollow(creator)}>
                        {isFollowing ? <UserRoundCheck size={15} /> : <UserPlus size={15} />}
                        {busyCreatorId === creator.id ? 'Please wait…' : isFollowing ? 'Following' : session ? 'Follow' : 'Log in to follow'}
                      </button>}
                    <a href={`/profile?username=${encodeURIComponent(creator.username)}`} aria-label={`View ${creator.username}'s profile`}>View profile <ArrowRight size={13} /></a>
                  </div>
                </article>
              })}
            </div>
            : <div className="empty-state"><div><Search size={24} /></div><h3>No creators found</h3><p>Try a different username.</p></div>}
        {!busy && creators.length === 50 && <p className="creator-results-note">Showing the first 50 creators. Search to narrow the results.</p>}
      </section>
    </PageFrame>
  )
}
