'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown, Clock3, GitBranch, MoreHorizontal, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { useCase } from '@/lib/case-store'
import { caseScore } from '@/lib/score'
import type { CaseTrace, Decision } from '@/lib/types'

const DECISION_LABEL: Record<Decision, string> = { eligible: 'Eligible', ineligible: 'Ineligible', insufficient_info: 'Insufficient info' }
const MODE_LABEL: Record<CaseTrace['mode'], string> = { deterministic: 'Rules only', llm_assisted: 'Rules + LLM re-read', fallback: 'Safe fallback' }

export function Mono({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={`mono ${className}`}>{children}</span>
}

function Stopwatch({ since }: { since: number | null }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [])
  return <Mono>{since ? ((now - since) / 1000).toFixed(1) : '0.0'}s</Mono>
}

export function RunningLattice({ since }: { since: number | null }) {
  return (
    <div className="lattice" role="status" aria-label="Reading the packet">
      <div className="lattice-cells" aria-hidden="true">{Array.from({ length: 15 }).map((_, i) => <i key={i} style={{ animationDelay: `${(i % 5) * 90 + Math.floor(i / 5) * 60}ms` }} />)}</div>
      <div><strong>Reading the packet</strong><span>Ranking authority and checking each requirement</span></div>
      <Stopwatch since={since} />
    </div>
  )
}

export function VerdictCard() {
  const { trace, status, startedAt, run, error } = useCase()
  const decision = trace?.decision
  return (
    <article className="verdict-card">
      <div className="verdict-top">
        <span className="mode-pill"><span className="mode-dot" /> {trace ? MODE_LABEL[trace.mode] : 'Waiting'}</span>
        <span className="run-time"><Clock3 size={13} /> <Mono>{trace ? `${trace.latency_ms}ms` : '—'}</Mono></span>
      </div>
      {status === 'running' ? (
        <div className="verdict-content"><RunningLattice since={startedAt} /></div>
      ) : (
        <div className="verdict-content">
          <div className="verdict-caption"><ShieldCheck size={15} /> PLACEMENT DECISION</div>
          <h2 className={decision && decision !== 'eligible' ? 'decision-no' : ''}>{decision ? DECISION_LABEL[decision] : 'No answer yet'}<span className="title-period">.</span></h2>
          <p>
            {error ? error
              : !trace ? 'Add records and run the case.'
              : decision === 'eligible' ? 'Every requirement of the current policy is proven met.'
              : decision === 'ineligible' ? 'One proven disqualifier rules the student out.'
              : 'The records do not settle the decision.'}
          </p>
        </div>
      )}
      <div className="json-preview">
        <div className="json-meta"><span>MINIMAL PROOF</span>{trace && <span className="json-valid"><Check size={12} /> VALID · {trace.evidence.length}/5</span>}</div>
        <code>{trace ? `[${trace.evidence.map((id) => `"${id}"`).join(', ')}]` : '[ ]'}</code>
      </div>
      <button className="rerun-button" disabled={status === 'running'} onClick={() => void run()}><RotateCcw size={15} /> {trace ? 'Re-run case' : 'Run case'}</button>
    </article>
  )
}

export function FunnelCard() {
  const { trace, request } = useCase()
  const total = request.documents.length
  const considered = trace ? trace.audit.filter((a) => a.status !== 'noise' && a.status !== 'other_subject').length : 0
  const proof = trace?.evidence.length ?? 0
  return (
    <article className="overview-card compression-card">
      <div className="card-head"><div><span className="section-kicker">THE COMPRESSION</span><h2>Less noise.<br />Clearer proof.</h2></div></div>
      <div className="compression-visual" aria-label={`${total} records, ${considered} about this student and drive, ${proof} cited`}>
        <div className="bubble bubble-total"><span>{total}</span><small>records</small></div>
        <div className="bubble bubble-candidates"><span>{String(considered).padStart(2, '0')}</span><small>relevant</small></div>
        <div className="bubble bubble-proof"><span>{String(proof).padStart(2, '0')}</span><small>proof</small></div>
        <ArrowRight className="bubble-arrow arrow-one" size={18} /><ArrowRight className="bubble-arrow arrow-two" size={18} />
      </div>
      <div className="compression-footer">
        <div className="mini-legend"><span><i className="legend-dot dot-yellow" /> Packet</span><span><i className="legend-dot dot-charcoal" /> Relevant</span><span><i className="legend-dot dot-coral" /> Cited</span></div>
        <div className="saved-note">{trace ? <><strong>{total - considered}</strong> set aside</> : 'Not run yet'}</div>
      </div>
    </article>
  )
}

