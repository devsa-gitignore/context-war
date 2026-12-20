import type { Metadata } from 'next'
import { ApiBlock, FinalCta, Footer, Hero, HowItWorks, Nav, Traps } from '@/components/landing/landing'
import './styles/landing.css'

export const metadata: Metadata = {
  title: 'Context War · Placement eligibility with receipts',
  description: 'Reads a placement packet and answers with the smallest set of records that proves the decision.',
}

export default function Page() {
  return (
    <div className="lp">
      <Nav />
      <main>
        <Hero />
        <HowItWorks />
        <Traps />
        <ApiBlock />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
