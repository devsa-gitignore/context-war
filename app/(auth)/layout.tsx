import Link from 'next/link'
import { DotGrid } from '@/components/landing/dot-grid'
import '../styles/auth.css'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell">
      <aside className="auth-panel">
        <DotGrid className="auth-dots" interactive={false} />
        <Link href="/" className="wordmark wordmark-light">Context War<span className="title-period">.</span></Link>
        <div className="auth-pitch">
          <p className="auth-line">Thirty records. Five receipts.</p>
          <p className="auth-sub">Upload a placement packet and get a decision you can check, with the smallest set of records that proves it.</p>
        </div>
        <Link href="/demo/run" className="auth-demo-link">View the demo first</Link>
      </aside>
      <main className="auth-main">{children}</main>
    </div>
  )
}
