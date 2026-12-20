import { describe, expect, it } from 'vitest'
import { config, isProtected } from '@/middleware'

describe('auth middleware scope', () => {
  it('guards only the signed-in workspace', () => {
    expect(config.matcher).toEqual(['/app/:path*'])
    expect(isProtected('/app/run')).toBe(true)
    expect(isProtected('/app')).toBe(true)
  })
  it('never guards the graded API, the demo or the landing page', () => {
    for (const path of ['/api/context-war', '/api/context-war/trace', '/demo/run', '/', '/login', '/signup', '/apple-icon.png']) {
      expect(isProtected(path)).toBe(false)
    }
  })
})
