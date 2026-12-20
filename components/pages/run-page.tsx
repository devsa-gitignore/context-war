'use client'

import { useState } from 'react'
import { CaseInputCard } from '@/components/workspace/case-input-card'
import { DiffStrip, FunnelCard, ProofGrid, ReasoningTrace, ScoreCard, VerdictCard } from '@/components/workspace/run-cards'
import { FlipEditor } from '@/components/workspace/flip-editor'
import { Topbar } from '@/components/workspace/shell'
import { useCase } from '@/lib/case-store'

export function RunPage() {
  const { request, trace, loadDemo, mode } = useCase()
  const [editing, setEditing] = useState<string | null>(null)
  const context = trace?.target?.student
    ? <>Case <strong>{request.case_id}</strong><span className="topbar-divider">·</span>{trace.target.student} for {trace.target.drive ?? 'an unnamed drive'}<span className="topbar-divider">·</span>{request.documents.length} records</>
    : <>Case <strong>{request.case_id}</strong><span className="topbar-divider">·</span>{request.documents.length} records</>
  return (
    <>
      <Topbar page="Run" title="Case runner" context={context} />
      <div className="run-grid">
        <CaseInputCard />
        <div className="run-results">
          <VerdictCard />
          {trace ? (
            <>
              <DiffStrip />
              <div className="run-pair"><FunnelCard /><ScoreCard /></div>
              <ProofGrid onEdit={setEditing} />
              <ReasoningTrace />
            </>
          ) : (
            <div className="empty-run">
              <strong>No answer yet</strong>
              <span>The engine reads every record, sets aside drafts, rumours and other students, and answers with the smallest set of records that proves the decision.</span>
              {mode === 'live' && <button className="secondary-button" onClick={loadDemo}>Load the demo case</button>}
            </div>
          )}
        </div>
      </div>
      {editing && <FlipEditor docId={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
