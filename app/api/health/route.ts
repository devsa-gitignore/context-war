import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Pinged by the Vercel cron to keep the backend Space awake. */
export async function GET() {
  const backendUrl = (process.env.CONTEXT_WAR_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
  try {
    const response = await fetch(`${backendUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
    return NextResponse.json({ frontend: 'ok', backend: response.ok ? 'ok' : `http ${response.status}` }, { status: response.ok ? 200 : 502 })
  } catch {
    return NextResponse.json({ frontend: 'ok', backend: 'unreachable' }, { status: 502 })
  }
}
