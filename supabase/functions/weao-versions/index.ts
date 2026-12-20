const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

let cache: { versions: Record<string, string | null>; expiresAt: number } | null = null

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'GET') return jsonResponse({ error: 'Use GET to load Roblox versions.' }, 405)
  if (cache && cache.expiresAt > Date.now()) return jsonResponse({ versions: cache.versions })

  try {
    const response = await fetch('https://weao.xyz/api/versions/current', {
      headers: { 'User-Agent': 'WEAO-3PService' },
      signal: AbortSignal.timeout(10000),
    })
    if (response.status === 429) return jsonResponse({ error: 'WEAO is rate limiting requests. Please try again later.' }, 429)
    if (!response.ok) return jsonResponse({ error: `WEAO is unavailable (HTTP ${response.status}).` }, 502)
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return jsonResponse({ error: 'WEAO returned an unexpected version response.' }, 502)
    }
    const entry = data as Record<string, unknown>
    const versions = {
      Windows: optionalString(entry.Windows),
      Mac: optionalString(entry.Mac),
      Android: optionalString(entry.Android),
      iOS: optionalString(entry.iOS),
    }
    if (!Object.values(versions).some(Boolean)) return jsonResponse({ error: 'WEAO returned no Roblox versions.' }, 502)
    cache = { versions, expiresAt: Date.now() + 5 * 60 * 1000 }
    return jsonResponse({ versions })
  } catch (error) {
    console.error('WEAO version request failed:', error)
    return jsonResponse({ error: 'Could not load Roblox versions from WEAO.' }, 502)
  }
})
