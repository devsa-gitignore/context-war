'use client'

import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, GRID, MODE_COLORS, MODE_NAMES, SCORE_COLOR, TICK, useReducedMotion } from './chart-theme'
import type { EvalHistoryRow } from '@/lib/demo-fixture'

const runLabel = (r: EvalHistoryRow, i: number) => `Run ${i + 1}`

export function ModeBar({ history }: { history: EvalHistoryRow[] }) {
  const still = useReducedMotion()
  const data = history.map((r, i) => ({ run: runLabel(r, i), ...Object.fromEntries((['deterministic', 'llm_assisted', 'fallback'] as const).map((m) => [MODE_NAMES[m], r.by_mode?.[m] ?? 0])) }))
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 8 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="run" tick={TICK} axisLine={false} tickLine={false} width={44} />
        <Tooltip content={<ChartTooltip format={(v) => `${v} cases`} />} cursor={{ fill: '#f7f4f0' }} />
        {(['deterministic', 'llm_assisted', 'fallback'] as const).map((m, i, all) => (
          <Bar key={m} dataKey={MODE_NAMES[m]} stackId="mode" fill={MODE_COLORS[m]} stroke="#ffffff" strokeWidth={2} radius={i === all.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={!still} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function MetricLine({ history, metric, color, target, percent }: { history: EvalHistoryRow[]; metric: 'mean_score' | 'local_resolution'; color: string; target?: number; percent?: boolean }) {
  const still = useReducedMotion()
  const name = metric === 'mean_score' ? 'Mean score' : 'Solved without the LLM'
  const data = history.map((r, i) => ({ run: runLabel(r, i), [name]: percent ? Math.round((r[metric] ?? 0) * 100) : r[metric] ?? 0 }))
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="run" tick={TICK} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={TICK} axisLine={false} tickLine={false} width={34} tickFormatter={(v) => (percent ? `${v}%` : String(v))} />
        <Tooltip content={<ChartTooltip format={(v) => (percent ? `${v}%` : String(v))} />} cursor={{ stroke: '#bdb6ad', strokeWidth: 1 }} />
        {target !== undefined && <ReferenceLine y={target} stroke="#9b978f" strokeDasharray="4 4" label={{ value: 'target', position: 'insideTopRight', fontSize: 9, fill: '#66645e' }} />}
        <Line type="monotone" dataKey={name} stroke={color} strokeWidth={2} dot={{ r: 4, fill: color, stroke: '#ffffff', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={!still} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export { SCORE_COLOR, MODE_COLORS, MODE_NAMES }
