import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey) : null
export const isSupabaseConfigured = Boolean(supabase)

export function explainSupabaseError(error: { code?: string; message?: string }) {
  const message = error.message ?? 'An unexpected Supabase error occurred.'
  if (error.code === 'PGRST205' || /could not find the table .*schema cache/i.test(message)) {
    return 'A required Supabase table is missing. Run the latest supabase/schema.sql in the SQL Editor. For an existing installation, run supabase/upgrade-community-features.sql, supabase/upgrade-admin-moderation.sql, supabase/upgrade-script-discovery.sql, supabase/upgrade-creator-follows.sql, and supabase/upgrade-global-announcement.sql as needed.'
  }
  if (error.code === 'PGRST204' || error.code === '42703' || /column .* does not exist/i.test(message)) {
    return 'The Supabase schema is out of date. Run the latest supabase/schema.sql. Existing projects may need supabase/upgrade-community-features.sql, supabase/upgrade-admin-moderation.sql, supabase/upgrade-script-discovery.sql, supabase/upgrade-creator-follows.sql, and supabase/upgrade-global-announcement.sql, then refresh.'
  }
  return message
}
