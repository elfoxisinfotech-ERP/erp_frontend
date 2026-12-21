import { useState } from "react"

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
import { api, errorMessage } from "@/lib/api"

// Lives only in this page load. Login sets it. A reload starts false.
let afterLogin = false

export function markAccessNoticeAfterLogin() {
  afterLogin = true
}

function clearAccessNoticeAfterLogin() {
  afterLogin = false
}

export function AccessNoticeDialog() {
  const { user, refreshUser } = useAuth()
  // Show only a notice that was already on the user when the shell mounted after sign-in.
  const [fromLogin] = useState(() => afterLogin)
  const [notice] = useState(() => user?.access_notice ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  if (!fromLogin || !notice || !user?.access_notice) return null
  return (
    <Dialog open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Access updated</DialogTitle>
          <DialogDescription>
            The admin has restricted some tabs or edit rights for you. These tabs are still available.
          </DialogDescription>
        </DialogHeader>
        {notice.restricted.length ? (
          <ul className="list-disc pl-5 text-sm text-[var(--ink)]">
            {notice.restricted.map((row) => (
              <li key={`${row.tab}-${row.lost}`}>
                {row.label}: {row.lost === "view" ? "hidden" : "view only"}
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="list-disc pl-5 text-sm text-[var(--ink-muted)]">
          {notice.available.map((row) => (
            <li key={row.tab}>
              {row.label}: {row.edit ? "view and edit" : "view"}
            </li>
          ))}
        </ul>
        {error ? <p className="text-sm text-[var(--ink-muted)]">{error}</p> : null}
        <DialogFooter>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void api("/api/users/me/access-notice/ack", { method: "POST" })
                .then(() => {
                  clearAccessNoticeAfterLogin()
                  return refreshUser()
                })
                .catch((caught) => setError(errorMessage(caught)))
                .finally(() => setBusy(false))
            }}
          >
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
