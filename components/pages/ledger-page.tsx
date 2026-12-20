'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowRight, ChevronDown, FileSearch, Search, X } from 'lucide-react'
import { FlipEditor } from '@/components/workspace/flip-editor'
import { Topbar } from '@/components/workspace/shell'
import { useCase } from '@/lib/case-store'
import type { AuditStatus } from '@/lib/types'

const RecordGraph = dynamic(() => import('@/components/workspace/record-graph').then((m) => m.RecordGraph), { ssr: false, loading: () => <div className="graph-card graph-loading">Drawing the graph…</div> })

const FILTERS: Array<'all' | AuditStatus> = ['all', 'cited', 'superseded', 'unverified', 'not_needed', 'other_subject', 'noise']
const LABEL: Record<AuditStatus, string> = { cited: 'Cited', superseded: 'Superseded', unverified: 'Unverified', not_needed: 'Not needed', other_subject: 'Other student or drive', noise: 'Noise' }
const TAG: Record<AuditStatus, string> = { cited: 'mint', superseded: 'sun', unverified: 'peach', not_needed: 'lilac', other_subject: 'neutral', noise: 'neutral' }
const RANK = ['Noise', 'Informal', 'Draft or archived', 'Official', 'Correction or revision']

export function LedgerPage() {
  const { trace, request, base } = useCase()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const texts = useMemo(() => new Map(request.documents.map((d) => [d.id, d.text])), [request])
  const rows = useMemo(
    () => (trace?.audit ?? []).filter((a) => (filter === 'all' || a.status === filter) && `${a.id} ${texts.get(a.id)} ${a.reason}`.toLowerCase().includes(query.toLowerCase())),
    [trace, filter, query, texts],
  )
  const current = trace?.audit.find((a) => a.id === selected)

  if (!trace) {
    return (
      <>
        <Topbar page="Ledger" title="Record ledger" />
        <div className="empty-run page-empty"><FileSearch size={22} /><strong>Run a case to see its ledger</strong><span>Every record gets a status and a reason once the case has run.</span><Link className="secondary-button" href={`${base}/run`}>Go to the case runner <ArrowRight size={13} /></Link></div>
      </>
    )
  }

  return (
    <>
      <Topbar
        page="Ledger"
        title="Record ledger"
        context={<>Case <strong>{request.case_id}</strong><span className="topbar-divider">·</span>{trace.audit.length} records<span className="topbar-divider">·</span>{trace.evidence.length} cited</>}
        actions={<label className="search-box"><Search size={17} /><input aria-label="Search records" placeholder="Search IDs, text or reasons" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      />
      <RecordGraph trace={trace} request={request} onSelect={setSelected} />
      <section className="ledger-section">
        <div className="section-heading ledger-heading"><div><span className="section-kicker">AUDIT TRAIL</span><h2>Every record <span className="count-pill">{rows.length} shown</span></h2></div></div>
        <div className="filter-row" role="group" aria-label="Filter records by status">
          {FILTERS.map((f) => (
            <button key={f} className={`filter-pill ${filter === f ? 'selected' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All records' : LABEL[f]}<span>{f === 'all' ? trace.audit.length : trace.audit.filter((a) => a.status === f).length}</span>
            </button>
          ))}
        </div>
        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead><tr><th>RECORD</th><th>STATUS</th><th>AUTHORITY</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className={a.status === 'cited' ? 'row-cited' : ''} onClick={() => setSelected(a.id)}>
                  <td><div className="record-cell"><span className={`table-doc ${a.status === 'cited' ? 'table-doc-cited' : ''}`}>{a.id}</span><span className="record-snippet">{texts.get(a.id)}</span></div></td>
                  <td><span className={`audit-tag ${TAG[a.status]}`}>{LABEL[a.status]}</span></td>
                  <td><span className="impact">{RANK[a.rank] ?? '—'}</span></td>
                  <td><button className="row-edit" aria-label={`Open ${a.id}`}><ChevronDown size={15} style={{ transform: 'rotate(-90deg)' }} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <div className="empty-state"><FileSearch size={21} /><strong>No matching records</strong><span>Try a different search or status filter.</span></div>}
        </div>
      </section>

      {current && (
        <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null) }}>
          <aside className="ledger-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
            <div className="modal-top">
              <div><span className="section-kicker">{current.kind.replace('_', ' ').toUpperCase()}</span><h2 id="drawer-title">Record <span className="mono">{current.id}</span></h2></div>
              <button className="modal-close" aria-label="Close" onClick={() => setSelected(null)}><X size={18} /></button>
            </div>
            <p className="drawer-text">{texts.get(current.id)}</p>
            <dl className="drawer-facts">
              <div><dt>Status</dt><dd><span className={`audit-tag ${TAG[current.status]}`}>{LABEL[current.status]}</span></dd></div>
              <div><dt>Why</dt><dd>{current.reason}</dd></div>
              <div><dt>Authority</dt><dd>{RANK[current.rank] ?? '—'}</dd></div>
              <div><dt>What the engine read</dt><dd>{current.claims.length ? <ul className="claim-list">{current.claims.map((c) => <li key={c} className="mono">{c}</li>)}</ul> : 'Nothing it could use.'}</dd></div>
            </dl>
            <button className="modal-run" onClick={() => { setEditing(current.id); setSelected(null) }}>Change one fact in {current.id}</button>
          </aside>
        </div>
      )}
      {editing && <FlipEditor docId={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
