/** Project base URL only: tolerate stray spaces, a trailing slash or a pasted /rest/v1 suffix. */
export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '')
/** New Supabase publishable key (sb_publishable_...); the legacy anon key still works as a fallback. */
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()
/** Accounts work only when both values are set. The graded API never depends on them. */
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
export const MISSING_SUPABASE = 'Accounts are not configured yet: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.'
