import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from '@/lib/supabase/env'

/** Only the signed-in workspace is guarded. The graded API, /demo and the landing page stay public. */
export function isProtected(pathname: string) {
  return pathname === '/app' || pathname.startsWith('/app/')
}

export async function middleware(request: NextRequest) {
  if (!isProtected(request.nextUrl.pathname)) return NextResponse.next()
  const toLogin = () => {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`
    return NextResponse.redirect(url)
  }
  // Local development without Supabase keys: let the workspace open. Production always requires sign-in.
  if (!supabaseConfigured) return process.env.NODE_ENV === 'production' ? toLogin() : NextResponse.next()

  let response = NextResponse.next({ request })
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const { data } = await supabase.auth.getUser()
  if (!data.user) return toLogin()
  return response
}

export const config = { matcher: ['/app/:path*'] }