export function ScoreCard() {
  const { trace, expected, request } = useCase()
  const used = trace?.evidence.length ?? 0
  const score = trace && expected && expected.evidence.length ? caseScore(trace, expected, request.documents.map((d) => d.id)) : null
  const circumference = 2 * Math.PI * 43
  return (
    <article className="overview-card score-card">
      <div className="score-heading"><div><span className="section-kicker">EVIDENCE SCORE</span><h2>{score === null ? 'Citation budget' : 'Case score'}</h2></div></div>
      {score !== null ? (
        <div className="score-main">
          <div className="score-ring">
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="ring-track" cx="50" cy="50" r="43" /><circle className="ring-value" cx="50" cy="50" r="43" style={{ strokeDasharray: circumference, strokeDashoffset: circumference * (1 - score / 100) }} /></svg>
            <div className="ring-label"><strong>{Math.round(score)}</strong><span>/ 100</span></div>
          </div>
          <div className="score-copy"><strong>{score === 100 ? 'Full score' : 'Against your expected answer'}</strong><span>40 decision + 60 evidence</span></div>
        </div>
      ) : (
        <p className="score-hint">Add an expected answer in the case input to see the score this answer would earn.</p>
      )}
      <div className="slot-label"><span>CITATION SLOTS</span><Mono>{used} / 5</Mono></div>
      <div className="slot-meter" aria-label={`${used} of 5 citation slots used`}>{Array.from({ length: 5 }).map((_, i) => <i key={i} className={i < used ? 'slot-filled' : ''} />)}</div>
      <div className="slot-foot"><span>Grader cap</span><Mono>1 ≤ n ≤ 5</Mono></div>
    </article>
  )
}

export function ProofGrid({ onEdit }: { onEdit: (id: string) => void }) {
  const { trace, request, base } = useCase()
  if (!trace) return null
  const texts = new Map(request.documents.map((d) => [d.id, d.text]))
  const audit = new Map(trace.audit.map((a) => [a.id, a]))
  return (
    <section className="proof-section">
      <div className="section-heading">
        <div><span className="section-kicker">THE ANSWER, WITH RECEIPTS</span><h2>Minimal proof <span className="count-pill">{trace.evidence.length}</span></h2></div>
        <Link className="subtle-link" href={`${base}/ledger`}>Open the ledger <ArrowRight size={15} /></Link>
      </div>
      <div className="proof-grid">
        {trace.evidence.map((id, index) => (
          <article key={id} className={`proof-card proof-${index % 3}`}>
            <div className="proof-card-top"><span className="doc-id">{id}</span><span className="rank-label">{audit.get(id)?.kind.replace('_', ' ')}</span>
              <button className="edit-icon" aria-label={`Change ${id}`} onClick={() => onEdit(id)}><MoreHorizontal size={19} /></button></div>
            <p className="proof-excerpt">“{texts.get(id)}”</p>
            <div className="proof-meta"><span className="origin-chip">{audit.get(id)?.reason}</span><button className="edit-link" onClick={() => onEdit(id)}>Change one fact</button></div>
          </article>
        ))}
      </div>
    </section>
  )
}

export function ReasoningTrace() {
  const { trace } = useCase()
  const [open, setOpen] = useState(false)
  if (!trace) return null
  const attempts = trace.llm?.attempts ?? []
  return (
    <section className="side-card trace-card">
      <div className="side-card-head"><div><span className="section-kicker">HOW IT DECIDED</span><h3>Reasoning trace</h3></div></div>
      <button className="thought-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Resolved in {trace.steps.length} steps · {trace.latency_ms} ms</span><ChevronDown size={13} className={open ? 'rotate' : ''} />
      </button>
      {open && <ol className="trace-steps">{trace.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
      {attempts.length > 0 && (
        <div className="call-chips" aria-label="LLM provider attempts">
          {attempts.map((a, i) => <span key={i} className={`call-chip ${a.status === 'ok' ? 'chip-ok' : a.status === 'cancelled' ? 'chip-idle' : 'chip-fail'}`}><b>{a.provider}</b><Mono>{a.status} · {a.ms}ms</Mono></span>)}
        </div>
      )}
      {trace.mode === 'deterministic' && <p className="trace-note">Settled by the rules alone, no LLM call.</p>}
    </section>
  )
}

export function DiffStrip() {
  const { previous, trace, clearPrevious } = useCase()
  if (!previous || !trace) return null
  return (
    <section className="diff-strip" aria-live="polite">
      <div className="diff-icon"><GitBranch size={17} /></div>
      <div className="diff-main">
        <span className="section-kicker">SINGLE-FACT FLIP · {previous.changed?.toUpperCase()}</span>
        <div className="diff-decision">
          <span>{DECISION_LABEL[previous.decision].toUpperCase()}</span><ArrowRight size={14} />
          <strong className={trace.decision !== 'eligible' ? 'diff-negative' : ''}>{DECISION_LABEL[trace.decision].toUpperCase()}</strong>
          <span className="diff-separator">·</span>
          <small>{previous.evidence.join(' · ')} <ArrowRight size={13} /> {trace.evidence.join(' · ')}</small>
        </div>
      </div>
      <button className="close-diff" aria-label="Dismiss comparison" onClick={clearPrevious}><X size={15} /></button>
    </section>
  )
}
