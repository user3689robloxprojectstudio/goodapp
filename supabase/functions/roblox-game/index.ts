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
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST for Roblox game lookup.' }, 405)

  let placeId: string
  try {
    const body = await request.json() as { placeId?: unknown }
    if (typeof body.placeId !== 'string' || !/^\d{1,20}$/.test(body.placeId)) {
      return jsonResponse({ error: 'A valid Roblox place ID is required.' }, 400)
    }
    placeId = body.placeId
  } catch {
    return jsonResponse({ error: 'The request body must be valid JSON.' }, 400)
  }

  try {
    const universeResponse = await fetch(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`)
    if (!universeResponse.ok) return jsonResponse({ error: `Roblox place lookup failed (${universeResponse.status}).` }, 502)
    const universe = await universeResponse.json() as { universeId?: number }
    if (!universe.universeId) return jsonResponse({ error: 'Roblox did not return details for that game link.' }, 404)

    const gameResponse = await fetch(`https://games.roblox.com/v1/games?universeIds=${universe.universeId}`)
    if (!gameResponse.ok) return jsonResponse({ error: `Roblox game details lookup failed (${gameResponse.status}).` }, 502)
    const gameData = await gameResponse.json() as { data?: { name?: string }[] }
    const gameName = gameData.data?.[0]?.name
    if (!gameName) return jsonResponse({ error: 'Roblox did not return a name for that game link.' }, 404)

    const imageResponse = await fetch(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${universe.universeId}&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`)
    if (!imageResponse.ok) return jsonResponse({ error: `Roblox game image lookup failed (${imageResponse.status}).` }, 502)
    const imageData = await imageResponse.json() as { data?: { imageUrl?: string }[] }

    return jsonResponse({
      id: placeId,
      name: gameName,
      url: `https://www.roblox.com/games/${placeId}/`,
      icon: imageData.data?.[0]?.imageUrl ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Roblox lookup failure.'
    return jsonResponse({ error: message }, 502)
  }
})
