import type { CaseRequest, CaseTrace } from './types'

export async function runTrace(req: CaseRequest): Promise<CaseTrace> {
  const response = await fetch('/api/context-war/trace', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? (response.status === 503 ? 'The engine is not reachable. Check that the backend is running.' : `The engine rejected the case (HTTP ${response.status}).`))
  }
  return (await response.json()) as CaseTrace
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status}).`)
  return (await response.json()) as T
}
