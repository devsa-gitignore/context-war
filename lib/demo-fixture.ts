import traces from './demo-traces.json'
import evalLatestJson from './demo-eval-latest.json'
import rulesJson from './demo-rules.json'
import type { CaseRequest, CaseTrace } from './types'

/** Demo mode only. Case traces are real engine output; rule and history figures are illustrative. */
export type EvalRow = { name: string; tags: string[]; decision: string; expected: string; evidence: string[]; expected_evidence: string[]; score: number; mode: string; latency_ms: number }
export type EvalTotals = { cases: number; decision_acc: number; mean_score: number; local_resolution: number; by_mode: Record<string, number> }
export type EvalHistoryRow = { run_at: string; llm?: boolean } & Partial<EvalTotals>
export type EvalLatest = { totals: EvalTotals | null; cases: EvalRow[]; history: EvalHistoryRow[] }
export type Distilled = { cue_type: string; phrase: string; added: string; from_run: string }
export type RulesFile = { version: number; fields: Record<string, { aliases: string[]; kind: string; range: number[] | null; default_op: string }>; cues: Record<string, string[]>; distilled: Distilled[] }

type Variant = { request: CaseRequest; trace: CaseTrace }
const variants = traces as unknown as Record<'baseline' | 'cgpa_6_8' | 'draft_to_final' | 'informal_to_official', Variant>

const history: EvalHistoryRow[] = [
  { run_at: '2026-12-14T10:00:00+00:00', cases: 20, decision_acc: 0.7, mean_score: 71.4, local_resolution: 0.55, by_mode: { deterministic: 11, llm_assisted: 7, fallback: 2 } },
  { run_at: '2026-12-15T10:00:00+00:00', cases: 20, decision_acc: 0.8, mean_score: 80.2, local_resolution: 0.65, by_mode: { deterministic: 13, llm_assisted: 6, fallback: 1 } },
  { run_at: '2026-12-17T10:00:00+00:00', cases: 20, decision_acc: 0.85, mean_score: 86.9, local_resolution: 0.7, by_mode: { deterministic: 14, llm_assisted: 6, fallback: 0 } },
  { run_at: '2026-12-18T10:00:00+00:00', cases: 20, decision_acc: 0.9, mean_score: 92.5, local_resolution: 0.8, by_mode: { deterministic: 16, llm_assisted: 4, fallback: 0 } },
  { run_at: '2026-12-19T10:00:00+00:00', cases: 20, decision_acc: 0.95, mean_score: 96.1, local_resolution: 0.82, by_mode: { deterministic: 16, llm_assisted: 4, fallback: 0 } },
]

const distilled: Distilled[] = [
  ['pending', 'result awaited'], ['pending', 'marks not yet uploaded'], ['correction', 're-totalling result'], ['correction', 'revised grade card'],
  ['informal_issuer', 'heard from'], ['informal_issuer', 'screenshot shared'], ['informal_issuer', 'placement group'], ['waiver', 'condonation granted'],
  ['draft', 'subject to approval'], ['draft', 'working copy'], ['archived', 'earlier circular'], ['official_issuer', 'dean academics'],
  ['official_issuer', 'coe office'], ['final', 'approved by the committee'],
].map(([cue_type, phrase], i) => ({ cue_type, phrase, added: `2026-12-${String(14 + Math.floor(i / 3)).padStart(2, '0')}`, from_run: history[Math.min(4, Math.floor(i / 3))].run_at }))

const rules = { ...(rulesJson as unknown as RulesFile), distilled }
const latest = evalLatestJson as unknown as EvalLatest & { run_at?: string }
const evalLatest: EvalLatest = { ...latest, history: [...history, { run_at: latest.run_at ?? '2026-12-20T10:00:00+00:00', ...latest.totals! }] }

export const demoFixture = {
  request: variants.baseline.request,
  trace: variants.baseline.trace,
  variants,
  evalLatest,
  rules,
  stats: { activeRules: 42, distilledRules: distilled.length, handledLocally: 0.82, pendingPhrases: 3 },
}

/** Returns the precomputed trace whose packet matches this request, or null. */
export function demoTraceFor(request: CaseRequest): CaseTrace | null {
  const key = (r: CaseRequest) => r.documents.map((d) => `${d.id}|${d.text.trim()}`).join('\n')
  const wanted = key(request)
  for (const variant of Object.values(variants)) if (key(variant.request) === wanted) return variant.trace
  return null
}
