'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Copy } from 'lucide-react'
import { DotGrid } from './dot-grid'
import { CaseFolder } from './folder'

const DEMO_RECORDS = [
  { id: 'D1', text: 'Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.', tag: 'Final policy', tone: 'mint', cited: true },
  { id: 'D2', text: 'Nexa drive policy (draft): CGPA of at least 7.5.', tag: 'Superseded by D1', tone: 'sun', cited: false },
  { id: 'D3', text: 'Official transcript, Asha: CGPA 7.2.', tag: 'Proves CGPA', tone: 'mint', cited: true },
  { id: 'D4', text: 'Message from a senior: Nexa now needs a CGPA of 8.0.', tag: 'Unverified', tone: 'peach', cited: false },
  { id: 'D5', text: 'Exam cell record, Asha: no active backlogs.', tag: 'Proves backlogs', tone: 'mint', cited: true },
]

const REQUEST = `POST /api/context-war
Content-Type: application/json

{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D4", "text": "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}`
const RESPONSE = `{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }`

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches), [])
  return reduced
}

export function Nav() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className={`lp-nav ${scrolled ? 'scrolled' : ''}`}>
      <div className="lp-wrap lp-nav-inner">
        <Link href="/" className="wordmark">Context War<span className="title-period">.</span></Link>
        <nav className="lp-links" aria-label="Sections">
          <a href="#how">How it works</a><a href="#traps">The traps</a><a href="#api">API</a>
        </nav>
        <div className="lp-nav-actions">
          <Link href="/login" className="lp-text-link">Log in</Link>
          <Link href="/signup" className="lp-btn lp-btn-dark">Start a case</Link>
        </div>
      </div>
    </header>
  )
}

function HeroDemo() {
  const reduced = useReducedMotion()
  const [step, setStep] = useState(reduced ? 6 : 0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (reduced) { setStep(6); return }
    if (paused) return
    const id = window.setInterval(() => setStep((s) => (s >= 8 ? 0 : s + 1)), 900)
    return () => window.clearInterval(id)
  }, [reduced, paused])
  const shown = Math.min(step, 5)
  const decided = step >= 6
  return (
    <div className="hero-demo" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-label="Worked example: five records produce the answer eligible with records D1, D3 and D5" role="img">
      <div className="hero-demo-head"><span className="section-kicker">LIVE EXAMPLE</span><span className="mono">Does Asha qualify for the Nexa drive?</span></div>
      <ol className="hero-records">
        {DEMO_RECORDS.map((r, i) => (
          <li key={r.id} className={`hero-record ${i < shown ? `tagged tone-${r.tone}` : ''} ${decided && !r.cited ? 'faded' : ''} ${decided && r.cited ? 'cited' : ''}`}>
            <span className="doc-id">{r.id}</span>
            <p>{r.text}</p>
            <span className="hero-tag">{i < shown ? r.tag : ''}</span>
          </li>
        ))}
      </ol>
      <div className={`hero-verdict ${decided ? 'on' : ''}`}>
        <div><span className="section-kicker">PLACEMENT DECISION</span><strong>ELIGIBLE<span className="title-period">.</span></strong></div>
        <code>["D1", "D3", "D5"]</code>
      </div>
    </div>
  )
}

export function Hero() {
  return (
    <section className="lp-hero">
      <DotGrid className="lp-hero-dots" />
      <div className="lp-wrap lp-hero-grid">
        <div className="lp-hero-copy">
          <div className="eyebrow"><span className="live-dot" /> PLACEMENT ELIGIBILITY ENGINE</div>
          <h1>Thirty records.<br />Five receipts<span className="title-period">.</span></h1>
          <p className="lp-sub">Context War reads a placement packet, sets aside drafts, rumours and other students&apos; records, and answers with the smallest set of documents that proves the decision.</p>
          <div className="lp-ctas">
            <Link href="/signup" className="lp-btn lp-btn-coral">Start a case <ArrowRight size={15} /></Link>
            <Link href="/demo/run" className="lp-btn lp-btn-outline">View demo</Link>
            <a href="#how" className="lp-text-link">See how it decides</a>
          </div>
          <p className="lp-strip mono">POST /api/context-war  ·  no sign-in  ·  1 to 5 citations</p>
        </div>
        <HeroDemo />
      </div>
    </section>
  )
}

