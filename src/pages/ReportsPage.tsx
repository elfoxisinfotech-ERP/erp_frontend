import { useMemo, useState, useEffect } from "react"
import { Link } from "react-router-dom"
import {
  BarChart3,
  Boxes,
  Factory,
  History,
  Layers,
  Loader2,
  ShoppingBag,
  TrendingUp,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { PageLoading } from "@/components/PlantLoader"
import { HoldToOpen } from "@/components/HoldToOpen"
import { Notice, PageTitle, StatCard, StatusBadge } from "@/components/plant-ui"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { roleCan } from "@/lib/access"
import { departmentLabel } from "@/lib/labels"
import { api, downloadFile, errorMessage, peek, rupees } from "@/lib/api"
import { cn } from "@/lib/utils"

type Sales = { total_orders: number; pending_orders: number; total_sales?: string; gst_sales?: string; non_gst_sales?: string }
type Production = { total_jobs: number; completed_jobs: number; jobs_in_progress: number; pending_jobs: number }
type Stock = { id?: string; kind: string; name: string; on_hand: string; held: string; available: string; status: string }
type Hold = { quantity: string; label: string; kind: string; to: string | null }

function statusRank(status: string) {
  const low = status === "low" || status === "low_stock" || status.endsWith("_low")
  const base = status.replace(/_low$/, "")
  if (low) return 0
  if (base === "being_manufactured") return 1
  if (base === "in_use") return 2
  return 3
}

function StockStatus({ status }: { status: string }) {
  const low = status === "low" || status === "low_stock" || status.endsWith("_low")
  const base = status.replace(/_low$/, "")
  if (!low && base !== "being_manufactured") return <StatusBadge status={status} />
  return (
    <span className="inline-flex flex-wrap justify-center gap-1">
      {base && base !== "low" && base !== "low_stock" ? (
        <StatusBadge status={base === "being_manufactured" ? "manufactured" : base} label={base.replaceAll("_", " ")} />
      ) : null}
      {low ? <StatusBadge status="low_stock" label="Low" /> : null}
    </span>
  )
}
type Movement = { created_at: string; quantity: string; reason: string; note: string | null }
type Shop = {
  yields: { name: string; good: string; scrap: string }[]
  late_jobs: { id: string; product_name: string | null; due_at: string; status: string; current_operation_name: string | null }[]
  unpaid_count: number
  unpaid_total?: string
}

export function ReportsPage() {
  const { user } = useAuth()
  const [sales, setSales] = useState<Sales | null>(() => peek<Sales>("/api/reports/sales") ?? null)
  const [production, setProduction] = useState<Production | null>(
    () => peek<Production>("/api/reports/production") ?? null,
  )
  const [stock, setStock] = useState<Stock[]>(
    () => peek<{ stock: Stock[] }>("/api/reports/inventory")?.stock ?? [],
  )
  const [movements, setMovements] = useState<Movement[]>(
    () => peek<{ movements: Movement[] }>("/api/reports/inventory")?.movements ?? [],
  )
  const [shop, setShop] = useState<Shop | null>(null)
  const [error, setError] = useState("")
  const [month, setMonth] = useState(() => {
    const now = new Date()
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now)
    return parts.slice(0, 7)
  })
  const [loading, setLoading] = useState(
    () =>
      peek("/api/reports/sales") === undefined ||
      peek("/api/reports/production") === undefined ||
      peek("/api/reports/inventory") === undefined,
  )
  const money = roleCan(user?.role_name, "view_financials")
  const seesWages = roleCan(user?.role_name, "manage_staff_users") || roleCan(user?.role_name, "view_financials")
  const [wageOwed, setWageOwed] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [stockSort, setStockSort] = useState<{ key: "kind" | "status"; dir: "asc" | "desc" }>({ key: "kind", dir: "asc" })
  const [holdsFor, setHoldsFor] = useState<Stock | null>(null)
  const [holds, setHolds] = useState<Hold[]>([])
  const [holdsError, setHoldsError] = useState("")
  const [holdsLoading, setHoldsLoading] = useState(false)

  useEffect(() => {
    Promise.all([
      api<Sales>("/api/reports/sales"),
      api<Production>("/api/reports/production"),
      api<{ stock: Stock[]; movements: Movement[] }>("/api/reports/inventory"),
      api<Shop>("/api/reports/shop"),
      seesWages ? api<{ total_owed: string }>("/api/reports/wages") : Promise.resolve(null),
    ])
      .then(([salesReport, productionReport, inventory, shopReport, wages]) => {
        setSales(salesReport)
        setProduction(productionReport)
        setStock(inventory.stock)
        setMovements(inventory.movements)
        setShop(shopReport)
        setWageOwed(wages?.total_owed ?? null)
      })
      .catch((caught) => setError(errorMessage(caught)))
      .finally(() => setLoading(false))
  }, [seesWages])

  const orderedStock = useMemo(() => {
    const copy = [...stock]
    copy.sort((left, right) => {
      const factor = stockSort.dir === "asc" ? 1 : -1
      if (stockSort.key === "kind") {
        const rank = (kind: string) => (kind === "product" ? 0 : 1)
        return (rank(left.kind) - rank(right.kind) || left.name.localeCompare(right.name)) * factor
      }
      return (statusRank(left.status) - statusRank(right.status) || left.name.localeCompare(right.name)) * factor
    })
    return copy
  }, [stock, stockSort])

  function toggleStockSort(key: "kind" | "status") {
    setStockSort((current) => current.key === key
      ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
      : { key, dir: "asc" })
  }

  function openHolds(row: Stock) {
    if (!row.id || Number(row.held) <= 0) return
    setHoldsFor(row)
    setHolds([])
    setHoldsError("")
    setHoldsLoading(true)
    const kind = row.kind === "product" ? "product" : "raw_material"
    api<Hold[]>(`/api/reports/inventory/holds?kind=${kind}&id=${row.id}`)
      .then(setHolds)
      .catch((caught) => setHoldsError(errorMessage(caught)))
      .finally(() => setHoldsLoading(false))
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Plant Analytics & Reports"
        hint={
          money
            ? "Comprehensive inventory balances, audit ledger, and executive sales analytics."
            : "Live stock ledger, stage volume, and dispatch counts. Sales financials restricted to management."
        }
        icon={BarChart3}
        badge="Analytics"
        action={
          money ? (
            <div className="flex items-center gap-2">
              <input type="month" className="h-9 rounded-xl border border-gray-200 bg-white px-2 text-sm" value={month} onChange={(event) => setMonth(event.target.value)} />
              <button
                type="button"
                disabled={exporting}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white disabled:opacity-60"
                onClick={() => {
                  setExporting(true)
                  void downloadFile(`/api/reports/ca-export?month=${month}`, `ca-${month}.csv`)
                    .catch((caught) => setError(errorMessage(caught)))
                    .finally(() => setExporting(false))
                }}
              >
                {exporting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {exporting ? "Exporting…" : "Export for CA"}
              </button>
            </div>
          ) : null
        }
      />

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading ? (
        <PageLoading label="Loading reports" variant="stats" count={4} />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <HoldToOpen to="/sales">
          <StatCard
            label="Sales Orders"
            value={sales?.total_orders ?? "–"}
            icon={ShoppingBag}
            color="blue"
            hint={`Open in pipeline: ${sales?.pending_orders ?? 0}`}
          />
        </HoldToOpen>
        {money ? (
          <HoldToOpen to="/sales">
            <StatCard
              label="Total Sales Billing"
              value={sales?.total_sales ? rupees(sales.total_sales) : "–"}
              icon={TrendingUp}
              money
              color="emerald"
              hint={`GST Component: ${rupees(sales?.gst_sales ?? 0)}`}
            />
          </HoldToOpen>
        ) : null}
        <HoldToOpen to="/production">
          <StatCard
            label="Active plant jobs"
            value={(production?.jobs_in_progress ?? 0) + (production?.pending_jobs ?? 0)}
            icon={Factory}
            color="indigo"
            hint={`Completed batches: ${production?.completed_jobs ?? 0}`}
          />
        </HoldToOpen>
        <HoldToOpen to="/trading">
          <StatCard
            label="Tracked Inventory Items"
            value={stock.length}
            icon={Boxes}
            color="amber"
            hint="Sheets, coils & finishes"
          />
        </HoldToOpen>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-gray-200/90 bg-white shadow-xs">
          <CardHeader className="border-b border-gray-100 pb-4">
            <CardTitle className="text-base font-bold text-gray-900">Good and scrap this week</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-right">Good</TableHead>
                  <TableHead className="text-right">Scrap</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(shop?.yields ?? []).length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-gray-500">No floor lines this week.</TableCell></TableRow>
                ) : shop?.yields.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell>{departmentLabel(row.name)}</TableCell>
                    <TableCell className="text-right">{row.good}</TableCell>
                    <TableCell className="text-right">{row.scrap}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card className="border-gray-200/90 bg-white shadow-xs">
          <CardHeader className="border-b border-gray-100 pb-4">
            <CardTitle className="text-base font-bold text-gray-900">Jobs past due</CardTitle>
            <p className="text-xs text-gray-500">
              Unpaid invoices: {shop?.unpaid_count ?? 0}
              {money && shop?.unpaid_total != null ? <span className="money-figure ml-2">₹{Number(shop.unpaid_total).toLocaleString("en-IN")}</span> : ""}
            </p>
            {seesWages && wageOwed != null ? (
              <p className="text-xs text-[var(--ink-soft)]">
                Wage owed this month <span className="money-figure">₹{Number(wageOwed).toLocaleString("en-IN")}</span>
              </p>
            ) : null}
          </CardHeader>
          <CardContent className="pt-4">
            <ul className="space-y-2 text-sm">
              {(shop?.late_jobs ?? []).length === 0 ? <li className="text-gray-500">No late jobs.</li> : null}
              {shop?.late_jobs.map((job) => (
                <li key={job.id}>
                  <Link to="/production" className="font-semibold text-gray-900">{job.product_name || "Job"}</Link>
                  <span className="text-gray-500"> · {departmentLabel(job.current_operation_name) || job.status} · {new Date(job.due_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Current Stock Levels Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-green-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Current Plant Inventory Balances
            </span>
          </div>
          <span className="text-xs font-semibold text-gray-500">{stock.length} recorded items</span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Item Name</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">
                  <button type="button" className="uppercase" onClick={() => toggleStockSort("kind")}>
                    Category {stockSort.key === "kind" ? (stockSort.dir === "asc" ? "↑" : "↓") : ""}
                  </button>
                </TableHead>
                <TableHead className="text-xs font-bold text-gray-700 text-right">Physical On Hand</TableHead>
                <TableHead className="text-xs font-bold text-gray-700 text-right">Allocated / Held</TableHead>
                <TableHead className="text-xs font-bold text-gray-700 text-right">Free / Available</TableHead>
                <TableHead className="text-xs font-bold text-gray-700 text-center">
                  <button type="button" className="uppercase" onClick={() => toggleStockSort("status")}>
                    Status {stockSort.key === "status" ? (stockSort.dir === "asc" ? "↑" : "↓") : ""}
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stock.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-gray-500">
                    No inventory records found.
                  </TableCell>
                </TableRow>
              ) : (
                orderedStock.map((row) => (
                  <TableRow key={`${row.kind}-${row.id ?? row.name}`} className="border-gray-100 hover:bg-gray-50/80">
                    <TableCell className="font-semibold text-gray-900">{row.name}</TableCell>
                    <TableCell>
                      <span className="inline-block rounded-md border border-gray-200 bg-gray-100/70 px-2 py-0.5 text-xs font-medium text-gray-900 capitalize">
                        {row.kind === "product" ? "Product" : "Raw material"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-medium text-gray-700">{row.on_hand}</TableCell>
                    <TableCell className="text-right font-semibold text-amber-700">
                      <button
                        type="button"
                        className="underline-offset-2 hover:underline disabled:no-underline"
                        disabled={!row.id || Number(row.held) <= 0}
                        onClick={() => openHolds(row)}
                      >
                        {row.held}
                      </button>
                    </TableCell>
                    <TableCell className="text-right font-bold text-green-700">{row.available}</TableCell>
                    <TableCell className="text-center">
                      <StockStatus status={row.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Inventory Movement Ledger */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="size-4 text-green-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Audit Stock Ledger & Traceability
            </span>
          </div>
          <span className="text-xs text-gray-500">Chronological activity</span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Timestamp</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Item / Note</TableHead>
                <TableHead className="text-xs font-bold text-gray-700 text-right">Qty Delta</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Event Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-xs text-gray-500">
                    No stock movements logged yet.
                  </TableCell>
                </TableRow>
              ) : (
                movements.map((row, index) => {
                  const isNegative = String(row.quantity).startsWith("-")
                  return (
                    <TableRow key={`${row.created_at}-${index}`} className="border-gray-100 hover:bg-gray-50/80">
                      <TableCell className="text-xs text-gray-500 font-mono">{row.created_at}</TableCell>
                      <TableCell className="font-medium text-gray-900">{row.note || row.reason}</TableCell>
                      <TableCell className="text-right">
                        <span
                          className={cn(
                            "inline-block rounded-md px-2 py-0.5 text-xs font-bold",
                            isNegative
                              ? "tone tone-rose"
                              : "tone tone-emerald",
                          )}
                        >
                          {isNegative ? "" : "+"}
                          {row.quantity}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-block rounded-md border border-gray-200 bg-gray-100/70 px-2 py-0.5 text-xs font-medium text-gray-900 capitalize">
                          {row.reason.replaceAll("_", " ")}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      <Dialog open={holdsFor != null} onOpenChange={(open) => { if (!open) setHoldsFor(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Held for {holdsFor?.name}</DialogTitle>
          </DialogHeader>
          {holdsError ? <p className="text-sm text-[#fda4af]">{holdsError}</p> : null}
          {holdsLoading ? <p className="text-sm text-[var(--ink-muted)]">Looking up the holds.</p> : null}
          {!holdsLoading && holds.length === 0 && !holdsError ? <p className="text-sm text-[var(--ink-muted)]">Nothing is holding this stock.</p> : null}
          <ul className="space-y-2">
            {holds.map((hold, index) => (
              <li key={`${hold.kind}-${hold.label}-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] px-3 py-2 text-sm">
                <span className="text-[var(--ink)]">{hold.label}</span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold text-amber-700">{hold.quantity}</span>
                  {hold.to ? <Link className="text-xs font-medium text-[var(--scheme)]" to={hold.to} onClick={() => setHoldsFor(null)}>Open</Link> : null}
                </span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  )
}
