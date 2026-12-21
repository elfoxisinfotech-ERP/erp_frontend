import type { ReactNode } from "react"

import { useAuth } from "@/auth/AuthContext"
import { canViewTab, TAB_PERMISSION_REGISTRY, type TabKey } from "@/lib/tabPermissions"

export function TabGuard({ tabKey, children }: { tabKey: TabKey; children: ReactNode }) {
  const { user } = useAuth()
  if (canViewTab(user, tabKey)) return children
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-[var(--line)] bg-[var(--surface)] p-8">
      <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Access Restricted</p>
      <h1 className="mt-2 text-xl font-medium tracking-tight text-[var(--ink)]">
        {TAB_PERMISSION_REGISTRY[tabKey]} is not open for this account
      </h1>
      <p className="mt-3 text-sm text-[var(--ink-muted)]">
        Ask a super admin or admin to grant view access if you need this tab.
      </p>
    </div>
  )
}
