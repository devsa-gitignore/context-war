'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Trash2 } from 'lucide-react'
import { CaseFolder } from '@/components/landing/folder'
import { Topbar } from '@/components/workspace/shell'
import { deleteCase, listCases, type SavedCase } from '@/lib/cases-repo'
import { useCase } from '@/lib/case-store'
import { demoFixture } from '@/lib/demo-fixture'

const DECISION: Record<string, string> = { eligible: 'mint', ineligible: 'peach', insufficient_info: 'sun' }

function demoRows(): SavedCase[] {
  return Object.entries(demoFixture.variants).map(([key, v], i) => ({
    id: key, case_id: `${v.request.case_id}-${i + 1}`, question: v.request.question, documents: v.request.documents,
    last_trace: v.trace, created_at: new Date(Date.UTC(2026, 11, 19 - i, 10)).toISOString(),
  }))
}

export function CasesPage() {
  const { mode, base, setRequest, notify, run } = useCase()
  const router = useRouter()
  const [rows, setRows] = useState<SavedCase[] | null>(mode === 'demo' ? demoRows() : null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (mode === 'demo') return
    listCases().then(setRows).catch((e) => setError(e instanceof Error ? e.message : 'Could not load saved cases.'))
  }, [mode])
  useEffect(load, [load])

  async function open(row: SavedCase) {
    setRequest({ case_id: row.case_id, question: row.question, documents: row.documents })
    router.push(`${base}/run`)
    await run({ case_id: row.case_id, question: row.question, documents: row.documents })
  }

  async function remove(row: SavedCase) {
    if (mode === 'demo') return notify('Demo mode: sign up to save and delete cases.')
    try {
      await deleteCase(row.id)
      setRows((r) => r?.filter((x) => x.id !== row.id) ?? null)
      notify(`Deleted ${row.case_id}.`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not delete the case.')
    }
  }

  return (
    <>
      <Topbar page="Cases" title="Saved cases" context={rows ? `${rows.length} saved` : undefined} />
      {error && <p className="input-errors">{error}</p>}
      {rows && rows.length === 0 && (
        <div className="empty-run page-empty cases-empty">
          <div className="folder-slot"><CaseFolder label="Empty" items={['Policy', 'Transcript', 'Exam cell']} size={0.8} /></div>
          <strong>No saved cases yet</strong>
          <span>Run a packet, then choose Save case to keep it here.</span>
        </div>
      )}
      {rows && rows.length > 0 && (
        <section className="ledger-section">
          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead><tr><th>CASE</th><th>QUESTION</th><th>DECISION</th><th>RECORDS</th><th>SAVED</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} onClick={() => void open(row)}>
                    <td className="mono">{row.case_id}</td>
                    <td className="record-snippet">{row.question}</td>
                    <td>{row.last_trace ? <span className={`audit-tag ${DECISION[row.last_trace.decision]}`}>{row.last_trace.decision.replace('_', ' ')}</span> : '—'}</td>
                    <td className="mono">{row.documents.length}</td>
                    <td className="mono">{new Date(row.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                    <td className="row-actions">
                      <button className="row-edit" aria-label={`Open ${row.case_id}`} onClick={(e) => { e.stopPropagation(); void open(row) }}><ArrowRight size={15} /></button>
                      <button className="row-edit" aria-label={`Delete ${row.case_id}`} onClick={(e) => { e.stopPropagation(); void remove(row) }}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  )
}
