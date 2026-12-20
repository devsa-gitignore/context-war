import { describe, expect, it } from 'vitest'
import { summarise } from '@/lib/cases-repo'

describe('summarise', () => {
  it('turns a request and trace into a saved-case row', () => {
    const row = summarise(
      { case_id: 'CW-1', question: 'Does Asha qualify?', documents: [{ id: 'D1', text: 'x' }, { id: 'D2', text: 'y' }] },
      { case_id: 'CW-1', decision: 'eligible', evidence: ['D1'], mode: 'deterministic', latency_ms: 5, llm: null, steps: [], audit: [], target: {} },
    )
    expect(row).toEqual({ case_id: 'CW-1', question: 'Does Asha qualify?', documents: [{ id: 'D1', text: 'x' }, { id: 'D2', text: 'y' }], last_trace: expect.objectContaining({ decision: 'eligible' }) })
  })
})
