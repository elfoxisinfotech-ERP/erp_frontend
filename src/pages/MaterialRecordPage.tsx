import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { Loader2 } from "lucide-react"

import { PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api, errorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"

type Hold = { quantity: string; department: string; job_name: string; job_id: string | null }
type Move = { at: string; quantity: string; reason: string; who: string; note: string | null }
type Buy = { at: string; supplier: string; quantity: string; amount: string | null }
export type MaterialMetrics = {
  id: string
  name: string
  on_hand: string
  available: string
  held: string
  minimum: string
  short_by: string
  in_use: boolean
  purchase_price: string | null
  stock_value: string | null
  spent: string | null
  holds: Hold[]
  moves: Move[]
  purchases: Buy[]
}

function when(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })
}

function money(value: string | null) {
  if (value === null) return null
  return <span className="money-figure">₹{value}</span>
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{label}</p>
      <p className={cn("mt-2 text-lg font-medium", tone ?? "text-[var(--ink)]")}>{value}</p>
    </div>
  )
}

export function MaterialFacts({ metrics }: { metrics: MaterialMetrics }) {
  const short = Number(metrics.short_by) > 0
  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure label="On hand" value={metrics.on_hand} />
        <Figure label="Available" value={metrics.available} />
        <Figure label="Minimum" value={metrics.minimum} />
        <Figure label="Short of minimum" value={metrics.short_by} tone={short ? "text-[#f47067]" : undefined} />
      </div>
      <section className="grid gap-3">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">In use</h2>
        {metrics.holds.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">Nothing is holding this stock.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department</TableHead>
                <TableHead>Job</TableHead>
                <TableHead className="text-center">Held</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.holds.map((hold) => (
                <TableRow key={`${hold.job_id ?? hold.job_name}-${hold.department}`}>
                  <TableCell>{hold.department}</TableCell>
                  <TableCell>{hold.job_name}</TableCell>
                  <TableCell className="text-center">{hold.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}

export function MaterialUseDialog({
  materialId,
  onClose,
}: {
  materialId: string | null
  onClose: () => void
}) {
  const [metrics, setMetrics] = useState<MaterialMetrics | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!materialId) return
    let stop = false
    setMetrics(null)
    setError("")
    api<MaterialMetrics>(`/api/raw-materials/${materialId}/metrics`)
      .then((row) => {
        if (!stop) setMetrics(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
    return () => {
      stop = true
    }
  }, [materialId])

  return (
    <Dialog open={materialId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg border-[var(--line)] bg-[var(--surface)]">
        <DialogHeader>
          <DialogTitle className="text-lg font-medium text-[var(--ink)]">{metrics?.name ?? "Stock"}</DialogTitle>
        </DialogHeader>
        {error ? <Notice variant="error">{error}</Notice> : null}
        {!metrics && !error ? (
          <div className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
            <Loader2 className="size-4 animate-spin text-[var(--scheme)]" />
            Loading stock
          </div>
        ) : null}
        {metrics ? <MaterialFacts metrics={metrics} /> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          {materialId ? (
            <Button type="button" asChild>
              <Link to={`/materials/${materialId}`}>Open the record</Link>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function MaterialRecordPage() {
  const { materialId = "" } = useParams()
  const [metrics, setMetrics] = useState<MaterialMetrics | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let stop = false
    api<MaterialMetrics>(`/api/raw-materials/${materialId}/metrics`)
      .then((row) => {
        if (!stop) setMetrics(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
    return () => {
      stop = true
    }
  }, [materialId])

  if (error) {
    return (
      <div className="space-y-6">
        <PageTitle title="Material record" hint="This material could not be loaded." />
        <Notice variant="error">{error}</Notice>
      </div>
    )
  }
  if (!metrics) return <PageLoading label="Loading the material record" />

  return (
    <div className="space-y-6">
      <PageTitle
        title={metrics.name}
        hint="On hand, what is held, who moved it, and what was paid for it."
        crumbs={[{ label: "Raw materials", to: "/materials" }, { label: metrics.name }]}
      />
      <MaterialFacts metrics={metrics} />
      <section className="grid gap-3">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Purchases</h2>
        <div className="flex flex-wrap gap-6">
          {metrics.spent !== null ? <p className="text-sm text-[var(--ink-muted)]">Spent {money(metrics.spent)}</p> : null}
          {metrics.stock_value !== null ? <p className="text-sm text-[var(--ink-muted)]">Stock value {money(metrics.stock_value)}</p> : null}
        </div>
        {metrics.purchases.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">No purchase lines for this material.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-center">Qty</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.purchases.map((row) => (
                <TableRow key={`${row.at}-${row.supplier}`}>
                  <TableCell>{when(row.at)}</TableCell>
                  <TableCell>{row.supplier}</TableCell>
                  <TableCell className="text-center">{row.quantity}</TableCell>
                  <TableCell className="text-right">{row.amount === null ? "—" : money(row.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <p className="text-sm text-[var(--ink-muted)]">
          Raw materials are not sold from this list, so there is no sales total here. Spent is what was paid on purchase lines.
        </p>
      </section>
      <section className="grid gap-3">
        <h2 className="text-[13px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Handling</h2>
        {metrics.moves.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">No stock movements yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-center">Qty</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.moves.map((row) => (
                <TableRow key={`${row.at}-${row.reason}-${row.quantity}`}>
                  <TableCell>{when(row.at)}</TableCell>
                  <TableCell>{row.who}</TableCell>
                  <TableCell className="capitalize">{row.reason.replaceAll("_", " ")}{row.note ? ` · ${row.note}` : ""}</TableCell>
                  <TableCell className="text-center">{row.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}
