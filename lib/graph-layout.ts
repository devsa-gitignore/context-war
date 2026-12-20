import type { Edge, Node } from '@xyflow/react'
import type { AuditStatus, CaseRequest, CaseTrace } from './types'

export type RecordNodeData = {
  id: string
  text: string
  kind: string
  rank: number
  status: AuditStatus
  reason: string
  lane: 0 | 1 | 2 | 3 | 4
  column: 'policy' | 'facts'
}
export type VerdictNodeData = { decision: CaseTrace['decision']; evidence: string[] }
export type LaneNodeData = { label: string; lane: number }
export type EdgeKind = 'supersedes' | 'corrects' | 'cites' | 'conflicts'

export const LANES = ['Informal', 'Draft or archived', 'Official', 'Correction or revision', 'Other students, drives and noise']
export const NODE_W = 180
export const NODE_H = 74
const LANE_H = 108
const COL_X = { policy: 150, facts: 560 }
const GAP_X = 196

const POLICY_KINDS = new Set(['policy'])

function laneOf(rank: number, status: AuditStatus): RecordNodeData['lane'] {
  if (status === 'other_subject' || status === 'noise') return 4
  if (rank >= 4) return 3
  if (rank === 3) return 2
  if (rank === 2) return 1
  return 0
}

export function buildGraph(trace: CaseTrace, request: CaseRequest, options: { showAll?: boolean } = {}) {
  const texts = new Map(request.documents.map((d) => [d.id, d.text]))
  const visible = trace.audit.filter((a) => options.showAll || (a.status !== 'other_subject' && a.status !== 'noise'))
  const laneCount = options.showAll ? 5 : 4
  const yOf = (lane: number) => (laneCount - 1 - lane) * LANE_H + 18
  const slots = new Map<string, number>()
  const nodes: Node[] = []

  for (let lane = 0; lane < laneCount; lane++) {
    nodes.push({
      id: `lane-${lane}`, type: 'lane', position: { x: 0, y: yOf(lane) - 14 }, selectable: false, draggable: false,
      data: { label: LANES[lane], lane } satisfies LaneNodeData, style: { width: 1120, height: LANE_H - 8 }, zIndex: -1,
    })
  }
  for (const a of visible) {
    const lane = laneOf(a.rank, a.status)
    const column: RecordNodeData['column'] = POLICY_KINDS.has(a.kind) ? 'policy' : 'facts'
    const key = `${lane}-${column}`
    const slot = slots.get(key) ?? 0
    slots.set(key, slot + 1)
    nodes.push({
      id: a.id, type: 'record', position: { x: COL_X[column] + slot * GAP_X * (column === 'policy' ? 1 : 1), y: yOf(lane) },
      data: { id: a.id, text: texts.get(a.id) ?? '', kind: a.kind, rank: a.rank, status: a.status, reason: a.reason, lane, column } satisfies RecordNodeData,
    })
  }
  nodes.push({
    id: 'verdict', type: 'verdict', position: { x: 980, y: yOf(laneCount - 1) }, draggable: true,
    data: { decision: trace.decision, evidence: trace.evidence } satisfies VerdictNodeData,
  })

  const shown = new Set(visible.map((a) => a.id))
  const edges: Edge[] = []
  const add = (source: string, target: string, kind: EdgeKind) => {
    if (!shown.has(source) || (!shown.has(target) && target !== 'verdict') || source === target) return
    edges.push({ id: `${kind}-${source}-${target}`, source, target, data: { kind }, type: 'smoothstep' })
  }
  for (const a of visible) {
    const by = a.reason.match(/(?:superseded|replaced) by ([\w-]+)/i)
    const currentPolicy = visible.find((p) => p.kind === 'policy' && p.status === 'cited')
    if (a.status === 'superseded' && by) add(a.id, by[1], 'supersedes')
    else if (a.status === 'superseded' && a.kind === 'policy' && currentPolicy) add(a.id, currentPolicy.id, 'supersedes')
    for (const claim of a.claims) {
      const pointer = claim.match(/^supersedes ([\w-]+)$/)
      if (pointer) add(a.id, pointer[1], a.kind === 'correction' ? 'corrects' : 'supersedes')
    }
  }
  const conflicted = visible.filter((a) => a.status === 'cited' && /disagree/i.test(a.reason)).map((a) => a.id)
  for (let i = 0; i + 1 < conflicted.length; i += 2) add(conflicted[i], conflicted[i + 1], 'conflicts')
  for (const id of trace.evidence) add(id, 'verdict', 'cites')
  return { nodes, edges }
}
