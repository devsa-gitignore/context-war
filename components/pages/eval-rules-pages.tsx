'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { FlaskConical } from 'lucide-react'
import { Topbar } from '@/components/workspace/shell'
import { getJson } from '@/lib/api'
import { useCase } from '@/lib/case-store'
import { demoFixture, type EvalLatest, type RulesFile } from '@/lib/demo-fixture'

const ModeBar = dynamic(() => import('@/components/charts/eval-charts').then((m) => m.ModeBar), { ssr: false })
const MetricLine = dynamic(() => import('@/components/charts/eval-charts').then((m) => m.MetricLine), { ssr: false })

const MODE_KEYS = [
  { key: 'deterministic', label: 'Rules only', color: '#1a8a5f' },
  { key: 'llm_assisted', label: 'Rules + LLM', color: '#7b6ad6' },
  { key: 'fallback', label: 'Safe fallback', color: '#d06a2c' },
] as const

function useSource<T>(path: string, demo: T): { data: T | null; error: string | null } {
  const { mode } = useCase()
  const [data, setData] = useState<T | null>(mode === 'demo' ? demo : null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (mode === 'demo') return
    getJson<T>(path).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load.'))
  }, [mode, path])
  return { data, error }
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="stat-tile"><span className="section-kicker">{label}</span><strong className="mono">{value}</strong>{note && <small>{note}</small>}</div>
}