export function HowItWorks() {
  return (
    <section id="how" className="lp-section">
      <div className="lp-wrap">
        <span className="section-kicker">HOW IT WORKS</span>
        <h2>Four steps, every case<span className="title-period">.</span></h2>
        <div className="lp-steps">
          <article className="lp-step">
            <span className="lp-num mono">01</span>
            <div className="lp-step-visual folder-visual"><CaseFolder label="30 records" items={['Policy', 'Transcript', 'Exam cell', 'Message']} size={0.62} /></div>
            <h3>Read the<br />whole packet</h3>
            <p>Every record is read for who it is about, which drive it concerns and what it claims.</p>
          </article>
          <article className="lp-step">
            <span className="lp-num mono">02</span>
            <div className="lp-step-visual"><div className="mini-ladder">{['Correction', 'Official', 'Draft', 'Informal'].map((l, i) => <div key={l} className={i === 1 ? 'hot' : ''}><span>{l}</span><i /></div>)}</div></div>
            <h3>Rank<br />authority</h3>
            <p>A final policy replaces its draft, an official correction replaces the earlier record, and messages never override records.</p>
          </article>
          <article className="lp-step">
            <span className="lp-num mono">03</span>
            <div className="lp-step-visual"><div className="mini-pills"><span className="pill-mint">eligible</span><span className="pill-peach">ineligible</span><span className="pill-sun">insufficient info</span></div></div>
            <h3>Decide in<br />a fixed order</h3>
            <p>One proven disqualifier rules the student out. Otherwise missing or conflicting records mean insufficient information.</p>
          </article>
          <article className="lp-step">
            <span className="lp-num mono">04</span>
            <div className="lp-step-visual"><div className="slot-meter lp-slots">{Array.from({ length: 5 }).map((_, i) => <i key={i} className={i < 3 ? 'slot-filled' : ''} />)}</div><span className="mono lp-slot-label">3 / 5 citations</span></div>
            <h3>Cite five<br />or fewer</h3>
            <p>The answer carries only the records that prove it, nothing that merely agrees with it.</p>
          </article>
        </div>
      </div>
    </section>
  )
}

export function Traps() {
  const [flipped, setFlipped] = useState(false)
  return (
    <section id="traps" className="lp-section">
      <div className="lp-wrap">
        <span className="section-kicker">THE TRAPS</span>
        <h2>Built for the records that mislead<span className="title-period">.</span></h2>
        <div className="lp-traps">
          <article className="trap trap-mint">
            <h3>Outdated policy</h3>
            <div className="trap-body">
              <div className="trap-row struck"><span className="doc-id">D2</span> Draft: CGPA of at least 7.5</div>
              <div className="trap-row"><span className="doc-id">D1</span> Final: CGPA of at least 7.0</div>
            </div>
            <p>The final policy wins. The draft is set aside and never cited.</p>
          </article>
          <article className="trap trap-lavender">
            <h3>Misleading message</h3>
            <div className="trap-body">
              <div className="trap-row"><span className="doc-id">D4</span> Senior: Nexa now needs 8.0 <span className="audit-tag peach">Unverified</span></div>
            </div>
            <p>A message is not a record. It cannot raise the cutoff or excuse a backlog.</p>
          </article>
          <article className="trap trap-peach">
            <h3>One fact changes everything</h3>
            <div className="trap-body">
              <button className="flip-toggle" role="switch" aria-checked={flipped} onClick={() => setFlipped(!flipped)}>
                <span className={!flipped ? 'on' : ''}>CGPA 7.2</span><span className={flipped ? 'on' : ''}>CGPA 6.8</span>
              </button>
              <div className="trap-row"><strong className={flipped ? 'no' : ''}>{flipped ? 'INELIGIBLE.' : 'ELIGIBLE.'}</strong><code className="mono">{flipped ? 'D1 D3' : 'D1 D3 D5'}</code></div>
            </div>
            <p>Precomputed from the demo case by the engine.</p>
          </article>
        </div>
      </div>
    </section>
  )
}

export function ApiBlock() {
  const [tab, setTab] = useState<'request' | 'response'>('request')
  const [copied, setCopied] = useState(false)
  const body = tab === 'request' ? REQUEST : RESPONSE
  return (
    <section id="api" className="lp-section">
      <div className="lp-wrap lp-api">
        <div>
          <span className="section-kicker">API</span>
          <h2>One request per case. No sign-in<span className="title-period">.</span></h2>
          <ul className="lp-contract">
            <li><Check size={14} /> Send the question and its records, each with an <span className="mono">id</span> and <span className="mono">text</span>.</li>
            <li><Check size={14} /> Get back <span className="mono">eligible</span>, <span className="mono">ineligible</span> or <span className="mono">insufficient_info</span>.</li>
            <li><Check size={14} /> Evidence is one to five distinct IDs, copied exactly from the request.</li>
          </ul>
        </div>
        <div className="code-card">
          <div className="code-tabs">
            <button className={tab === 'request' ? 'on' : ''} onClick={() => setTab('request')}>Request</button>
            <button className={tab === 'response' ? 'on' : ''} onClick={() => setTab('response')}>Response</button>
            <button className="code-copy" onClick={() => { void navigator.clipboard?.writeText(body); setCopied(true); window.setTimeout(() => setCopied(false), 1600) }}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}</button>
          </div>
          <pre className="mono">{body}</pre>
        </div>
      </div>
    </section>
  )
}

export function FinalCta() {
  return (
    <section className="lp-final">
      <div className="lp-wrap lp-final-inner">
        <h2>Bring your own packet<span className="title-period">.</span></h2>
        <div className="lp-ctas">
          <Link href="/signup" className="lp-btn lp-btn-yellow">Start a case <ArrowRight size={15} /></Link>
          <Link href="/demo/run" className="lp-btn lp-btn-ghost">View demo</Link>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-inner">
        <span className="lp-footer-mark">CONTEXT WAR <span className="footer-dot">·</span> EVIDENCE, NOT VIBES</span>
        <nav aria-label="Footer"><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link><Link href="/demo/run">Demo</Link><a href="#api">API</a></nav>
      </div>
    </footer>
  )
}
