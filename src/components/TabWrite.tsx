import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react"

import { useAuth } from "@/auth/AuthContext"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { TAB_PERMISSION_REGISTRY, type TabKey } from "@/lib/tabPermissions"

export function TabWrite({ tab, children }: { tab: TabKey; children: ReactNode }) {
  const { canEditTab } = useAuth()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const blocked = !canEditTab(tab)

  useEffect(() => {
    if (!blocked) return
    const form = root.current?.closest("form")
    if (!form) return
    function onSubmit(event: Event) {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      setOpen(true)
    }
    form.addEventListener("submit", onSubmit, true)
    return () => form.removeEventListener("submit", onSubmit, true)
  }, [blocked])

  if (!blocked) return children
  const label = TAB_PERMISSION_REGISTRY[tab]

  function restrict(event: SyntheticEvent) {
    event.preventDefault()
    event.stopPropagation()
    setOpen(true)
  }

  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.key !== "Enter" && event.key !== " ") return
    restrict(event)
  }

  return (
    <>
      <span
        ref={root}
        className="inline-flex cursor-not-allowed opacity-50"
        tabIndex={0}
        onClick={restrict}
        onKeyDown={onKeyDown}
      >
        <span className="pointer-events-none" inert>
          {children}
        </span>
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restricted</DialogTitle>
            <DialogDescription>
              This has been restricted for you. Ask the admin to enable Edit on {label} to grant you access to this.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
