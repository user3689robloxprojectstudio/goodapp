import { explainSupabaseError, supabase } from './supabase'

export type CreatorScript = {
  id: string
  title: string
  game_name: string
  views: number
  created_at: string
  visibility: 'public' | 'private'
  moderation_status: 'active' | 'banned'
}

type CreatorData = { scripts: CreatorScript[]; likesByScript: Record<string, number> }

export function creatorScriptMetrics({ scripts, likesByScript }: CreatorData) {
  return {
    uploads: scripts.length,
    publicUploads: scripts.filter((script) => script.visibility === 'public' && script.moderation_status === 'active').length,
    privateUploads: scripts.filter((script) => script.visibility === 'private').length,
    hiddenUploads: scripts.filter((script) => script.moderation_status === 'banned').length,
    views: scripts.reduce((total, script) => total + Number(script.views), 0),
    likes: Object.values(likesByScript).reduce((total, likes) => total + likes, 0),
  }
}

export function rankCreatorScripts({ scripts, likesByScript }: CreatorData) {
  return [...scripts].sort((a, b) =>
    Number(b.views) - Number(a.views) || (likesByScript[b.id] ?? 0) - (likesByScript[a.id] ?? 0) || b.created_at.localeCompare(a.created_at),
  )
}

export function filterCreatorScripts(scripts: CreatorScript[], query: string, filter: string) {
  const normalizedQuery = query.trim().toLowerCase()
  return scripts.filter((script) => {
    const matchesQuery = `${script.title} ${script.game_name}`.toLowerCase().includes(normalizedQuery)
    const matchesFilter = filter === 'all' || (filter === 'hidden' ? script.moderation_status === 'banned' : script.moderation_status === 'active' && script.visibility === filter)
    return matchesQuery && matchesFilter
  })
}

export async function loadCreatorScripts(client: NonNullable<typeof supabase>, userId: string): Promise<CreatorData> {
  const scripts: CreatorScript[] = []
  const likesByScript: Record<string, number> = {}
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from('scripts')
      .select('id,title,game_name,views,created_at,visibility,moderation_status')
      .eq('author_id', userId).order('created_at', { ascending: false }).range(offset, offset + pageSize - 1)
    if (error) throw new Error(explainSupabaseError(error))
    if (!data?.length) break
    scripts.push(...data as CreatorScript[])
    if (data.length < pageSize) break
  }
  for (let index = 0; index < scripts.length; index += 100) {
    const ids = scripts.slice(index, index + 100).map((script) => script.id)
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('script_likes').select('script_id')
        .in('script_id', ids).eq('value', 1).order('script_id').order('user_id')
        .range(offset, offset + pageSize - 1)
      if (error) throw new Error(explainSupabaseError(error))
      if (!data?.length) break
      data.forEach((like) => { likesByScript[like.script_id] = (likesByScript[like.script_id] ?? 0) + 1 })
      if (data.length < pageSize) break
    }
  }
  return { scripts, likesByScript }
}