export function EvalPage() {
  const { data, error } = useSource<EvalLatest>('/api/eval', demoFixture.evalLatest)
  const [table, setTable] = useState(false)
  const totals = data?.totals
  const history = data?.history ?? []
  return (
    <>
      <Topbar page="Eval" title="Eval suite" context={totals ? <>{totals.cases} cases<span className="topbar-divider">·</span>packets of 30 records<span className="topbar-divider">·</span>scored with the problem statement's formula</> : 'Adversarial cases scored with the problem statement formula'} />
      {error && <p className="input-errors">{error}</p>}
      {!totals && !error && <div className="empty-run page-empty"><FlaskConical size={22} /><strong>No eval run yet</strong><span>Run <span className="mono">python -m eval.run_eval</span> in the backend to record one.</span></div>}
      {totals && (
        <>
          <div className="tile-row">
            <Tile label="DECISION ACCURACY" value={`${Math.round(totals.decision_acc * 100)}%`} note={`${Math.round(totals.decision_acc * totals.cases)} of ${totals.cases} correct`} />
            <Tile label="MEAN SCORE" value={totals.mean_score.toFixed(1)} note="out of 100 per case" />
            <Tile label="SOLVED WITHOUT THE LLM" value={`${Math.round(totals.local_resolution * 100)}%`} note="zero tokens spent" />
            <Tile label="CASES" value={String(totals.cases)} note="each a 30-record packet" />
          </div>
          <div className="chart-grid">
            <section className="side-card chart-card">
              <div className="side-card-head"><div><span className="section-kicker">RESOLUTION MODE</span><h3>How each run was answered</h3></div></div>
              <div className="chart-legend">{MODE_KEYS.map((m) => <span key={m.key}><i style={{ background: m.color }} />{m.label}</span>)}</div>
              {history.length ? <ModeBar history={history} /> : <p className="score-hint">History appears after more than one run.</p>}
            </section>
            <section className="side-card chart-card">
              <div className="side-card-head"><div><span className="section-kicker">MEAN SCORE PER RUN</span><h3>Score over runs</h3></div></div>
              {history.length ? <MetricLine history={history} metric="mean_score" color="#d06a2c" target={95} /> : null}
            </section>
            <section className="side-card chart-card">
              <div className="side-card-head"><div><span className="section-kicker">SELF-IMPROVEMENT</span><h3>Solved without the LLM</h3></div></div>
              {history.length ? <MetricLine history={history} metric="local_resolution" color="#1a8a5f" percent /> : null}
              <p className="score-hint">Rises as reviewed phrases from LLM fallbacks are promoted into the rules.</p>
            </section>
          </div>
          <section className="ledger-section">
            <div className="section-heading ledger-heading">
              <div><span className="section-kicker">PER CASE</span><h2>Cases <span className="count-pill">{data!.cases.length}</span></h2></div>
              <button className="filter-pill" onClick={() => setTable(!table)}>{table ? 'Hide' : 'Show'} run history table</button>
            </div>
            {table && (
              <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>RUN</th><th>MEAN SCORE</th><th>ACCURACY</th><th>RULES ONLY</th><th>RULES + LLM</th><th>FALLBACK</th></tr></thead>
                <tbody>{history.map((h, i) => <tr key={i}><td className="mono">Run {i + 1}</td><td className="mono">{h.mean_score}</td><td className="mono">{Math.round((h.decision_acc ?? 0) * 100)}%</td><td className="mono">{h.by_mode?.deterministic}</td><td className="mono">{h.by_mode?.llm_assisted}</td><td className="mono">{h.by_mode?.fallback}</td></tr>)}</tbody></table></div>
            )}
            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead><tr><th>CASE</th><th>TAGS</th><th>DECISION</th><th>EVIDENCE</th><th>SCORE</th><th>MODE</th><th>LATENCY</th></tr></thead>
                <tbody>
                  {data!.cases.map((c) => (
                    <tr key={c.name}>
                      <td className="mono">{c.name}</td>
                      <td><span className="tag-list">{c.tags.join(', ')}</span></td>
                      <td><span className={`audit-tag ${c.decision === c.expected ? 'mint' : 'peach'}`}>{c.decision.replace('_', ' ')}{c.decision !== c.expected ? ` (expected ${c.expected.replace('_', ' ')})` : ''}</span></td>
                      <td className="mono">{c.evidence.join(' ')}</td>
                      <td className="mono">{c.score}</td>
                      <td>{MODE_KEYS.find((m) => m.key === c.mode)?.label ?? c.mode}</td>
                      <td className="mono">{c.latency_ms} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}

export function RulesPage() {
  const { data, error } = useSource<RulesFile>('/api/rules', demoFixture.rules)
  const { mode } = useCase()
  const cueCount = data ? Object.values(data.cues).reduce((n, list) => n + list.length, 0) : 0
  return (
    <>
      <Topbar page="Rules" title="Rule library" context={data ? <>{Object.keys(data.fields).length} fields<span className="topbar-divider">·</span>{cueCount} authority cues<span className="topbar-divider">·</span>{data.distilled.length} distilled phrases</> : undefined} />
      {error && <p className="input-errors">{error}</p>}
      {data && (
        <>
          <div className="tile-row">
            <Tile label="ACTIVE RULES" value={String(mode === 'demo' ? demoFixture.stats.activeRules : cueCount)} note="authority and status cues" />
            <Tile label="DISTILLED" value={String(data.distilled.length)} note="promoted from LLM fallbacks" />
            {mode === 'demo' && <Tile label="HANDLED LOCALLY" value={`${Math.round(demoFixture.stats.handledLocally * 100)}%`} note="cases with no LLM call" />}
          </div>
          <section className="side-card rules-explainer">
            <span className="section-kicker">HOW PHRASES GRADUATE</span>
            <p>When the rules cannot read a record, the LLM re-reads it and the phrase is logged. A person reviews each proposed phrase, and it joins the rules only if the full eval suite still passes, so the next packet with that wording is answered locally with no tokens spent.</p>
          </section>
          <section className="ledger-section">
            <div className="section-heading ledger-heading"><div><span className="section-kicker">FIELD VOCABULARY</span><h2>What a requirement can be about</h2></div></div>
            <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>FIELD</th><th>WORDINGS</th><th>KIND</th><th>DEFAULT TEST</th></tr></thead>
              <tbody>{Object.entries(data.fields).map(([name, spec]) => <tr key={name}><td className="mono">{name}</td><td className="record-snippet">{spec.aliases.map((a) => a.replace(/\\[a-z]|\(\?:|\)|\?/g, '')).join(', ')}</td><td>{spec.kind}</td><td className="mono">{spec.default_op}{spec.range ? ` (${spec.range[0]} to ${spec.range[1]})` : ''}</td></tr>)}</tbody></table></div>
          </section>
          <section className="ledger-section">
            <div className="section-heading ledger-heading"><div><span className="section-kicker">AUTHORITY CUES</span><h2>How a record's weight is read</h2></div></div>
            <div className="cue-grid">{Object.entries(data.cues).map(([name, list]) => <div key={name} className="cue-card"><strong>{name.replace('_', ' ')}</strong><span className="count-pill">{list.length}</span><p className="mono">{list.slice(0, 6).map((p) => p.replace(/\\b|\\s|\\\(|\\\)|\(\?:|\)|\?/g, '')).join(' · ')}</p></div>)}</div>
          </section>
          <section className="ledger-section">
            <div className="section-heading ledger-heading"><div><span className="section-kicker">DISTILLED PHRASES</span><h2>Promoted after review <span className="count-pill">{data.distilled.length}</span></h2></div></div>
            {data.distilled.length === 0 ? <p className="score-hint">No phrases promoted yet.</p> : (
              <div className="ledger-table-wrap"><table className="ledger-table"><thead><tr><th>PHRASE</th><th>CUE</th><th>ADDED</th></tr></thead>
                <tbody>{data.distilled.map((d) => <tr key={d.phrase}><td className="mono">{d.phrase}</td><td>{d.cue_type.replace('_', ' ')}</td><td className="mono">{d.added}</td></tr>)}</tbody></table></div>
            )}
          </section>
        </>
      )}
    </>
  )
}
