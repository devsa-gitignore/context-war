import { AccountMenu } from '@/components/auth/account-menu'
import { Shell } from '@/components/workspace/shell'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell mode="live" base="/app" account={<AccountMenu />}>{children}</Shell>
}
