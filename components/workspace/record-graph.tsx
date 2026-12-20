'use client'

import { useEffect, useMemo, useState } from 'react'
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, useEdgesState, useNodesState, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { buildGraph, type LaneNodeData, type RecordNodeData, type VerdictNodeData } from '@/lib/graph-layout'
import type { CaseRequest, CaseTrace } from '@/lib/types'

const EDGE_STYLE: Record<string, { stroke: string; dash?: string; label: string }> = {
  supersedes: { stroke: '#1f2024', label: 'supersedes' },
  corrects: { stroke: '#f46036', label: 'corrects' },
  cites: { stroke: '#5dbb88', dash: '5 4', label: '' },
  conflicts: { stroke: '#d98b4b', dash: '2 3', label: 'conflicts' },
}

function RecordNode({ data }: NodeProps<Node<RecordNodeData>>) {
  return (
    <div className={`graph-node status-${data.status}`} title={data.reason}>
      <Handle type="target" position={Position.Left} />
      <div className="graph-node-top"><span className="doc-id">{data.id}</span><span className="graph-status">{data.status.replace('_', ' ')}</span></div>
      <p>{data.text.length > 60 ? `${data.text.slice(0, 60)}…` : data.text}</p>
      <Handle type="source" position={Position.Right} />
    </div>
  )
}

function VerdictNode({ data }: NodeProps<Node<VerdictNodeData>>) {
  return (
    <div className="graph-verdict">
      <Handle type="target" position={Position.Left} />
      <span className="section-kicker">VERDICT</span>
      <strong>{data.decision.replace('_', ' ').toUpperCase()}<span className="title-period">.</span></strong>
      <code>{data.evidence.join(' · ')}</code>
    </div>
  )
}

function LaneNode({ data }: NodeProps<Node<LaneNodeData>>) {
  return <div className="graph-lane"><span>{data.label}</span></div>
}

const nodeTypes = { record: RecordNode, verdict: VerdictNode, lane: LaneNode }

function styled(edges: Edge[]): Edge[] {
  return edges.map((e) => {
    const s = EDGE_STYLE[String(e.data?.kind)] ?? EDGE_STYLE.supersedes
    return {
      ...e,
      label: s.label || undefined,
      labelStyle: { fontSize: 9, fontWeight: 700, fill: '#5d5b56' },
      labelBgStyle: { fill: '#f7f4f0' },
      style: { stroke: s.stroke, strokeWidth: 1.5, strokeDasharray: s.dash },
      markerEnd: e.data?.kind === 'conflicts' ? undefined : { type: MarkerType.ArrowClosed, color: s.stroke, width: 14, height: 14 },
    }
  })
}

export function RecordGraph({ trace, request, onSelect }: { trace: CaseTrace; request: CaseRequest; onSelect: (id: string) => void }) {
  const [showAll, setShowAll] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const graph = useMemo(() => buildGraph(trace, request, { showAll }), [trace, request, showAll])
  const [nodes, setNodes, onNodesChange] = useNodesState(graph.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(styled(graph.edges))
  const hidden = trace.audit.filter((a) => a.status === 'other_subject' || a.status === 'noise').length

  useEffect(() => {
    setNodes(graph.nodes)
    setEdges(styled(graph.edges))
  }, [graph, setNodes, setEdges])

  const shownEdges = useMemo(() => edges.map((e) => ({ ...e, style: { ...e.style, opacity: hovered && e.source !== hovered && e.target !== hovered ? 0.15 : 1 } })), [edges, hovered])
  const shownNodes = useMemo(() => nodes.map((n) => (n.type === 'record' ? { ...n, className: hovered && n.id !== hovered && !edges.some((e) => (e.source === hovered && e.target === n.id) || (e.target === hovered && e.source === n.id)) ? 'dimmed' : '' } : n)), [nodes, edges, hovered])

  return (
    <section className="graph-card" aria-label="Record graph">
      <div className="section-heading">
        <div><span className="section-kicker">AUTHORITY LADDER</span><h2>How the records relate</h2></div>
        <div className="graph-actions">
          <button className="filter-pill" onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide' : 'Show'} other students and noise <span>{hidden}</span></button>
          <button className="filter-pill" onClick={() => { setNodes(graph.nodes) }}>Re-layout</button>
        </div>
      </div>
      <div className="graph-canvas">
        <ReactFlow
          nodes={shownNodes}
          edges={shownEdges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={(_, node) => { if (node.type === 'record') onSelect(node.id) }}
          onNodeMouseEnter={(_, node) => setHovered(node.type === 'record' ? node.id : null)}
          onNodeMouseLeave={() => setHovered(null)}
          fitView
          fitViewOptions={{ padding: 0.12 }}
          minZoom={0.3}
          maxZoom={1.6}
          proOptions={{ hideAttribution: false }}
        >
          <Background color="#e3ded6" gap={22} size={1} />
          <Controls position="bottom-left" showInteractive={false} />
        </ReactFlow>
      </div>
      <ul className="sr-only">
        {graph.nodes.filter((n) => n.type === 'record').map((n) => <li key={n.id}>{n.id}: {(n.data as RecordNodeData).status}, {(n.data as RecordNodeData).reason}</li>)}
        {graph.edges.map((e) => <li key={e.id}>{e.source} {String(e.data?.kind)} {e.target}</li>)}
      </ul>
      <div className="graph-legend">
        <span><i className="lg-solid" /> supersedes</span><span><i className="lg-coral" /> corrects</span><span><i className="lg-dash" /> cited in the verdict</span><span><i className="lg-dot" /> conflicts</span>
      </div>
    </section>
  )
}
