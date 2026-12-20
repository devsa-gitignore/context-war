import type { Decision, Expected } from './types'

/** The problem statement's case score: 40 for the decision, up to 60 for evidence. 0 if invalid. */
export function caseScore(resp: { decision: Decision; evidence: string[] }, expected: Expected, requestIds: string[]): number {
  const ids = new Set(requestIds)
  const ev = resp.evidence
  const valid =
    ['eligible', 'ineligible', 'insufficient_info'].includes(resp.decision) &&
    ev.length >= 1 && ev.length <= 5 && new Set(ev).size === ev.length && ev.every((id) => ids.has(id))
  if (!valid) return 0
  const matches = ev.filter((id) => expected.evidence.includes(id)).length
  const evidence = expected.evidence.length ? (120 * matches) / (ev.length + expected.evidence.length) : 0
  return Math.round(((resp.decision === expected.decision ? 40 : 0) + evidence) * 100) / 100
}
