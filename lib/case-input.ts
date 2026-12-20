import type { CaseRequest, DraftDoc } from './types'

export const MAX_DOCS = 30
export const MAX_TEXT = 4000
const PREFIX = /^\s*([A-Za-z]{0,4}\d{1,3})\s*[:.)\-–]\s+(.*)$/

function fromJson(name: string, content: string): DraftDoc[] | CaseRequest {
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch {
    throw new Error(`${name} is not valid JSON.`)
  }
  const asDocs = (list: unknown[]): DraftDoc[] =>
    list.map((item, i) => {
      if (typeof item === 'string') return { id: '', text: item }
      const record = item as { id?: unknown; text?: unknown }
      return { id: record.id == null ? '' : String(record.id), text: record.text == null ? '' : String(record.text) }
    }).filter((d, i) => d.text.trim() !== '' || i < 0)
  if (Array.isArray(data)) return asDocs(data)
  if (data && typeof data === 'object') {
    const obj = data as { case_id?: unknown; question?: unknown; documents?: unknown; docs?: unknown }
    const list = obj.documents ?? obj.docs
    if (Array.isArray(list)) {
      return { case_id: obj.case_id == null ? '' : String(obj.case_id), question: obj.question == null ? '' : String(obj.question), documents: asDocs(list) }
    }
  }
  throw new Error(`${name} has no documents list.`)
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { out.push(cell); cell = '' }
    else cell += ch
  }
  out.push(cell)
  return out
}

function fromCsv(content: string): DraftDoc[] {
  const lines = content.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length === 0) return []
  const header = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase())
  const hasHeader = header.includes('text')
  const idCol = hasHeader ? header.indexOf('id') : 0
  const textCol = hasHeader ? header.indexOf('text') : 1
  return lines.slice(hasHeader ? 1 : 0).map((line) => {
    const cells = splitCsvLine(line)
    const text = (textCol >= 0 ? cells[textCol] : cells.slice(1).join(',')) ?? ''
    return { id: idCol >= 0 ? (cells[idCol] ?? '').trim() : '', text: text.trim() }
  }).filter((d) => d.text !== '')
}

export function parsePastedText(text: string): DraftDoc[] {
  const lines = text.split(/\r?\n/)
  const prefixed = lines.filter((l) => l.trim() !== '').every((l) => PREFIX.test(l))
  if (prefixed) {
    return lines.filter((l) => l.trim() !== '').map((l) => {
      const m = l.match(PREFIX)!
      return { id: m[1], text: m[2].trim() }
    })
  }
  const blocks = text.split(/\r?\n\s*\r?\n/).map((b) => b.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' ')).filter(Boolean)
  if (blocks.length > 1) return blocks.map((b) => ({ id: '', text: b }))
  return lines.map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(PREFIX)
    return m ? { id: m[1], text: m[2].trim() } : { id: '', text: l }
  })
}

export function parseUpload(name: string, content: string): DraftDoc[] | CaseRequest {
  const lower = name.toLowerCase()
  if (lower.endsWith('.json')) return fromJson(name, content)
  if (lower.endsWith('.csv')) return fromCsv(content)
  return parsePastedText(content)
}

export function renumber(docs: DraftDoc[]): DraftDoc[] {
  const taken = new Set(docs.map((d) => d.id).filter(Boolean))
  let n = 1
  return docs.map((d) => {
    if (d.id) return d
    while (taken.has(`D${n}`)) n++
    taken.add(`D${n}`)
    return { ...d, id: `D${n}` }
  })
}

export function validateCase(req: CaseRequest): string[] {
  const errors: string[] = []
  if (!req.question.trim()) errors.push('Add the question.')
  if (req.documents.length === 0) errors.push('Add at least one record.')
  if (req.documents.length > MAX_DOCS) errors.push(`A case can hold at most ${MAX_DOCS} documents (${req.documents.length} given).`)
  const seen = new Set<string>()
  for (const doc of req.documents) {
    if (!doc.id.trim()) errors.push('Every record needs an ID.')
    else if (seen.has(doc.id)) errors.push(`Duplicate document ID: ${doc.id}.`)
    seen.add(doc.id)
    if (!doc.text.trim()) errors.push(`Record ${doc.id || '(no ID)'} is empty.`)
    if (doc.text.length > MAX_TEXT) errors.push(`Record ${doc.id} is longer than ${MAX_TEXT} characters.`)
  }
  return Array.from(new Set(errors))
}
