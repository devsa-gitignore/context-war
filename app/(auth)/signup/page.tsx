import { Suspense } from 'react'
import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth/auth-form'

export const metadata: Metadata = { title: 'Sign up · Context War' }

export default function Page() {
  return <Suspense><AuthForm mode="signup" /></Suspense>
}
