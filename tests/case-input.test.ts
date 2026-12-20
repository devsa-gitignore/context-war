import { describe, expect, it } from 'vitest'
import { parsePastedText, parseUpload, renumber, validateCase } from '@/lib/case-input'

const spec = JSON.stringify({
  case_id: 'CW-001',
  question: 'Does Asha qualify for the Nexa drive?',
  documents: [1, 2, 3, 4, 5].map((i) => ({ id: `D${i}`, text: `Record ${i}` })),
})

describe('parseUpload', () => {
  it('reads a spec JSON request', () => {
    const result = parseUpload('case.json', spec)
    expect(Array.isArray(result)).toBe(false)
    if (!Array.isArray(result)) {
      expect(result.case_id).toBe('CW-001')
      expect(result.documents).toHaveLength(5)
    }
  })

  it('reads a bare JSON array of records', () => {
    const docs = parseUpload('docs.json', JSON.stringify([1, 2, 3, 4, 5].map((i) => ({ id: `D${i}`, text: `R${i}` }))))
    expect(Array.isArray(docs) && docs.length).toBe(5)
  })

  it('reads a CSV with a quoted comma', () => {
    const docs = parseUpload('docs.csv', 'id,text\nD1,"Policy: CGPA 7.0, no backlogs"\nD2,Transcript')
    expect(docs).toEqual([{ id: 'D1', text: 'Policy: CGPA 7.0, no backlogs' }, { id: 'D2', text: 'Transcript' }])
  })

  it('reads a text file line by line', () => {
    expect(parseUpload('notes.txt', 'D1: Policy\nD2: Draft')).toEqual([{ id: 'D1', text: 'Policy' }, { id: 'D2', text: 'Draft' }])
  })

  it('rejects invalid JSON with a clear message', () => {
    expect(() => parseUpload('bad.json', '{oops')).toThrow('bad.json is not valid JSON.')
  })
})

describe('parsePastedText', () => {
  it('splits prefixed lines and strips the prefix', () => {
    expect(parsePastedText('D1: Policy...\nD2: Draft...')).toEqual([{ id: 'D1', text: 'Policy...' }, { id: 'D2', text: 'Draft...' }])
  })

  it('splits blocks separated by blank lines', () => {
    const docs = parsePastedText('First record\nstill first\n\nSecond\n\n\nThird')
    expect(docs.map((d) => d.text)).toEqual(['First record still first', 'Second', 'Third'])
    expect(docs.every((d) => d.id === '')).toBe(true)
  })
})

describe('renumber', () => {
  it('fills only empty IDs and skips taken ones', () => {
    expect(renumber([{ id: '', text: 'a' }, { id: 'D1', text: 'b' }, { id: '', text: 'c' }]).map((d) => d.id)).toEqual(['D2', 'D1', 'D3'])
  })
})

describe('validateCase', () => {
  const doc = (id: string) => ({ id, text: 'x' })
  it('accepts a good case', () => {
    expect(validateCase({ case_id: 'a', question: 'q?', documents: [doc('D1')] })).toEqual([])
  })
  it('reports every problem', () => {
    const docs = Array.from({ length: 31 }, (_, i) => doc(`D${i + 1}`))
    expect(validateCase({ case_id: 'a', question: 'q', documents: docs })).toContain('A case can hold at most 30 documents (31 given).')
    expect(validateCase({ case_id: 'a', question: 'q', documents: [doc('D2'), doc('D2')] })).toContain('Duplicate document ID: D2.')
    expect(validateCase({ case_id: 'a', question: '', documents: [doc('D1')] })).toContain('Add the question.')
    expect(validateCase({ case_id: 'a', question: 'q', documents: [] })).toContain('Add at least one record.')
    expect(validateCase({ case_id: 'a', question: 'q', documents: [{ id: 'D1', text: ' ' }] })).toContain('Record D1 is empty.')
  })
})
