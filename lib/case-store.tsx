'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { runTrace } from './api'
import { demoFixture, demoTraceFor } from './demo-fixture'
import type { CaseRequest, CaseTrace, Expected } from './types'

export type Mode = 'live' | 'demo'
export type RunStatus = 'idle' | 'running' | 'done' | 'error'
export type Previous = { decision: CaseTrace['decision']; evidence: string[]; changed?: string }

type CaseState = {
  mode: Mode
  base: string
  request: CaseRequest
  setRequest: (next: CaseRequest | ((prev: CaseRequest) => CaseRequest)) => void
  trace: CaseTrace | null
  previous: Previous | null
  clearPrevious: () => void
  status: RunStatus
  error: string | null
  startedAt: number | null
  expected: Expected | null
  setExpected: (value: Expected | null) => void
  run: (override?: CaseRequest, changed?: string) => Promise<CaseTrace | null>
  loadDemo: () => void
  clear: () => void
  notice: string
  notify: (message: string) => void
}

const STORAGE_KEY = 'cw.current.v1'
const Ctx = createContext<CaseState | null>(null)

export function newCaseId() {
  return `CW-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

const empty = (caseId = ''): CaseRequest => ({ case_id: caseId, question: '', documents: [] })

export function CaseProvider({ mode, base, children }: { mode: Mode; base: string; children: React.ReactNode }) {
  const [request, setRequest] = useState<CaseRequest>(() => (mode === 'demo' ? demoFixture.request : empty()))
  const [trace, setTrace] = useState<CaseTrace | null>(() => (mode === 'demo' ? demoFixture.trace : null))
  const [previous, setPrevious] = useState<Previous | null>(null)
  const [status, setStatus] = useState<RunStatus>(mode === 'demo' ? 'done' : 'idle')
  const [error, setError] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [expected, setExpected] = useState<Expected | null>(null)
  const [notice, setNotice] = useState('')
  const [loaded, setLoaded] = useState(mode === 'demo')

  useEffect(() => {
    if (mode !== 'live') return
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
      if (saved?.request) {
        setRequest(saved.request)
        setTrace(saved.trace ?? null)
        setExpected(saved.expected ?? null)
        setStatus(saved.trace ? 'done' : 'idle')
      } else {
        setRequest(empty(newCaseId()))
      }
    } catch {
      /* ignore a corrupt saved case */
    }
    setLoaded(true)
  }, [mode])

  useEffect(() => {
    if (mode !== 'live' || !loaded) return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ request, trace, expected }))
  }, [mode, loaded, request, trace, expected])

  const notify = useCallback((message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice((current) => (current === message ? '' : current)), 3600)
  }, [])

  const run = useCallback(
    async (override?: CaseRequest, changed?: string) => {
      const req = override ?? request
      if (override) setRequest(override)
      if (trace) setPrevious(changed ? { decision: trace.decision, evidence: trace.evidence, changed } : null)
      setStatus('running')
      setError(null)
      setStartedAt(Date.now())
      try {
        let result: CaseTrace | null
        if (mode === 'demo') {
          await new Promise((resolve) => window.setTimeout(resolve, 600))
          result = demoTraceFor(req)
          if (!result) {
            setStatus('done')
            notify('Demo mode replays precomputed cases. Sign up to run your own packet.')
            return null
          }
        } else {
          result = await runTrace(req)
        }
        setTrace(result)
        setStatus('done')
        return result
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The case could not be run.')
        setStatus('error')
        return null
      }
    },
    [mode, request, trace, notify],
  )

  const loadDemo = useCallback(() => {
    setRequest(demoFixture.request)
    setTrace(null)
    setPrevious(null)
    setExpected({ decision: 'eligible', evidence: ['D1', 'D3', 'D5'] })
    setStatus('idle')
    notify('Demo case loaded. Run it to see the answer.')
  }, [notify])

  const clear = useCallback(() => {
    setRequest(empty(newCaseId()))
    setTrace(null)
    setPrevious(null)
    setExpected(null)
    setStatus('idle')
    setError(null)
  }, [])

  const value = useMemo<CaseState>(
    () => ({
      mode, base, request, setRequest, trace, previous, clearPrevious: () => setPrevious(null), status, error, startedAt,
      expected, setExpected, run, loadDemo, clear, notice, notify,
    }),
    [mode, base, request, trace, previous, status, error, startedAt, expected, run, loadDemo, clear, notice, notify],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCase(): CaseState {
  const value = useContext(Ctx)
  if (!value) throw new Error('useCase must be used inside CaseProvider')
  return value
}
