'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, BookOpen, Check, Database, FlaskConical, FolderOpen, Layers3, X } from 'lucide-react'
import { CaseProvider, useCase, type Mode } from '@/lib/case-store'

const NAV = [
  { slug: 'run', label: 'Run', icon: Activity },
  { slug: 'ledger', label: 'Ledger', icon: Database },
  { slug: 'cases', label: 'Cases', icon: FolderOpen },
  { slug: 'eval', label: 'Eval', icon: FlaskConical },
  { slug: 'rules', label: 'Rules', icon: BookOpen },
]

function Rail({ base, account }: { base: string; account?: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <aside className="icon-rail" aria-label="Main navigation">
      <Link href="/" className="rail-brand" aria-label="Context War home"><Layers3 size={21} strokeWidth={2.2} /></Link>
      <nav className="rail-group">
        {NAV.map(({ slug, label, icon: Icon }) => {
          const href = `${base}/${slug}`
          const active = pathname?.startsWith(href)
          return (
            <Link key={slug} href={href} title={label} aria-label={label} aria-current={active ? 'page' : undefined} className={`rail-button ${active ? 'active' : ''}`}>
              <span><Icon /></span>
              <span className="rail-tip">{label}</span>
            </Link>
          )
        })}
      </nav>
      <div className="rail-bottom">{account}</div>
    </aside>
  )
}

function Toast() {
  const { notice, notify } = useCase()
  if (!notice) return null
  return (
    <div className="toast-note" role="status">
      <Check size={15} />{notice}
      <button aria-label="Dismiss notification" onClick={() => notify('')}><X size={13} /></button>
    </div>
  )
}

function DemoBanner() {
  return (
    <div className="demo-banner" role="note">
      <span><strong>Demo data.</strong> Numbers on this page are illustrative.</span>
      <Link href="/signup">Sign up to run your own packet</Link>
    </div>
  )
}

export function Shell({ mode, base, account, children }: { mode: Mode; base: string; account?: React.ReactNode; children: React.ReactNode }) {
  return (
    <CaseProvider mode={mode} base={base}>
      <div className="app-shell">
        <Rail base={base} account={account} />
        <main className="workspace">
          {mode === 'demo' && <DemoBanner />}
          {children}
          <footer className="page-footer">
            <span>CONTEXT WAR <span className="footer-dot">·</span> EVIDENCE, NOT VIBES</span>
            <span>Case score <span className="mono">40 + 60 × evidence match</span></span>
          </footer>
        </main>
        <Toast />
      </div>
    </CaseProvider>
  )
}

export function Topbar({ page, title, context, actions }: { page: string; title: string; context?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="topbar">
      <div className="heading-block">
        <div className="eyebrow"><span className="live-dot" /> PLACEMENT ELIGIBILITY ENGINE <span className="eyebrow-sep">/</span> {page.toUpperCase()}</div>
        <h1>{title}<span className="title-period">.</span></h1>
        {context && <p>{context}</p>}
      </div>
      {actions && <div className="top-actions">{actions}</div>}
    </header>
  )
}
