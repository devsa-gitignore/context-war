import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const backendUrl = (process.env.CONTEXT_WAR_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
  try {
    const response = await fetch(`${backendUrl}/api/eval/latest`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    return new NextResponse(await response.text(), { status: response.status, headers: { 'content-type': 'application/json' } })
  } catch {
    return NextResponse.json({ error: 'The engine is not reachable.' }, { status: 503 })
  }
}
