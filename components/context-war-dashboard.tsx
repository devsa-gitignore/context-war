'use client'

import { useMemo, useState } from 'react'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Command, Database, FileSearch, Filter, FlaskConical, GitBranch, History, Layers3, LockKeyhole, MoreHorizontal, RotateCcw, Search, Settings2, ShieldCheck, Sparkles, X } from 'lucide-react'

type Status = 'Cited' | 'Superseded' | 'Pruned' | 'Unverified' | 'Noise'
type RecordItem = { id: string; snippet: string; status: Status; reason: string; impact: string; rank?: string; rule?: string; source?: string; score?: string }

const initialRecords: RecordItem[] = [
  { id: 'D1', snippet: 'Final eligibility circular · minimum CGPA 7.0, no active backlogs.', status: 'Cited', reason: 'Final authority · current', impact: '—', rank: 'Rank 4 · Official', rule: 'R-014 · CGPA threshold', source: 'Distilled Rule', score: '7.2 CGPA' },
  { id: 'D3', snippet: 'Asha meets the minimum CGPA with 7.2 and has no active backlogs.', status: 'Cited', reason: 'Verified student record', impact: '—', rank: 'Rank 3 · Verified', rule: 'Fact record', source: 'Student portal', score: '7.2 CGPA' },
  { id: 'D5', snippet: 'Placement office: 2025 criteria are unchanged; final policy applies.', status: 'Cited', reason: 'Confirms current policy', impact: '—', rank: 'Rank 3 · Final', rule: 'R-021 · Policy date', source: 'Handwritten', score: 'Final' },
  { id: 'D2', snippet: 'Draft note suggests a 7.5 CGPA cutoff for the upcoming drive.', status: 'Superseded', reason: 'Superseded by D1', impact: '+8.6 pts', rank: 'Rank 2 · Draft', rule: 'Authority conflict', source: 'Draft memo' },
  { id: 'D4', snippet: 'Forwarded message says the drive may accept students at 6.5.', status: 'Unverified', reason: 'Unverified Claim', impact: '+6.2 pts', rank: 'Rank 1 · Informal', rule: 'No primary source', source: 'Forwarded email' },
  { id: 'D6', snippet: 'Old campus drive list · eligibility requirements from 2023.', status: 'Pruned', reason: 'Pruned to Protect Score', impact: '+12.0 pts', rank: 'Rank 2 · Archived', rule: 'Historical policy', source: 'Archive' },
  { id: 'D7', snippet: 'Student: Rohan Mehta · Roll 21CS104 · CGPA 8.1.', status: 'Noise', reason: 'Wrong Student', impact: '+4.1 pts', rank: 'Rank 3 · Verified', rule: 'Entity mismatch', source: 'Student portal' },
  { id: 'D8', snippet: 'Nexa engineering drive · registration closes Friday at 5 PM.', status: 'Noise', reason: 'Unrelated Noise', impact: '+2.8 pts', rank: 'Rank 3 · Official', rule: 'Not eligibility evidence', source: 'Drive notice' },
  { id: 'D9', snippet: 'Asha K. · Roll 21CS087 · no active backlogs as of May 12.', status: 'Pruned', reason: 'Pruned to Protect Score', impact: '+3.4 pts', rank: 'Rank 3 · Verified', rule: 'Redundant with D3', source: 'Student portal' },
  { id: 'D10', snippet: 'Nexa recruiter note: all applicants must complete the coding test.', status: 'Noise', reason: 'Wrong Drive', impact: '+1.7 pts', rank: 'Rank 3 · Official', rule: 'Different drive stage', source: 'Recruiter note' },
]

const filters: Array<'All' | Status> = ['All', 'Cited', 'Superseded', 'Pruned', 'Unverified', 'Noise']
const statusClass: Record<Status, string> = { Cited: 'mint', Superseded: 'sun', Pruned: 'lilac', Unverified: 'peach', Noise: 'neutral' }

function Mono({ children, className = '' }: { children: React.ReactNode; className?: string }) { return <span className={`mono ${className}`}>{children}</span> }

