export type SpecDocument = { id: string | number; text?: string | null }
export type SpecRequest = { case_id?: string | number | null; question?: string; documents?: SpecDocument[]; docs?: SpecDocument[] }
export type SpecResponse = { case_id: string; decision: 'eligible' | 'ineligible' | 'insufficient_info'; evidence: string[] }

/** A contract-valid answer built without the backend: insufficient_info citing the likely policy record. */
export function safeAnswer(body: SpecRequest): SpecResponse | null {
  const docs = body.documents ?? body.docs ?? []
  if (!Array.isArray(docs) || docs.length === 0) return null
  const policy = docs.find((d) => /\b(policy|criteria|eligibility|circular)\b/i.test(String(d.text ?? '')))
  return { case_id: String(body.case_id ?? ''), decision: 'insufficient_info', evidence: [String((policy ?? docs[0]).id)] }
}

export function isValidAnswer(value: unknown, body: SpecRequest): value is SpecResponse {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<SpecResponse>
  const ids = new Set((body.documents ?? body.docs ?? []).map((d) => String(d.id)))
  return (
    ['eligible', 'ineligible', 'insufficient_info'].includes(String(v.decision)) &&
    Array.isArray(v.evidence) && v.evidence.length >= 1 && v.evidence.length <= 5 &&
    new Set(v.evidence).size === v.evidence.length && v.evidence.every((id) => ids.has(String(id)))
  )
}
