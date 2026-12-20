'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import { supabaseBrowser } from '@/lib/supabase/client'
import { MISSING_SUPABASE, supabaseConfigured } from '@/lib/supabase/env'

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get('next') ?? '/app/run'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(params.get('error') === 'link' ? 'That sign-in link has expired. Log in again.' : null)
  const [sent, setSent] = useState(false)
  const isSignup = mode === 'signup'

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    if (isSignup && password.length < 8) return setError('Use at least 8 characters for the password.')
    setBusy(true)
    try {
      const auth = supabaseBrowser().auth
      if (isSignup) {
        const { data, error: err } = await auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } })
        if (err) throw err
        if (data.session) router.push(next)
        else setSent(true)
      } else {
        const { error: err } = await auth.signInWithPassword({ email, password })
        if (err) throw err
        router.push(next)
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="auth-card">
        <span className="section-kicker">CHECK YOUR EMAIL</span>
        <h1>Confirm your address<span className="title-period">.</span></h1>
        <p className="auth-hint">We sent a link to <strong>{email}</strong>. Open it on this device to finish creating your account.</p>
      </div>
    )
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <span className="section-kicker">{isSignup ? 'CREATE AN ACCOUNT' : 'WELCOME BACK'}</span>
      <h1>{isSignup ? 'Sign up' : 'Log in'}<span className="title-period">.</span></h1>
      {!supabaseConfigured && <p className="auth-error" role="alert">{MISSING_SUPABASE}</p>}
      <label className="auth-field"><span>Email</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="auth-field"><span>Password</span>
        <div className="password-wrap">
          <input type={show ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
        </div>
        {isSignup && <small>At least 8 characters.</small>}
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="auth-submit" type="submit" disabled={busy || !supabaseConfigured}>{busy ? 'One moment…' : isSignup ? 'Create account' : 'Log in'}</button>
      <p className="auth-switch">
        {isSignup ? <>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></> : <>New here? <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></>}
      </p>
    </form>
  )
}
