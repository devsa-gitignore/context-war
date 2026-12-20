import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/context-war/route'

const demo = {
  case_id: 'CW-001',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [
    { id: 'D1', text: 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.' },
    { id: 'D2', text: 'Official transcript, Asha: CGPA 7.2.' },
  ],
}

function req(body: unknown) {
  return new Request('http://localhost/api/context-war', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) })
}

afterEach(() => vi.unstubAllGlobals())

describe('POST /api/context-war', () => {
  it('forwards to the backend and returns its answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ case_id: 'CW-001', decision: 'eligible', evidence: ['D1', 'D2'] }), { status: 200 })))
    const res = await POST(req(demo))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ case_id: 'CW-001', decision: 'eligible', evidence: ['D1', 'D2'] })
  })

  it('returns a valid safe answer when the backend is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down') }))
    const res = await POST(req(demo))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.case_id).toBe('CW-001')
    expect(body.decision).toBe('insufficient_info')
    expect(body.evidence).toEqual(['D1'])
  })

  it('returns a safe answer when the backend replies with an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 502 })))
    const body = await (await POST(req(demo))).json()
    expect(body.decision).toBe('insufficient_info')
    expect(body.evidence.length).toBe(1)
  })

  it('rejects malformed JSON with 400', async () => {
    const res = await POST(req('{not json'))
    expect(res.status).toBe(400)
  })
})
