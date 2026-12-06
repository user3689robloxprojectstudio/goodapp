import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST to delete your account.' }, 405)

  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Sign in again before deleting your account.' }, 401)

  let confirmation: unknown
  try {
    const body = await request.json() as { confirmation?: unknown }
    confirmation = body.confirmation
  } catch {
    return jsonResponse({ error: 'The request body must be valid JSON.' }, 400)
  }
  if (confirmation !== 'DELETE') return jsonResponse({ error: 'Explicit account deletion confirmation is required.' }, 400)

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!projectUrl || !serviceRoleKey) return jsonResponse({ error: 'Account deletion is not configured on the server.' }, 500)

  const admin = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const accessToken = authorization.slice('Bearer '.length)
  const { data: userData, error: authError } = await admin.auth.getUser(accessToken)
  if (authError || !userData.user) return jsonResponse({ error: 'Your session is invalid. Sign in again and retry.' }, 401)

  try {
    const storage = admin.storage.from('profile-media')
    const listFiles = async (prefix: string): Promise<string[]> => {
      const paths: string[] = []
      let offset = 0
      while (true) {
        const { data, error } = await storage.list(prefix, { limit: 1000, offset })
        if (error) throw new Error(`Could not list profile images: ${error.message}`)
        const entries = data ?? []
        for (const entry of entries) {
          const path = `${prefix}/${entry.name}`
          if (entry.id) paths.push(path)
          else paths.push(...await listFiles(path))
        }
        if (entries.length < 1000) break
        offset += entries.length
      }
      return paths
    }

    const paths = await listFiles(userData.user.id)
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await storage.remove(paths.slice(index, index + 100))
      if (error) throw new Error(`Could not remove profile images: ${error.message}`)
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userData.user.id)
    if (deleteError) throw new Error(`Could not delete the account: ${deleteError.message}`)
    return jsonResponse({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected account deletion failure.'
    return jsonResponse({ error: message }, 500)
  }
})
