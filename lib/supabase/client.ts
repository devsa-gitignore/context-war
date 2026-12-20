'use client'

import { createBrowserClient } from '@supabase/ssr'
import { MISSING_SUPABASE, SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './env'

let client: ReturnType<typeof createBrowserClient> | null = null

export function supabaseBrowser() {
  if (!supabaseConfigured) throw new Error(MISSING_SUPABASE)
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  return client
}
