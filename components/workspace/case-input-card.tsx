'use client'

import { useRef, useState } from 'react'
import { ChevronDown, FileUp, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react'
import { MAX_DOCS, parsePastedText, parseUpload, renumber, validateCase } from '@/lib/case-input'
import { useCase } from '@/lib/case-store'
import { saveCase } from '@/lib/cases-repo'
import type { CaseRequest, Decision, DraftDoc } from '@/lib/types'

const ACCEPT = '.json,.txt,.md,.csv'

export function CaseInputCard() {
  const { request, setRequest, run, status, loadDemo, clear, expected, setExpected, mode, notify, trace } = useCase()
  const [tab, setTab] = useState<'records' | 'paste'>('records')
  const [paste, setPaste] = useState('')
  const [dragging, setDragging] = useState(false)
  const [showExpected, setShowExpected] = useState(Boolean(expected))
  const [problems, setProblems] = useState<string[]>([])
  const fileInput = useRef<HTMLInputElement>(null)
  const count = request.documents.length

  const setDocs = (docs: DraftDoc[]) => setRequest((prev) => ({ ...prev, documents: docs }))
  const appendDocs = (docs: DraftDoc[]) => {
    const merged = renumber([...request.documents, ...docs])
    setDocs(merged)
    if (merged.length > MAX_DOCS) notify(`That makes ${merged.length} records; a case holds at most ${MAX_DOCS}.`)
  }

  async function readFiles(files: FileList | File[]) {
    const list = Array.from(files)
    const loose: DraftDoc[] = []
    for (const file of list) {
      try {
        const content = await file.text()
        const parsed = parseUpload(file.name, content)
        if (!Array.isArray(parsed)) {
          setRequest({ ...parsed, case_id: parsed.case_id || request.case_id, documents: renumber(parsed.documents) })
          notify(`Loaded ${parsed.documents.length} records from ${file.name}.`)
          continue
        }
        const plainText = /\.(txt|md)$/i.test(file.name)
        // several text files dropped together: one record per file
        if (list.length > 1 && plainText) loose.push({ id: '', text: content.trim().replace(/\s+/g, ' ') })
        else loose.push(...parsed)
      } catch (err) {
        notify(err instanceof Error ? err.message : `Could not read ${file.name}.`)
      }
    }
    if (loose.length) {
      appendDocs(loose)
      notify(`Added ${loose.length} record${loose.length === 1 ? '' : 's'}.`)
    }
  }

  function submit() {
    const errors = validateCase(request)
    setProblems(errors)
    if (errors.length === 0) void run()
  }

  const update = (index: number, patch: Partial<DraftDoc>) => setDocs(request.documents.map((d, i) => (i === index ? { ...d, ...patch } : d)))

  return (
    <section className="input-card" aria-label="Case input" onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit() }}>
      <div className="section-heading">
        <div><span className="section-kicker">CASE INPUT</span><h2>Build the packet</h2></div>
        <span className={`count-pill ${count >= MAX_DOCS ? 'count-full' : ''}`}>{count} / {MAX_DOCS}</span>
      </div>

      <div className="input-row">
        <label className="field field-id"><span>Case ID</span><input className="mono" value={request.case_id} onChange={(e) => setRequest((p) => ({ ...p, case_id: e.target.value }))} /></label>
        <label className="field field-grow"><span>Question</span><input placeholder="Does Asha qualify for the Nexa drive?" value={request.question} onChange={(e) => setRequest((p) => ({ ...p, question: e.target.value }))} /></label>
      </div>

      <div
        className={`dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void readFiles(e.dataTransfer.files) }}
        onClick={() => fileInput.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInput.current?.click() }}
      >
        <FileUp size={18} />
        <strong>Drop a case packet or records</strong>
        <span className="mono">.json  .txt  .md  .csv  ·  up to {MAX_DOCS} records</span>
        <input ref={fileInput} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files) void readFiles(e.target.files); e.target.value = '' }} />
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'records'} className={tab === 'records' ? 'selected' : ''} onClick={() => setTab('records')}>Records</button>
        <button role="tab" aria-selected={tab === 'paste'} className={tab === 'paste' ? 'selected' : ''} onClick={() => setTab('paste')}>Paste</button>
      </div>

      {tab === 'paste' ? (
        <div className="paste-panel">
          <textarea rows={8} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'D1: Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.\nD2: Official transcript, Asha: CGPA 7.2.'} />
          <button className="secondary-button" disabled={!paste.trim()} onClick={() => { appendDocs(parsePastedText(paste)); setPaste(''); setTab('records') }}>Split into records</button>
        </div>
      ) : (
        <ol className="record-list">
          {request.documents.map((doc, index) => (
            <li key={index}>
              <input className="record-id mono" aria-label={`ID of record ${index + 1}`} value={doc.id} onChange={(e) => update(index, { id: e.target.value })} />
              <textarea aria-label={`Text of record ${doc.id || index + 1}`} rows={1} value={doc.text} onChange={(e) => update(index, { text: e.target.value })} onInput={(e) => { const t = e.currentTarget; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` }} />
              <button className="row-edit" aria-label={`Remove record ${doc.id}`} onClick={() => setDocs(request.documents.filter((_, i) => i !== index))}><Trash2 size={14} /></button>
            </li>
          ))}
          {count === 0 && <li className="record-empty">No records yet. Drop files above, paste text, or add one by hand.</li>}
          <li className="record-add"><button className="subtle-link" disabled={count >= MAX_DOCS} onClick={() => setDocs(renumber([...request.documents, { id: '', text: '' }]))}><Plus size={14} /> Add record</button></li>
        </ol>
      )}

      <button className="expected-toggle" aria-expanded={showExpected} onClick={() => setShowExpected(!showExpected)}>
        Expected answer (optional) <ChevronDown size={13} className={showExpected ? 'rotate' : ''} />
      </button>
      {showExpected && (
        <div className="input-row">
          <label className="field"><span>Decision</span>
            <select value={expected?.decision ?? ''} onChange={(e) => setExpected(e.target.value ? { decision: e.target.value as Decision, evidence: expected?.evidence ?? [] } : null)}>
              <option value="">Not set</option><option value="eligible">eligible</option><option value="ineligible">ineligible</option><option value="insufficient_info">insufficient_info</option>
            </select>
          </label>
          <label className="field field-grow"><span>Evidence IDs</span>
            <input className="mono" placeholder="D1, D3, D5" value={expected?.evidence.join(', ') ?? ''} onChange={(e) => setExpected({ decision: expected?.decision ?? 'eligible', evidence: e.target.value.split(/[\s,]+/).filter(Boolean) })} />
          </label>
        </div>
      )}

      {problems.length > 0 && <ul className="input-errors" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}

      <div className="input-actions">
        <button className="cancel-button" onClick={() => { clear(); setProblems([]) }}><X size={13} /> Clear</button>
        {mode === 'live' && <button className="cancel-button" onClick={() => { loadDemo(); setProblems([]) }}><RotateCcw size={13} /> Load demo</button>}
        <button className="cancel-button" disabled={count === 0} onClick={async () => {
          if (mode === 'demo') return notify('Demo mode: sign up to save cases.')
          try { await saveCase(request, trace); notify(`Saved ${request.case_id}.`) } catch (e) { notify(e instanceof Error ? e.message : 'Could not save the case.') }
        }}><Save size={13} /> Save case</button>
        <button className="modal-run run-case" disabled={status === 'running' || count > MAX_DOCS} onClick={submit}>
          {status === 'running' ? 'Running…' : 'Run case'} <span className="mono">Ctrl ↵</span>
        </button>
      </div>
    </section>
  )
}

export type { CaseRequest }
