'use client'

/** Colours validated with the dataviz palette check (light surface #ffffff): all checks pass. */
export const MODE_COLORS = { deterministic: '#1a8a5f', llm_assisted: '#7b6ad6', fallback: '#d06a2c' } as const
export const MODE_NAMES = { deterministic: 'Rules only', llm_assisted: 'Rules + LLM', fallback: 'Safe fallback' } as const
export const SCORE_COLOR = '#d06a2c'
export const GRID = '#ece8e2'
export const TICK = { fontFamily: 'var(--font-jetbrains), monospace', fontSize: 9, fill: '#66645e' }

export function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string; format?: (v: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((p) => (
        <div key={p.name}><i style={{ background: p.color }} />{p.name}<span className="mono">{format ? format(p.value) : p.value}</span></div>
      ))}
    </div>
  )
}

export function useReducedMotion() {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
