import { describe, expect, it } from 'vitest'
import { caseScore } from '@/lib/score'

const ids = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7']
const exp = { decision: 'eligible' as const, evidence: ['D1', 'D3', 'D5'] }

describe('caseScore', () => {
  it('matches the problem statement examples', () => {
    expect(caseScore({ decision: 'eligible', evidence: ['D1', 'D3', 'D5'] }, exp, ids)).toBe(100)
    expect(caseScore({ decision: 'eligible', evidence: ['D1', 'D3'] }, exp, ids)).toBe(88)
    expect(caseScore({ decision: 'eligible', evidence: ['D1', 'D3', 'D5', 'D6', 'D7'] }, exp, ids)).toBe(85)
  })
  it('scores invalid output as zero', () => {
    expect(caseScore({ decision: 'eligible', evidence: ['D1', 'D1'] }, exp, ids)).toBe(0)
    expect(caseScore({ decision: 'eligible', evidence: ['X'] }, exp, ids)).toBe(0)
  })
})
