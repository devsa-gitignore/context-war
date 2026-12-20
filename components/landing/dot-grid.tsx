'use client'

import dynamic from 'next/dynamic'

const RBDotGrid = dynamic(() => import('@/components/reactbits/dot-grid'), { ssr: false })

/** React Bits Dot Grid in the Context War palette: warm grey dots, coral where the cursor passes, no glow. */
export function DotGrid({ className, interactive = true, tone = 'light' }: { className?: string; interactive?: boolean; tone?: 'light' | 'dark' }) {
  return (
    <div className={className} aria-hidden="true">
      <RBDotGrid
        dotSize={3}
        gap={26}
        baseColor={tone === 'light' ? '#d8d2ca' : '#3b3c40'}
        activeColor="#f46036"
        glow={0}
        swell={0.6}
        proximity={110}
        mouseInteraction={interactive}
        clickShock={interactive}
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  )
}