export function ContextWarDashboard() {
  const [records, setRecords] = useState(initialRecords)
  const [filter, setFilter] = useState<'All' | Status>('All')
  const [query, setQuery] = useState('')
  const [editedId, setEditedId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [decision, setDecision] = useState<'ELIGIBLE' | 'INELIGIBLE'>('ELIGIBLE')
  const [showDiff, setShowDiff] = useState(false)
  const [showJson, setShowJson] = useState(false)
  const [nav, setNav] = useState('Case Runner')
  const [caseName, setCaseName] = useState('Nexa · Asha K.')
  const [notice, setNotice] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [beforeDecision, setBeforeDecision] = useState<'ELIGIBLE' | 'INELIGIBLE'>('ELIGIBLE')
  const [beforeEvidence, setBeforeEvidence] = useState('D1 · D3 · D5')
  const editedRecord = records.find((record) => record.id === editedId)
  const visibleRecords = useMemo(() => records.filter((record) => (filter === 'All' || record.status === filter) && `${record.id} ${record.snippet} ${record.reason}`.toLowerCase().includes(query.toLowerCase())), [filter, query, records])
  const cited = records.filter((record) => record.status === 'Cited')
  const evidenceIds = cited.slice(0, 5).map((record) => record.id)

  function openEditor(record: RecordItem) { setEditedId(record.id); setEditText(record.snippet) }
  function updateEditedText(next: string) { setEditText(next) }
  function runCompare() {
    if (!editedRecord) return
    setBeforeDecision(decision)
    setBeforeEvidence(cited.slice(0, 5).map((item) => item.id).join(' · ') || 'None')
    const isPolicyRecord = editedRecord.id === 'D1' || editedRecord.id === 'D5'
    const nowIneligible = isPolicyRecord && /7\.5|7\.3|8\.0|no longer|ineligible/i.test(editText)
    const nextDecision = nowIneligible ? 'INELIGIBLE' : 'ELIGIBLE'
    setDecision(nextDecision)
    setRecords((current) => current.map((record) => {
      if (record.id !== editedRecord.id) return record
      const altered: RecordItem = { ...record, snippet: editText }
      if (nowIneligible) {
        altered.status = 'Cited'
        altered.impact = '—'
        altered.score = '7.2 CGPA'
      }
      return altered
    }))
    setShowDiff(true)
    setEditedId(null)
    setNotice('Case re-evaluated · 9ms · deterministic')
    window.setTimeout(() => setNotice(''), 3600)
  }
  function resetCase() { setRecords(initialRecords); setDecision('ELIGIBLE'); setShowDiff(false); setFilter('All'); setQuery(''); setNotice('Baseline restored'); window.setTimeout(() => setNotice(''), 2400) }
  function undoEdit() { setRecords(initialRecords); setDecision('ELIGIBLE'); setShowDiff(false); setNotice('Edit undone'); window.setTimeout(() => setNotice(''), 2400) }

  return (
    <div className="app-shell">
      <aside className="icon-rail" aria-label="Main navigation">
        <div className="rail-brand"><Layers3 size={21} strokeWidth={2.2} /></div>
        <div className="rail-group">
          {[{ name: 'Case Runner', icon: <Activity /> }, { name: '30-Doc Ledger', icon: <Database /> }, { name: 'Distillation Rules', icon: <BookOpen /> }, { name: 'Eval Suite', icon: <FlaskConical /> }].map((item) => <button key={item.name} title={item.name} aria-label={item.name} className={`rail-button ${nav === item.name ? 'active' : ''}`} onClick={() => { setNav(item.name); if (item.name === '30-Doc Ledger') document.getElementById('ledger')?.scrollIntoView({ behavior: 'smooth' }); else if (item.name !== 'Case Runner') setNotice(`${item.name} view selected · preview panel is in demo mode`) }}><span>{item.icon}</span></button>)}
        </div>
        <div className="rail-bottom"><button title="Settings" aria-label="Settings" className="rail-button" onClick={() => setNotice('Settings are managed per workspace')}><Settings2 /></button><div className="avatar">AK</div></div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="heading-block"><div className="eyebrow"><span className="live-dot" /> PLACEMENT ELIGIBILITY ENGINE <span className="eyebrow-sep">/</span> CASE RUNNER</div><h1>Context War<span className="title-period">.</span></h1><p>Case: <strong>{caseName}</strong><span className="topbar-divider">·</span>30 records loaded<span className="topbar-divider">·</span><span className="case-status"><span className="tiny-dot" /> Baseline</span></p></div>
          <div className="top-actions"><label className="search-box"><Search size={17} /><input aria-label="Search records" placeholder="Search D1–D30 or keywords…" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>⌘ K</kbd></label><label className="case-select"><span className="case-avatar">N</span><select aria-label="Select case" value={caseName} onChange={(event) => setCaseName(event.target.value)}><option>Nexa · Asha K.</option><option>Orion · Dev S.</option><option>Acme · Mira P.</option></select><ChevronDown size={14} /></label><button className="reset-button" onClick={resetCase}><RotateCcw size={14} /> Reset baseline</button></div>
        </header>

        <section className="overview-grid" aria-label="Case overview">
          <article className="overview-card compression-card">
            <div className="card-head"><div><span className="section-kicker">THE COMPRESSION</span><h2>Less noise.<br />Clearer proof.</h2></div><button className="icon-quiet" aria-label="About compression" title="Deterministic filtering reduces the evidence set before evaluation"><CircleHelp size={17} /></button></div>
            <div className="compression-visual" aria-label="30 total documents reduced to 8 candidates and 3 cited proof records"><div className="bubble bubble-total"><span>30</span><small>total docs</small></div><div className="bubble bubble-candidates"><span>08</span><small>candidates</small></div><div className="bubble bubble-proof"><span>03</span><small>proof</small></div><ArrowRight className="bubble-arrow arrow-one" size={18} /><ArrowRight className="bubble-arrow arrow-two" size={18} /></div>
            <div className="compression-footer"><div className="mini-legend"><span><i className="legend-dot dot-yellow" /> Total</span><span><i className="legend-dot dot-charcoal" /> Candidates</span><span><i className="legend-dot dot-coral" /> Proof</span></div><div className="saved-note"><strong>73%</strong> tokens saved <span>·</span><Mono>9ms</Mono></div></div>
          </article>

          <article className="verdict-card">
            <div className="verdict-top"><span className="mode-pill"><span className="mode-dot" /> Deterministic</span><span className="run-time"><Clock3 size={13} /> <Mono>9ms</Mono></span><button className="verdict-more" aria-label="More case options" onClick={() => setNotice('No additional case actions') }><MoreHorizontal size={19} /></button></div>
            <div className="verdict-content"><div className="verdict-caption"><ShieldCheck size={15} /> PLACEMENT DECISION</div><h2 className={decision === 'ELIGIBLE' ? '' : 'decision-no'}>{decision === 'ELIGIBLE' ? 'Eligible' : 'Ineligible'}<span className="title-period">.</span></h2><p>{decision === 'ELIGIBLE' ? 'Meets Nexa’s current placement criteria.' : 'Does not meet the current placement criteria.'}</p></div>
            <div className="json-preview"><div className="json-meta"><span>MINIMAL PROOF</span><span className="json-valid"><Check size={12} /> VALID · {evidenceIds.length}/5</span></div><code>[{evidenceIds.map((id) => `"${id}"`).join(', ')}]</code></div>
            <button className="rerun-button" onClick={() => { setNotice('Case re-evaluated · 9ms · deterministic'); window.setTimeout(() => setNotice(''), 3000) }}><RotateCcw size={15} /> Re-run case <span>⌘ ↵</span></button>
          </article>

          <article className="overview-card score-card">
            <div className="score-heading"><div><span className="section-kicker">EVIDENCE SCORE</span><h2>Proof coverage</h2></div><button className="icon-quiet" aria-label="Score information" title="Score estimate based on cited evidence and current eval case"><CircleHelp size={17} /></button></div>
            <div className="score-main"><div className="score-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle className="ring-track" cx="50" cy="50" r="43" /><circle className="ring-value" cx="50" cy="50" r="43" /></svg><div className="ring-label"><strong>60</strong><span>/ 60</span></div></div><div className="score-copy"><strong>Full score</strong><span>Estimated F1 contribution</span><div className="score-delta"><ArrowUpRight size={14} /> +8.6 pts protected</div></div></div>
            <div className="slot-label"><span>CITATION SLOTS</span><Mono>{evidenceIds.length} / 5</Mono></div><div className="slot-meter" aria-label={`${evidenceIds.length} of 5 citation slots used`}>{Array.from({ length: 5 }).map((_, index) => <i key={index} className={index < evidenceIds.length ? 'slot-filled' : ''} />)}</div><div className="slot-foot"><span>Strict grader cap</span><Mono>1 ≤ n ≤ 5</Mono></div>
          </article>
        </section>

        {showDiff && <section className="diff-strip" aria-live="polite"><div className="diff-icon"><GitBranch size={17} /></div><div className="diff-main"><span className="section-kicker">SINGLE-FACT FLIP · COMPARE</span><div className="diff-decision"><span>{beforeDecision}</span><ArrowRight size={14} /><strong className={decision === 'INELIGIBLE' ? 'diff-negative' : ''}>{decision}</strong><span className="diff-separator">·</span><small>{beforeEvidence} <ArrowRight size={13} /> {evidenceIds.join(' · ') || 'None'}</small></div></div><span className="delta-pill"><ArrowDownRight size={14} /> D3 · {decision === 'INELIGIBLE' ? '12.0' : '8.6'} pts protected</span><button className="undo-button" onClick={undoEdit}>Undo edit</button><button className="close-diff" aria-label="Dismiss comparison" onClick={() => setShowDiff(false)}><X size={15} /></button></section>}

        <div className="content-grid">
          <div className="main-column">
            <section className="proof-section"><div className="section-heading"><div><span className="section-kicker">THE ANSWER, WITH RECEIPTS</span><h2>Minimal proof <span className="count-pill">{evidenceIds.length}</span></h2></div><button className="subtle-link" onClick={() => { setFilter('Cited'); document.getElementById('ledger')?.scrollIntoView({ behavior: 'smooth' }) }}>View all cited <ChevronRight size={15} /></button></div>
              <div className="proof-grid">{cited.slice(0, 5).map((record, index) => <article key={record.id} className={`proof-card proof-${index}`}><div className="proof-card-top"><span className="doc-id">{record.id}</span><span className="rank-label">{record.rank}</span><button className="edit-icon" aria-label={`Edit ${record.id}`} onClick={() => openEditor(record)}><MoreHorizontal size={19} /></button></div><p className="proof-excerpt">“{record.snippet}”</p><div className="proof-meta"><span className={`origin-chip ${record.source === 'Distilled Rule' ? 'origin-distilled' : ''}`}>{record.source === 'Distilled Rule' && <Sparkles size={11} />}{record.rule}</span><button className="edit-link" onClick={() => openEditor(record)}>Edit <span>↗</span></button></div></article>)}</div>
            </section>

            <section className="ledger-section" id="ledger"><div className="section-heading ledger-heading"><div><span className="section-kicker">AUDIT TRAIL · L1 → L4</span><h2>30-doc ledger <span className="count-pill">{visibleRecords.length} shown</span></h2></div><button className="ledger-options" aria-label="Filter options"><Filter size={15} /><span>Filter</span></button></div>
              <div className="filter-row" role="group" aria-label="Filter records by audit status">{filters.map((item) => <button key={item} className={`filter-pill ${filter === item ? 'selected' : ''}`} onClick={() => setFilter(item)}>{item === 'All' ? 'All records' : item}<span>{item === 'All' ? records.length : records.filter((record) => record.status === item).length}</span></button>)}</div>
              <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>RECORD</th><th>AUDIT TAG <span className="th-help" title="Why a record was included or excluded">ⓘ</span></th><th>F1 SAVED</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{visibleRecords.map((record) => <tr key={record.id} className={record.status === 'Cited' ? 'row-cited' : ''}><td><div className="record-cell"><span className={`table-doc ${record.status === 'Cited' ? 'table-doc-cited' : ''}`}>{record.id}</span><span className="record-snippet">{record.snippet}</span></div></td><td><button className={`audit-tag ${statusClass[record.status]}`} onClick={() => setExpanded(expanded === record.id ? null : record.id)} aria-expanded={expanded === record.id}>{record.reason}<ChevronDown size={12} /></button>{expanded === record.id && <div className="audit-explanation"><strong>{record.reason}</strong><span>{record.status === 'Cited' ? 'Kept as the smallest valid proof for this decision.' : `Excluded by the ${record.status === 'Noise' ? 'L1 entity and relevance filter' : record.status === 'Superseded' ? 'L2 authority ranking' : record.status === 'Pruned' ? 'L4 proof minimizer' : 'L2 provenance check'}.`}</span>{record.status !== 'Cited' && <code>120 × k / (2k + 1) = {record.impact}</code>}</div>}</td><td><span className={`impact ${record.status !== 'Cited' ? 'impact-saved' : ''}`}>{record.impact}</span></td><td><button className="row-edit" aria-label={`Edit ${record.id}`} onClick={() => openEditor(record)}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table>{visibleRecords.length === 0 && <div className="empty-state"><FileSearch size={21} /><strong>No matching records</strong><span>Try a different search or status filter.</span></div>}</div>
              <div className="ledger-foot"><span><span className="tiny-dot" /> Showing {visibleRecords.length} of 30 records</span><button onClick={() => setNotice('Full ledger includes 30 records · sample fixture shows 10')}>Open full ledger <ArrowRight size={13} /></button></div>
            </section>
          </div>

          <aside className="right-column" aria-label="Context health and rule status">
            <section className="side-card health-card"><div className="side-card-head"><div><span className="section-kicker">CONTEXT HEALTH</span><h3>Signal breakdown</h3></div><button className="icon-quiet" aria-label="Signal breakdown info" title="Audit status totals for loaded records"><MoreHorizontal size={18} /></button></div><div className="health-total"><strong>30</strong><span>records scanned</span><span className="health-trend"><ArrowDownRight size={13} /> −73% noise</span></div><div className="stacked-bar" aria-label="3 cited, 6 superseded, 4 pruned, 5 unverified, 12 noise"><i className="bar-cited"/><i className="bar-superseded"/><i className="bar-pruned"/><i className="bar-unverified"/><i className="bar-noise"/></div><div className="health-legend">{[{ name: 'Cited proof', count: '3', color: 'legend-mint' }, { name: 'Superseded', count: '6', color: 'legend-yellow' }, { name: 'Pruned', count: '4', color: 'legend-lilac' }, { name: 'Unverified', count: '5', color: 'legend-peach' }, { name: 'Noise', count: '12', color: 'legend-neutral' }].map((item) => <div key={item.name}><span><i className={item.color} />{item.name}</span><Mono>{item.count}</Mono></div>)}</div></section>

            <section className="side-card distill-card"><div className="distill-accent"/><div className="side-card-head"><div><span className="section-kicker">OFFLINE DISTILLER</span><h3>Rules that stick.</h3></div><span className="distill-icon"><Sparkles size={15}/></span></div><div className="rules-count"><strong>42</strong><span>active rules</span><span className="distilled-count"><Sparkles size={12}/>14 distilled</span></div><div className="coverage-label"><span>Handled locally</span><strong>82%</strong></div><div className="coverage-track"><i /></div><div className="coverage-foot"><span><LockKeyhole size={12}/> Zero tokens</span><Mono>L2 rules</Mono></div><div className="fallback-note"><span className="fallback-indicator"/>3 new phrases logged for distillation</div><button className="view-rules" onClick={() => { setNav('Distillation Rules'); setNotice('Rule library preview · 42 active patterns') }}>View rule library <ArrowRight size={13}/></button></section>

            <section className="pipeline-card"><div className="pipeline-top"><span className="section-kicker">PIPELINE STATUS</span><span className="pipeline-live"><i/> ALL SYSTEMS GO</span></div><div className="pipeline-flow"><div><i className="pipeline-node node-active"/><span>L1 Filter</span><Mono>0 tokens</Mono></div><div><i className="pipeline-node node-active"/><span>L2 Rules</span><Mono>0 tokens</Mono></div><div><i className="pipeline-node node-idle"/><span>L3 LLM</span><Mono>gated off</Mono></div><div><i className="pipeline-node node-active"/><span>L4 Pruner</span><Mono>≤5 IDs</Mono></div></div><button className="pipeline-link" onClick={() => setShowJson(!showJson)}>{showJson ? 'Hide' : 'Inspect'} strict API response <ChevronDown size={13} className={showJson ? 'rotate' : ''}/></button>{showJson && <div className="api-json"><span>POST /api/context-war</span><code>{`{\n  "decision": "${decision.toLowerCase()}",\n  "evidence": [${evidenceIds.map((id) => `"${id}"`).join(', ')}]\n}`}</code><button onClick={() => { navigator.clipboard?.writeText(JSON.stringify({ decision: decision.toLowerCase(), evidence: evidenceIds }, null, 2)); setNotice('API response copied') }}>Copy JSON</button></div>}</section>
          </aside>
        </div>
        <footer className="page-footer"><span><Command size={13}/> CONTEXT WAR <span className="footer-dot">·</span> EVIDENCE, NOT VIBES</span><span>Contest scoring model <Mono>40 + 60 × F1</Mono></span></footer>
      </main>

      {editedRecord && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditedId(null) }}><section className="edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title"><div className="modal-top"><div><span className="section-kicker">SINGLE-FACT FLIP</span><h2 id="edit-title">Edit <Mono>{editedRecord.id}</Mono></h2></div><button className="modal-close" aria-label="Close editor" onClick={() => setEditedId(null)}><X size={18}/></button></div><p className="modal-description">Change one detail to see how the evidence and decision respond.</p><label className="edit-field-label" htmlFor="record-text">Record text <span>Changes are local to this demo</span></label><textarea id="record-text" value={editText} onChange={(event) => updateEditedText(event.target.value)} rows={4}/><div className="mutation-label">QUICK MUTATIONS</div><div className="mutation-chips"><button onClick={() => updateEditedText(`${editText} [DISABLED]`)}>Disable <X size={12}/></button><button onClick={() => updateEditedText(editText.replace('Draft', 'Final').replace('draft', 'final'))}>Draft → Final <ArrowRight size={12}/></button><button onClick={() => updateEditedText(editText.replace('Forwarded message', 'Official placement circular').replace('Informal', 'Official'))}>Informal → Official <ArrowRight size={12}/></button><button onClick={() => updateEditedText(editText.includes('7.2') ? editText.replace('7.2', '6.8') : `${editText} CGPA 6.8`)}>7.2 → 6.8 <ArrowRight size={12}/></button></div><div className="modal-preview"><span>PREVIEW · DECISION GATE</span><p>{/7\.5|7\.3|8\.0|no longer|ineligible/i.test(editText) ? <><strong className="preview-ineligible">INELIGIBLE</strong> · threshold is not met</> : <><strong>ELIGIBLE</strong> · current cited facts support the case</>}</p></div><div className="modal-actions"><button className="cancel-button" onClick={() => setEditedId(null)}>Cancel</button><button className="modal-run" onClick={runCompare}><RotateCcw size={14}/> Re-run & compare</button></div></section></div>}
      {notice && <div className="toast-note" role="status"><Check size={15}/>{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={13}/></button></div>}
    </div>
  )
}
