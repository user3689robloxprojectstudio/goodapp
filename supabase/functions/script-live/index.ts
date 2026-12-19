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

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function isPlaceId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,20}$/.test(value)
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST to report executor activity.' }, 405)

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!projectUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Live executor tracking is not configured on the server.' }, 500)
  }

  let payload: Record<string, unknown>
  try {
    payload = await request.json() as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'The request body must be valid JSON.' }, 400)
  }

  const { action, script_id: scriptId, session_id: sessionId, place_id: placeId } = payload
  if (!['join', 'heartbeat', 'leave'].includes(String(action))) {
    return jsonResponse({ error: 'The activity action is invalid.' }, 400)
  }
  if (!isUuid(scriptId) || !isUuid(sessionId) || !isPlaceId(placeId)) {
    return jsonResponse({ error: 'The script, session, or place ID is invalid.' }, 400)
  }

  const admin = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: script, error: scriptError } = await admin
    .from('scripts')
    .select('game_id')
    .eq('id', scriptId)
    .eq('visibility', 'public')
    .eq('moderation_status', 'active')
    .maybeSingle()

  if (scriptError) return jsonResponse({ error: `Could not validate the script: ${scriptError.message}` }, 500)
  if (!script?.game_id || script.game_id !== placeId) {
    return jsonResponse({ error: 'The script is not available for this Roblox place.' }, 403)
  }

  const cutoff = new Date(Date.now() - 90 * 1000).toISOString()
  const { error: cleanupError } = await admin
    .from('script_live_sessions')
    .delete()
    .lt('last_seen_at', cutoff)
  if (cleanupError) return jsonResponse({ error: `Could not clean stale sessions: ${cleanupError.message}` }, 500)

  if (action === 'leave') {
    const { error: leaveError } = await admin
      .from('script_live_sessions')
      .delete()
      .eq('script_id', scriptId)
      .eq('session_id', sessionId)
    if (leaveError) return jsonResponse({ error: `Could not leave the live session: ${leaveError.message}` }, 500)
    return jsonResponse({ ok: true })
  }

  const now = new Date().toISOString()
  const session = action === 'join'
    ? { script_id: scriptId, session_id: sessionId, place_id: placeId, joined_at: now, last_seen_at: now }
    : { script_id: scriptId, session_id: sessionId, place_id: placeId, last_seen_at: now }
  const { error: sessionError } = await admin
    .from('script_live_sessions')
    .upsert(session, { onConflict: 'script_id,session_id' })
  if (sessionError) return jsonResponse({ error: `Could not update the live session: ${sessionError.message}` }, 500)

  return jsonResponse({ ok: true })
})
