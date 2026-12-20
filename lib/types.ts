export type Decision = 'eligible' | 'ineligible' | 'insufficient_info'
export type DraftDoc = { id: string; text: string }
export type CaseRequest = { case_id: string; question: string; documents: DraftDoc[] }
export type AuditStatus = 'cited' | 'superseded' | 'unverified' | 'not_needed' | 'other_subject' | 'noise'
export type DocAudit = { id: string; status: AuditStatus; kind: string; rank: number; reason: string; claims: string[] }
export type LlmAttempt = { provider: string; status: string; ms: number }
export type LlmInfo = { provider: string | null; attempts: LlmAttempt[]; tokens: number; triggers: string[] }
export type CaseTrace = {
  case_id: string
  decision: Decision
  evidence: string[]
  mode: 'deterministic' | 'llm_assisted' | 'fallback'
  latency_ms: number
  llm: LlmInfo | null
  steps: string[]
  audit: DocAudit[]
  target: { student?: string | null; drive?: string | null }
}
export type Expected = { decision: Decision; evidence: string[] }
