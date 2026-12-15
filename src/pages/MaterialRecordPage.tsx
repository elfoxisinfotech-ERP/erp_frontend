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
import { ItemRecordView, type ItemRecord } from "@/pages/ItemRecord"

function shown(value: ItemRecord["on_hand"]) {
  if (value === null || value === undefined) return "—"
  return String(value)
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{label}</p>
      <p className={cn("mt-2 text-lg font-medium", tone ?? "text-[var(--ink)]")}>{value}</p>
    </div>
  )
}

export function MaterialFacts({ metrics }: { metrics: ItemRecord }) {
  const short = Number(metrics.short_by) > 0
  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure label="On hand" value={shown(metrics.on_hand)} />
        <Figure label="Available" value={shown(metrics.available)} />
        <Figure label="Minimum" value={shown(metrics.minimum)} />
        <Figure label="Short of minimum" value={shown(metrics.short_by)} tone={short ? "text-[#f47067]" : undefined} />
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
                  <TableCell className="text-center">{shown(hold.quantity)}</TableCell>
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
  const [metrics, setMetrics] = useState<ItemRecord | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!materialId) return
    let stop = false
    setMetrics(null)
    setError("")
    api<ItemRecord>(`/api/raw-materials/${materialId}/metrics`)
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
  const [metrics, setMetrics] = useState<ItemRecord | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let stop = false
    api<ItemRecord>(`/api/raw-materials/${materialId}/metrics`)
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
        hint="Stock, cover, suppliers, and what the last 90 days suggest."
        crumbs={[{ label: "Raw materials", to: "/materials" }, { label: metrics.name }]}
      />
      <ItemRecordView record={metrics} />
    </div>
  )
}
