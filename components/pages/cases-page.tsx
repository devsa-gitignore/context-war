'use client'

import { FolderOpen } from 'lucide-react'
import { Topbar } from '@/components/workspace/shell'

/** Saved cases arrive with accounts (Phase D). */
export function CasesPage() {
  return (
    <>
      <Topbar page="Cases" title="Saved cases" />
      <div className="empty-run page-empty"><FolderOpen size={22} /><strong>No saved cases yet</strong><span>Saved cases need an account. Sign up to keep your packets.</span></div>
    </>
  )
}
