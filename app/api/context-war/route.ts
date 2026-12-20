import { NextResponse } from 'next/server'
import { isValidAnswer, safeAnswer, type SpecRequest } from '@/lib/safe-answer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 15

/** The graded endpoint. Public, no sign-in. Always answers a well-formed case with valid JSON. */
export async function POST(request: Request) {
  const raw = await request.text()
  let body: SpecRequest
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'Request body must be JSON.' }, { status: 400 })
  }
  const fallback = safeAnswer(body)
  if (!fallback) return NextResponse.json({ error: 'documents must be a non-empty list.' }, { status: 400 })

  const backendUrl = (process.env.CONTEXT_WAR_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '')
  try {
    const response = await fetch(`${backendUrl}/api/context-war`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw,
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
    })
    if (response.ok) {
      const answer = await response.json()
      if (isValidAnswer(answer, body)) return NextResponse.json({ case_id: fallback.case_id, decision: answer.decision, evidence: answer.evidence })
    }
  } catch {
    // fall through to the safe answer
  }
  return NextResponse.json(fallback)
}
