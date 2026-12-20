'use client'

import { useState } from 'react'
import { ArrowRight, RotateCcw, X } from 'lucide-react'
import { useCase } from '@/lib/case-store'

const MUTATIONS: Array<{ label: string; apply: (t: string) => string; applies: (t: string) => boolean }> = [
  { label: 'CGPA 7.2 → 6.8', applies: (t) => t.includes('7.2'), apply: (t) => t.replace('7.2', '6.8') },
  { label: 'Draft → Final', applies: (t) => /draft/i.test(t), apply: (t) => t.replace(/\(draft\)/i, '(final)').replace(/\bdraft\b/i, 'final') },
  { label: 'Informal → Official', applies: (t) => /message from a senior|forwarded|whatsapp/i.test(t), apply: (t) => t.replace(/message from a senior/i, 'Official placement circular').replace(/forwarded message/i, 'Official placement circular') },
  { label: 'Add a backlog', applies: (t) => /no active backlogs/i.test(t), apply: (t) => t.replace(/no active backlogs/i, '1 active backlog') },
]

export function FlipEditor({ docId, onClose, onDone }: { docId: string; onClose: () => void; onDone?: () => void }) {
  const { request, run } = useCase()
  const original = request.documents.find((d) => d.id === docId)?.text ?? ''
  const [text, setText] = useState(original)

  async function rerun() {
    const next = { ...request, documents: request.documents.map((d) => (d.id === docId ? { ...d, text } : d)) }
    onClose()
    await run(next, `${docId} changed`)
    onDone?.()
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <div className="modal-top">
          <div><span className="section-kicker">SINGLE-FACT FLIP</span><h2 id="edit-title">Change <span className="mono">{docId}</span></h2></div>
          <button className="modal-close" aria-label="Close editor" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="modal-description">Change one detail and re-run the case to see how the decision and its proof respond.</p>
        <label className="edit-field-label" htmlFor="record-text">Record text</label>
        <textarea id="record-text" value={text} onChange={(e) => setText(e.target.value)} rows={4} />
        <div className="mutation-label">QUICK CHANGES</div>
        <div className="mutation-chips">
          {MUTATIONS.filter((m) => m.applies(text)).map((m) => (
            <button key={m.label} onClick={() => setText(m.apply(text))}>{m.label} <ArrowRight size={12} /></button>
          ))}
          <button onClick={() => setText(original)}>Reset text</button>
        </div>
        <div className="modal-actions">
          <button className="cancel-button" onClick={onClose}>Cancel</button>
          <button className="modal-run" disabled={text === original} onClick={() => void rerun()}><RotateCcw size={14} /> Re-run and compare</button>
        </div>
      </section>
    </div>
  )
}
