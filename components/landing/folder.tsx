'use client'

import dynamic from 'next/dynamic'

const RBFolder = dynamic(() => import('@/components/reactbits/folder'), { ssr: false })

/** React Bits Folder, flat charcoal with yellow paper, opening on hover. */
export function CaseFolder({ label = '30 records', items, size = 1 }: { label?: string; items: string[]; size?: number }) {
  return <RBFolder label={label} items={items} variant="matte" color="#1f2024" paperColor="#ffd866" theme="light" openOn="hover" size={size} layout="spread" tilt={0} />
}
