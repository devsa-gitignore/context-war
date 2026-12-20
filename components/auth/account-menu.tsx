'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { supabaseBrowser } from '@/lib/supabase/client'
import { supabaseConfigured } from '@/lib/supabase/env'

export function AccountMenu() {
  const router = useRouter()
  const [email, setEmail] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!supabaseConfigured) return
    void supabaseBrowser().auth.getUser().then((res: { data: { user: { email?: string } | null } }) => setEmail(res.data.user?.email ?? null))
  }, [])
  const initials = (email ?? '?').slice(0, 2).toUpperCase()
  return (
    <div className="account">
      <button className="avatar" aria-haspopup="menu" aria-expanded={open} aria-label="Account" onClick={() => setOpen(!open)}>{initials}</button>
      {open && (
        <div className="account-menu" role="menu">
          <span className="account-email">{email ?? 'Signed in'}</span>
          <button role="menuitem" onClick={async () => { await supabaseBrowser().auth.signOut(); router.push('/'); router.refresh() }}><LogOut size={13} /> Log out</button>
        </div>
      )}
    </div>
  )
}
