import { Info } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { TAB_HELP, tabHelpShot, tabHelpTitle } from "@/lib/tabHelp"
import {
  TAB_KEYS,
  TAB_PERMISSION_REGISTRY,
  normalizeTabMap,
  roleTabDefaults,
  type TabKey,
  type TabPermissionMap,
} from "@/lib/tabPermissions"

export function TabAccessGrid({
  roleName,
  value,
  onChange,
  lockUsers,
}: {
  roleName: string
  value: TabPermissionMap
  onChange: (next: TabPermissionMap) => void
  lockUsers?: boolean
}) {
  const [helpTab, setHelpTab] = useState<TabKey | null>(null)

  function setTab(key: keyof TabPermissionMap, field: "view" | "edit", checked: boolean) {
    if (lockUsers && key === "users") return
    const current = value[key]
    const next = { ...value, [key]: { ...current } }
    if (field === "edit") {
      next[key] = { view: checked ? true : current.view, edit: checked }
    } else {
      next[key] = { view: checked, edit: checked ? current.edit : false }
    }
    onChange(next)
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Tab Access</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-md px-3 text-xs" onClick={() => onChange(normalizeTabMap(Object.fromEntries(TAB_KEYS.map((key) => [key, { view: true, edit: true }])), roleName))}>
            Select All
          </Button>
          <Button type="button" variant="outline" className="rounded-md px-3 text-xs" onClick={() => onChange(normalizeTabMap(Object.fromEntries(TAB_KEYS.map((key) => [key, { view: false, edit: false }])), roleName))}>
            Clear
          </Button>
          <Button type="button" variant="outline" className="rounded-md px-3 text-xs" onClick={() => onChange(roleTabDefaults(roleName))}>
            Reset to Role Default
          </Button>
        </div>
      </div>
      <div className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
        {TAB_KEYS.map((key) => (
          <div key={key} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 text-sm">
            <span className="flex items-center gap-2 text-[var(--ink)]">
              <button
                type="button"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                aria-label={`About ${TAB_PERMISSION_REGISTRY[key]}`}
                onClick={() => setHelpTab(key)}
              >
                <Info className="h-3.5 w-3.5" />
              </button>
              {TAB_PERMISSION_REGISTRY[key]}
            </span>
            <label className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <input
                type="checkbox"
                checked={value[key].view}
                disabled={lockUsers && key === "users"}
                onChange={(event) => setTab(key, "view", event.target.checked)}
              />
              View
            </label>
            <label className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <input
                type="checkbox"
                checked={value[key].edit}
                disabled={lockUsers && key === "users"}
                onChange={(event) => setTab(key, "edit", event.target.checked)}
              />
              Edit
            </label>
          </div>
        ))}
      </div>
      <Dialog open={helpTab !== null} onOpenChange={(open) => !open && setHelpTab(null)}>
        <DialogContent className="sm:max-w-lg">
          {helpTab ? (
            <>
              <DialogHeader>
                <DialogTitle>{tabHelpTitle(helpTab)}</DialogTitle>
                <DialogDescription>{TAB_HELP[helpTab].what}</DialogDescription>
              </DialogHeader>
              <p className="text-sm text-[var(--ink-muted)]">{TAB_HELP[helpTab].where}</p>
              <p className="text-sm text-[var(--ink)]">View: {TAB_HELP[helpTab].view}</p>
              <p className="text-sm text-[var(--ink)]">Edit: {TAB_HELP[helpTab].edit}</p>
              <img src={tabHelpShot(helpTab, "page")} alt={`${tabHelpTitle(helpTab)} page`} className="w-full rounded-md border border-[var(--line)]" />
              <img src={tabHelpShot(helpTab, "hidden")} alt={`${tabHelpTitle(helpTab)} hidden from the sidebar`} className="w-full rounded-md border border-[var(--line)]" />
              <img src={tabHelpShot(helpTab, "view-only")} alt={`${tabHelpTitle(helpTab)} with view and no edit`} className="w-full rounded-md border border-[var(--line)]" />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
