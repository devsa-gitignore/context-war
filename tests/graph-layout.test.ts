import { describe, expect, it } from 'vitest'
import { buildGraph } from '@/lib/graph-layout'
import demo from './fixtures/demo-trace.json'
import type { CaseRequest, CaseTrace } from '@/lib/types'

const trace = demo.trace as CaseTrace
const request = demo.request as CaseRequest

describe('buildGraph', () => {
  const { nodes, edges } = buildGraph(trace, request)
  const node = (id: string) => nodes.find((n) => n.id === id)!

  it('has one node per relevant record plus the verdict', () => {
    expect(nodes.filter((n) => n.type === 'record')).toHaveLength(5)
    expect(nodes.filter((n) => n.type === 'verdict')).toHaveLength(1)
  })

  it('places records in authority lanes and columns', () => {
    expect(node('D1').data.lane).toBe(2)
    expect(node('D1').data.column).toBe('policy')
    expect(node('D2').data.lane).toBe(1)
    expect(node('D4').data.lane).toBe(0)
    expect(node('D3').data.column).toBe('facts')
  })

  it('draws supersedes and cites edges', () => {
    expect(edges.some((e) => e.data?.kind === 'supersedes' && e.source === 'D2' && e.target === 'D1')).toBe(true)
    expect(edges.filter((e) => e.data?.kind === 'cites').map((e) => e.source).sort()).toEqual(['D1', 'D3', 'D5'])
  })

  it('hides other-subject and noise records unless asked', () => {
    const extra: CaseTrace = { ...trace, audit: [...trace.audit, { id: 'D6', status: 'other_subject', kind: 'student_record', rank: 3, reason: 'about Rohan', claims: [] }] }
    const req: CaseRequest = { ...request, documents: [...request.documents, { id: 'D6', text: 'Official transcript, Rohan: CGPA 9.' }] }
    expect(buildGraph(extra, req).nodes.some((n) => n.id === 'D6')).toBe(false)
    expect(buildGraph(extra, req, { showAll: true }).nodes.some((n) => n.id === 'D6')).toBe(true)
  })
})
