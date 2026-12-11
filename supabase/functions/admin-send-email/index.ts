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

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Use POST to send an email.' }, 405)

  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Sign in as an administrator to send email.' }, 401)

  let payload: Record<string, unknown>
  try {
    payload = await request.json() as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'The request body must be valid JSON.' }, 400)
  }

  const recipientUserId = payload.recipientUserId
  const subject = typeof payload.subject === 'string' ? payload.subject.trim() : ''
  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  if (!isUuid(recipientUserId)) return jsonResponse({ error: 'Choose a valid recipient account.' }, 400)
  if (!subject || subject.length > 160) return jsonResponse({ error: 'The subject must be between 1 and 160 characters.' }, 400)
  if (!text || text.length > 10000) return jsonResponse({ error: 'The message must be between 1 and 10,000 characters.' }, 400)

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  if (!projectUrl || !anonKey || !serviceRoleKey || !resendApiKey) {
    return jsonResponse({ error: 'Admin email is not configured on the server. Set RESEND_API_KEY and deploy this function.' }, 500)
  }

  const admin = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const accessToken = authorization.slice('Bearer '.length)
  const { data: callerData, error: authError } = await admin.auth.getUser(accessToken)
  if (authError || !callerData.user) return jsonResponse({ error: 'Your session is invalid. Sign in again and retry.' }, 401)

  const callerClient = createClient(projectUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  })
  const { data: isAdmin, error: roleError } = await callerClient.rpc('is_admin')
  if (roleError) return jsonResponse({ error: `Could not verify administrator access: ${roleError.message}` }, 500)
  if (!isAdmin) return jsonResponse({ error: 'Administrator access is required to send email.' }, 403)

  const { data: recipientData, error: recipientError } = await admin.auth.admin.getUserById(recipientUserId)
  if (recipientError) return jsonResponse({ error: `Could not load the recipient account: ${recipientError.message}` }, 500)
  const recipientEmail = recipientData.user?.email
  if (!recipientEmail) return jsonResponse({ error: 'The selected account does not have an email address.' }, 404)

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'ScriptsForExe.net <no-reply@scriptsforexe.net>',
        to: [recipientEmail],
        subject,
        text,
      }),
    })
    const result = await response.json() as { id?: string; message?: string }
    if (!response.ok) {
      return jsonResponse({ error: `Resend rejected the email: ${result.message ?? response.statusText}` }, 502)
    }
    return jsonResponse({ success: true, id: result.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected email delivery failure.'
    return jsonResponse({ error: `Could not reach Resend: ${message}` }, 502)
  }
})
