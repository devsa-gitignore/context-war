import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const backendUrl = process.env.CONTEXT_WAR_API_URL ?? 'http://127.0.0.1:8000'

  try {
    const response = await fetch(`${backendUrl.replace(/\/$/, '')}/api/context-war/trace`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: await request.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(6500),
    })
    const body = await response.text()

    return new NextResponse(body, {
      status: response.status,
      headers: { 'content-type': response.headers.get('content-type') ?? 'application/json' },
    })
  } catch {
    return NextResponse.json(
      { error: 'Context War backend is unavailable. Start the FastAPI service and retry.' },
      { status: 503 },
    )
  }
}
