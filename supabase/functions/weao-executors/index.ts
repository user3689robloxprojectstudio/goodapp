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

function optionalBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function optionalPercentage(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'GET') return jsonResponse({ error: 'Use GET to load executor statuses.' }, 405)

  try {
    const response = await fetch('https://weao.xyz/api/status/exploits', {
      headers: { 'User-Agent': 'WEAO-3PService' },
      signal: AbortSignal.timeout(10000),
    })
    if (response.status === 429) return jsonResponse({ error: 'WEAO is rate limiting requests. Please try again later.' }, 429)
    if (!response.ok) return jsonResponse({ error: `WEAO is unavailable (HTTP ${response.status}).` }, 502)

    const data: unknown = await response.json()
    if (!Array.isArray(data)) return jsonResponse({ error: 'WEAO returned an unexpected response.' }, 502)

    const executors = data.map((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const entry = item as Record<string, unknown>
      const id = optionalString(entry._id)
      const title = optionalString(entry.title)
      if (!id || !title) return null
      const slug = entry.slug && typeof entry.slug === 'object' && !Array.isArray(entry.slug)
        ? entry.slug as Record<string, unknown> : null
      return {
        id,
        title,
        version: optionalString(entry.version),
        updatedDate: optionalString(entry.updatedDate),
        platform: optionalString(entry.platform),
        cost: optionalString(entry.cost),
        free: optionalBoolean(entry.free),
        detected: optionalBoolean(entry.detected),
        updateStatus: optionalBoolean(entry.updateStatus),
        website: optionalString(entry.websitelink),
        discord: optionalString(entry.discordlink),
        purchase: optionalString(entry.purchaselink),
        description: optionalString(slug?.fullDescription),
        robloxVersion: optionalString(entry.rbxversion),
        uncPercentage: optionalPercentage(entry.uncPercentage),
        suncPercentage: optionalPercentage(entry.suncPercentage),
        decompiler: optionalBoolean(entry.decompiler),
        multiInject: optionalBoolean(entry.multiInject),
        keySystem: optionalBoolean(entry.keysystem),
      }
    })
    if (executors.some((item) => item === null)) {
      return jsonResponse({ error: 'WEAO returned an invalid executor entry.' }, 502)
    }

    return jsonResponse({ executors })
  } catch (error) {
    console.error('WEAO request failed:', error)
    return jsonResponse({ error: 'Could not load executor statuses from WEAO.' }, 502)
  }
})
