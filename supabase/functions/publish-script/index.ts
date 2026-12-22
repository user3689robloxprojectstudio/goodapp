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

function isHttpsUrl(value: unknown, hosts: string[]) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase()) && !url.username && !url.password
  } catch {
    return false
  }
}

function isRobloxGameUrl(value: unknown, gameId: string) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      url.hostname.toLowerCase() === 'www.roblox.com' &&
      url.pathname.match(/^\/games\/(\d+)(?:\/|$)/)?.[1] === gameId &&
      !url.username && !url.password
  } catch {
    return false
  }
}

function isRobloxCdnUrl(value: unknown) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      url.hostname.toLowerCase().endsWith('.rbxcdn.com') &&
      !url.username && !url.password
  } catch {
    return false
  }
}

function normalizeKeySteps(value: unknown) {
  if (!Array.isArray(value) || value.length > 5) return null
  const steps: { title: string; url: string; seconds: number }[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return null
    const { title, url, seconds } = entry
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 100 ||
      typeof url !== 'string' || url.trim().length > 2048 || !Number.isInteger(seconds) || seconds < 5 || seconds > 60) return null
    try {
      const parsed = new URL(url.trim())
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null
    } catch {
      return null
    }
    steps.push({ title: title.trim(), url: url.trim(), seconds })
  }
  return steps
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST to publish a script.' }, 405)

  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Sign in before publishing a script.' }, 401)

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY')
  if (!projectUrl || !anonKey || !serviceRoleKey || !turnstileSecret) {
    return jsonResponse({ error: 'Script publishing is not configured on the server.' }, 500)
  }

  let payload: Record<string, unknown>
  try {
    payload = await request.json() as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'The request body must be valid JSON.' }, 400)
  }

  const captchaToken = payload.captchaToken
  if (typeof captchaToken !== 'string' || !captchaToken) {
    return jsonResponse({ error: 'Complete the Cloudflare security check before publishing.' }, 400)
  }
  const origin = request.headers.get('origin')
  if (!origin) return jsonResponse({ error: 'The request origin could not be verified.' }, 400)

  try {
    const challenge = new URLSearchParams({ secret: turnstileSecret, response: captchaToken })
    const verificationResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: challenge,
    })
    if (!verificationResponse.ok) return jsonResponse({ error: 'Cloudflare verification is temporarily unavailable.' }, 502)
    const verification = await verificationResponse.json() as { success?: boolean; hostname?: string }
    if (!verification.success || verification.hostname !== new URL(origin).hostname) {
      return jsonResponse({ error: 'The Cloudflare security check failed or expired. Please try again.' }, 400)
    }
  } catch {
    return jsonResponse({ error: 'Cloudflare verification is temporarily unavailable.' }, 502)
  }

  const accessToken = authorization.slice('Bearer '.length)
  const userClient = createClient(projectUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  })
  const { data: userData, error: authError } = await userClient.auth.getUser(accessToken)
  if (authError || !userData.user) return jsonResponse({ error: 'Your session is invalid. Sign in again and retry.' }, 401)

  const { data: canPost, error: eligibilityError } = await userClient.rpc('can_post')
  if (eligibilityError) return jsonResponse({ error: `Could not verify posting eligibility: ${eligibilityError.message}` }, 500)
  if (!canPost) return jsonResponse({ error: 'This account is not permitted to publish scripts.' }, 403)

  const {
    id, title, game_name: gameName, game_id: gameId, game_url: gameUrl,
    game_icon_url: gameIconUrl, has_key_system: hasKeySystem, key_type: keyType,
    description, source_code: sourceCode, category_id: categoryId, visibility,
    thumbnail_url: thumbnailUrl, video_url: videoUrl, is_universal: isUniversal, kind,
    name, image_url: imageUrl, key_value: keyValue, key_steps: keySteps,
  } = payload

  if (kind === 'key') {
    const normalizedSteps = normalizeKeySteps(keySteps)
    if (!normalizedSteps || normalizedSteps.length === 0) {
      return jsonResponse({ error: 'Add between 1 and 5 HTTPS steps, each with a title.' }, 400)
    }
    if (!isUuid(id) || typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 100 ||
      typeof keyValue !== 'string' || keyValue.trim().length < 1 || keyValue.length > 500 ||
      !['unlisted', 'private'].includes(String(visibility))) {
      return jsonResponse({ error: 'Enter a name, key, and valid visibility.' }, 400)
    }
    const expectedPrefix = `${projectUrl}/storage/v1/object/public/profile-media/${userData.user.id}/key-image-`
    if (typeof imageUrl !== 'string' || imageUrl.length > 2048 || !imageUrl.startsWith(expectedPrefix) ||
      !/^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/i.test(imageUrl.slice(expectedPrefix.length))) {
      return jsonResponse({ error: 'The key image URL is invalid.' }, 400)
    }
    const admin = createClient(projectUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const { error: insertError } = await admin.from('key_uploads').insert({
      id, owner_id: userData.user.id, name: name.trim(), image_url: imageUrl,
      key_value: keyValue.trim(), visibility, key_steps: normalizedSteps,
    })
    if (insertError) return jsonResponse({ error: `Could not publish the key: ${insertError.message}` }, 400)
    return jsonResponse({ id })
  }

  if (kind !== undefined && kind !== 'script') return jsonResponse({ error: 'Unknown upload type.' }, 400)

  if (!isUuid(id)) return jsonResponse({ error: 'The script ID is invalid. Refresh and try again.' }, 400)
  if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 100) {
    return jsonResponse({ error: 'Enter a script title between 4 and 100 characters.' }, 400)
  }
  if (isUniversal !== undefined && typeof isUniversal !== 'boolean') return jsonResponse({ error: 'The universal script setting is invalid.' }, 400)
  if (typeof gameName !== 'string' || gameName.trim().length < 2 || gameName.trim().length > 100) {
    return jsonResponse({ error: 'Choose a game or mark the script as universal.' }, 400)
  }
  if (isUniversal === true
    ? gameName !== 'Universal' || gameId !== null || gameUrl !== null || gameIconUrl !== null
    : typeof gameId !== 'string' || !/^\d{1,20}$/.test(gameId) || !isRobloxGameUrl(gameUrl, gameId)) {
    return jsonResponse({ error: 'Resolve a valid Roblox game link, or mark the script as universal.' }, 400)
  }
  if (typeof hasKeySystem !== 'boolean' || !['free', 'paid'].includes(String(keyType))) {
    return jsonResponse({ error: 'Choose a valid key-system setting and key type.' }, 400)
  }
  if (typeof description !== 'string' || description.trim().length < 20 || description.trim().length > 2000) {
    return jsonResponse({ error: 'Enter a description between 20 and 2000 characters.' }, 400)
  }
  if (typeof sourceCode !== 'string' || sourceCode.trim().length < 1 || sourceCode.length > 50000) {
    return jsonResponse({ error: 'Enter script source code of up to 50000 characters.' }, 400)
  }
  if (!isUuid(categoryId)) return jsonResponse({ error: 'Select a valid script category.' }, 400)
  if (!['public', 'private'].includes(String(visibility))) return jsonResponse({ error: 'Choose public or private script visibility.' }, 400)
  if (hasKeySystem === false && keyType !== 'free') {
    return jsonResponse({ error: 'A script without a key system must use the free key type.' }, 400)
  }
  if (gameIconUrl !== null && !isRobloxCdnUrl(gameIconUrl)) {
    return jsonResponse({ error: 'The Roblox game icon URL is invalid.' }, 400)
  }
  if (videoUrl !== null && videoUrl !== undefined && !isHttpsUrl(videoUrl, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com'])) {
    return jsonResponse({ error: 'The video URL is invalid.' }, 400)
  }
  if (thumbnailUrl !== null) {
    const expectedPrefix = `${projectUrl}/storage/v1/object/public/profile-media/${userData.user.id}/script-thumbnail-`
    if (typeof thumbnailUrl !== 'string' || !thumbnailUrl.startsWith(expectedPrefix)) {
      return jsonResponse({ error: 'The cover image URL is invalid.' }, 400)
    }
  }

  const admin = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { error: insertError } = await admin.from('scripts').insert({
    id,
    author_id: userData.user.id,
    title: title.trim(),
    game_name: gameName.trim(),
    is_universal: isUniversal === true,
    game_id: gameId,
    game_url: gameUrl,
    game_icon_url: gameIconUrl,
    has_key_system: hasKeySystem,
    key_type: keyType,
    description: description.trim(),
    source_code: sourceCode,
    category_id: categoryId,
    visibility,
    thumbnail_url: thumbnailUrl,
    video_url: videoUrl || null,
  })
  if (insertError) return jsonResponse({ error: `Could not publish the script: ${insertError.message}` }, 400)

  return jsonResponse({ id })
})
