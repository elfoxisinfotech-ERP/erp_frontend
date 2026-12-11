import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Link, useLocation } from "react-router-dom"
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Factory,
  Receipt,
  Truck,
} from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageLoading } from "@/components/PlantLoader"
import { HoldToOpen } from "@/components/HoldToOpen"
import { Notice, PageTitle, StatCard } from "@/components/plant-ui"
import { api, errorMessage, peek } from "@/lib/api"
import { roleCan } from "@/lib/access"
import { cn } from "@/lib/utils"
import { useAuth } from "@/auth/AuthContext"

type LowStockItem = {
  kind: "product" | "raw_material"
  id: string
  name: string
  on_hand: string
  minimum: string
  product_type: string | null
}

type Dashboard = {
  role_name: string
  sales: { total_orders: number; pending_orders: number; total_sales?: string | null } | null
  production: {
    total_jobs: number
    completed_jobs: number
    jobs_in_progress: number
    pending_jobs: number
  } | null
  low_stock: number
  low_stock_items?: LowStockItem[]
  approvals: number
  unpaid_invoices: number
  unpaid_amount?: string | null
  late_jobs?: number
  open_problems?: number
  machines_down?: { name: string; operation_name: string }[]
  my_jobs: number
  incoming_shipments: number
  daily_work?: DailyWork
  purchase_tile?: PurchaseTile
  sales_tile?: SalesTile
  ready_stock?: ReadyPiece[]
  approval_names?: string[]
  incoming?: IncomingRow[]
  unpaid_split?: UnpaidSplit
  sales_split?: SalesSplit
}

type DailyWork = {
  jobs_in_progress: number
  good_quantity: string
  scrap_quantity: string
  staff_count: number
  products: string[]
  staff: string[]
}

type PurchaseTile = { suppliers: number; places: string[]; spend: string | null }
type SalesTile = { customers: number; places: string[]; profit: string | null; bundles: number }
type ReadyPiece = { name: string; on_hand: string; price: string | null; profit_each: string | null }
type IncomingRow = { supplier: string; status: string; amount: string | null; load: string; created_at: string }
type MoneySide = { count: number; amount: string | null; names: string[] }
type UnpaidSplit = { gst: MoneySide; non_gst: MoneySide }
type SalesSplit = { gst: string | null; non_gst: string | null }
type Period = "today" | "yesterday" | "week" | "days7" | "month" | "days30" | "year"

const RANGES: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "days7", label: "Last 7 days" },
  { id: "month", label: "This month" },
  { id: "days30", label: "Last 30 days" },
  { id: "year", label: "This year" },
]

function RangeMenu({
  period,
  open,
  onOpen,
  onPick,
}: {
  period: Period
  open: boolean
  onOpen: (open: boolean) => void
  onPick: (period: Period) => void
}) {
  return (
    <div className="relative" data-range="">
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)]"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
      >
        {RANGES.find((item) => item.id === period)?.label}
        <ChevronDown className="size-3.5 text-[var(--ink-soft)]" />
      </button>
      {open ? (
        <div className="pop-grow absolute right-0 z-40 mt-2 w-44 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                "flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium",
                period === item.id ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink)] hover:bg-[var(--hover)]",
              )}
              onClick={() => {
                onPick(item.id)
                onOpen(false)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const shown = useLocation().pathname === "/dashboard"
  const [data, setData] = useState<Dashboard | null>(() => peek<Dashboard>("/api/dashboard") ?? null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(() => peek<Dashboard>("/api/dashboard") === undefined)
  const [period, setPeriod] = useState<Period>("today")
  const [rangeOpen, setRangeOpen] = useState(false)
  const [dockRange, setDockRange] = useState(false)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const rangeAnchor = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stop = false
    api<Dashboard>(`/api/dashboard?period=${period}`)
      .then((row) => {
        if (!stop) setData(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
      .finally(() => {
        if (!stop) setLoading(false)
      })
    return () => {
      stop = true
    }
  }, [period])

  useEffect(() => {
    if (!shown) {
      setPeriod("today")
      setDockRange(false)
    }
  }, [shown])

  useEffect(() => {
    setHeaderSlot(document.getElementById("header-range"))
  }, [])

  useEffect(() => {
    if (!shown) return
    const pin = () => {
      const node = rangeAnchor.current
      if (!node) return
      setDockRange(node.getBoundingClientRect().top < 64)
    }
    pin()
    window.addEventListener("scroll", pin, { passive: true })
    return () => window.removeEventListener("scroll", pin)
  }, [shown])

  useEffect(() => {
    if (!rangeOpen) return
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest("[data-range]")) setRangeOpen(false)
    }
    document.addEventListener("pointerdown", close)
    return () => document.removeEventListener("pointerdown", close)
  }, [rangeOpen])

  const chart = data?.production
    ? [
        { name: "Pending", value: data.production.pending_jobs, color: "#e3b341" },
        { name: "Running", value: data.production.jobs_in_progress, color: "#6ca8ff" },
        { name: "Done", value: data.production.completed_jobs, color: "#57d188" },
      ]
    : []

  const money = roleCan(user?.role_name, "view_financials")

  return (
    <div className="space-y-6 animate-rise">
      <PageTitle
        title="Dashboard"
        hint="High-level operational overview of production stages, material flows, and billing."
        badge="Executive Overview"
        action={(
          <div ref={rangeAnchor} className="flex h-9 items-center justify-end">
            {dockRange ? null : (
              <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={setPeriod} />
            )}
          </div>
        )}
      />
      {dockRange && headerSlot ? createPortal(
        <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={setPeriod} />,
        headerSlot,
      ) : null}

      {error ? <Notice variant="error">{error}</Notice> : null}
      {loading ? <PageLoading label="Loading the dashboard" variant="stats" count={4} /> : null}

      {!loading ? (
      <>
      <DashboardTiles data={data} money={money} />

      <TradingCard money={roleCan(user?.role_name, "view_financials")} />

      {data ? (
        <div className="stagger-grid grid grid-cols-2 gap-4 sm:grid-cols-5">
          <HoldToOpen to="/purchases"><StatCard label="Incoming deliveries" value={data.incoming_shipments} /></HoldToOpen>
          <HoldToOpen to="/production"><StatCard label="Active jobs" value={data.production?.jobs_in_progress ?? 0} /></HoldToOpen>
          <HoldToOpen to="/production"><StatCard label="Completed jobs" value={data.production?.completed_jobs ?? 0} /></HoldToOpen>
          <HoldToOpen to="/sales"><StatCard label="Unpaid billings" value={data.unpaid_invoices} /></HoldToOpen>
          <HoldToOpen to="/sales"><StatCard label="Open sales" value={data.sales?.pending_orders ?? 0} /></HoldToOpen>
        </div>
      ) : null}

      {/* Asymmetrical 12-Column Analytics & Quick Access */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {chart.length > 0 ? (
            <Card className="overflow-hidden rounded-xl border-[var(--line)] bg-[var(--surface)] py-0">
              <CardHeader className="flex flex-col justify-between gap-3 border-b border-[var(--line)] p-5 sm:flex-row sm:items-center sm:p-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-[var(--scheme)] shrink-0" />
                    <CardTitle className="text-sm sm:text-base font-semibold text-[var(--ink)] tracking-tight truncate">
                      Production Stage Distribution
                    </CardTitle>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Real-time status of steel processing jobs
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium">
                  <span className="tone tone-amber inline-flex items-center gap-1.5 rounded-md px-2 py-0.5">
                    <span className="size-1.5 rounded-full bg-amber-300" />
                    Pending ({data?.production?.pending_jobs ?? 0})
                  </span>
                  <span className="tone tone-blue inline-flex items-center gap-1.5 rounded-md px-2 py-0.5">
                    <span className="size-1.5 rounded-full bg-blue-300" />
                    Running ({data?.production?.jobs_in_progress ?? 0})
                  </span>
                  <span className="tone tone-emerald inline-flex items-center gap-1.5 rounded-md px-2 py-0.5">
                    <span className="size-1.5 rounded-full bg-emerald-300" />
                    Done ({data?.production?.completed_jobs ?? 0})
                  </span>
                </div>
              </CardHeader>
              <CardContent className="p-5 sm:p-7">
                <div className="chart-wide h-52 sm:h-64 w-full">
                  {shown ? <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                    <BarChart data={chart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis
                        dataKey="name"
                        stroke="#71717a"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        stroke="#71717a"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--popover)",
                          color: "var(--popover-foreground)",
                          borderRadius: "10px",
                          border: "1px solid var(--line-strong)",
                          fontSize: "12px",
                          boxShadow: "none",
                        }}
                        cursor={{ fill: "rgba(129, 140, 248, 0.08)" }}
                      />
                      <Bar dataKey="value" radius={[8, 8, 0, 0]} animationDuration={650} animationEasing="ease-out">
                        {chart.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} fillOpacity={0.88} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer> : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Floor Quick Links (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="overflow-hidden rounded-xl border-[var(--line)] bg-[var(--surface)] py-0">
            <CardHeader className="border-b border-[var(--line)] p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-[var(--scheme)] shrink-0" />
                <CardTitle className="text-sm font-semibold text-[var(--ink)] tracking-tight">
                  Floor Quick Links
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 p-5 sm:p-6">
              <Link
                to="/production"
                className="group flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--hover)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="tone tone-blue grid size-9 place-items-center rounded-lg shrink-0">
                    <Factory className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink)] truncate">Start Production Job</p>
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">Lock bill of materials & run</p>
                  </div>
                </div>
                <ArrowRight className="size-4 text-[var(--ink-soft)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)] shrink-0 ml-2" />
              </Link>

              <Link
                to="/purchases"
                className="group flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--hover)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="tone tone-amber grid size-9 place-items-center rounded-lg shrink-0">
                    <Truck className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink)] truncate">Incoming Deliveries</p>
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">Verify vehicle plate & stock</p>
                  </div>
                </div>
                <ArrowRight className="size-4 text-[var(--ink-soft)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)] shrink-0 ml-2" />
              </Link>

              <Link
                to="/sales"
                className="group flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--hover)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="tone tone-emerald grid size-9 place-items-center rounded-lg shrink-0">
                    <Receipt className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink)] truncate">Sales & GST Invoices</p>
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">Dispatch & print invoices</p>
                  </div>
                </div>
                <ArrowRight className="size-4 text-[var(--ink-soft)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)] shrink-0 ml-2" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
      </>
      ) : null}
    </div>
  )
}

const ARRIVAL = ["initiated", "process", "in_delivery"]

function amount(value: string | number | null | undefined) {
  if (value == null || value === "") return "—"
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
}

function pieces(value: string | number | null | undefined) {
  if (value == null || value === "") return "—"
  return Number(value).toLocaleString("en-IN", { maximumFractionDigits: 3 })
}

function compact(value: string | number | null | undefined, money = false) {
  if (value == null || value === "") return "—"
  const amountValue = Number(value)
  if (!Number.isFinite(amountValue)) return "—"
  const sign = amountValue < 0 ? "-" : ""
  const absolute = Math.abs(amountValue)
  const prefix = money ? "₹" : ""
  const short = (unit: number) => {
    const scaled = absolute / unit
    const digits = scaled >= 10 ? 0 : 1
    return scaled.toFixed(digits).replace(/\.0$/, "")
  }
  if (absolute >= 1_00_00_000) return `${sign}${prefix}${short(1_00_00_000)}Cr`
  if (absolute >= 1_00_000) return `${sign}${prefix}${short(1_00_000)}Lk`
  if (absolute >= 1_000) return `${sign}${prefix}${short(1_000)}K`
  return `${sign}${prefix}${absolute.toLocaleString("en-IN", { maximumFractionDigits: money ? 0 : 3 })}`
}

function Tile({
  to,
  area,
  bare,
  children,
}: {
  to: string
  area: string
  bare?: boolean
  children: ReactNode
}) {
  return (
    <HoldToOpen
      to={to}
      className={cn(
        "dash-" + area,
        area === "low"
          ? "h-auto min-h-[280px] min-[720px]:h-full min-[720px]:min-h-0"
          : area === "ready" || area === "ship"
            ? "h-[168px] min-[720px]:h-full min-[720px]:min-h-0"
            : "h-[168px]",
      )}
    >
      {bare ? children : (
        <section className="interactive-card flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
          {children}
        </section>
      )}
    </HoldToOpen>
  )
}

function TileLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{children}</p>
}

function DashboardTiles({ data, money }: { data: Dashboard | null; money: boolean }) {
  const daily = data?.daily_work
  const purchase = data?.purchase_tile
  const sales = data?.sales_tile
  const ready = data?.ready_stock ?? []
  const unpaid = data?.unpaid_split
  const billed = data?.sales_split
  const [sortKey, setSortKey] = useState<"arrival" | "money" | "load">("arrival")
  const [sortDown, setSortDown] = useState(true)
  const [sortOpen, setSortOpen] = useState(false)
  const incoming = [...(data?.incoming ?? [])].sort((left, right) => {
    let delta = 0
    if (sortKey === "money") delta = Number(right.amount ?? 0) - Number(left.amount ?? 0)
    else if (sortKey === "load") delta = Number(right.load) - Number(left.load)
    else {
      const rank = (status: string) => {
        const index = ARRIVAL.indexOf(status)
        return index === -1 ? ARRIVAL.length : index
      }
      delta = rank(left.status) - rank(right.status)
      if (delta === 0) delta = left.created_at.localeCompare(right.created_at)
    }
    return sortDown ? delta : -delta
  })

  return (
    <div className="dash-tiles">
      <Tile to="/production" area="daily">
        <TileLabel>Daily work</TileLabel>
        <div className="mt-2 grid min-h-0 flex-1 grid-cols-3 gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--ink-soft)]">Being made</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{daily?.jobs_in_progress ?? 0}</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">{pieces(daily?.good_quantity)} good</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">{(daily?.products ?? []).join(", ") || "No output in this range"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--ink-soft)]">Scrap</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{pieces(daily?.scrap_quantity)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--ink-soft)]">Staff</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{daily?.staff_count ?? 0}</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">{(daily?.staff ?? []).join(", ") || "No one signed in"}</p>
          </div>
        </div>
      </Tile>

      <Tile to="/purchases" area="buy">
        <TileLabel>Purchase</TileLabel>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{purchase?.suppliers ?? 0}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">Suppliers</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[var(--ink-soft)]">Spend</p>
            <p className="mt-1"><span className="money-figure text-sm">{money ? amount(purchase?.spend) : "—"}</span></p>
          </div>
        </div>
        <p className="mt-auto shrink-0 truncate pt-2 text-[11px] text-[var(--ink-muted)]">{(purchase?.places ?? []).join(", ") || "No location in this range"}</p>
      </Tile>

      <Tile to="/sales" area="sell">
        <TileLabel>Sales</TileLabel>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{sales?.customers ?? 0}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">Clients</p>
          </div>
          <p className={cn("text-sm font-medium tabular-nums", !money ? "text-[var(--ink-muted)]" : Number(sales?.profit ?? 0) < 0 ? "money-down" : "money-up")}>
            {money ? amount(sales?.profit) : "—"}
          </p>
        </div>
        <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{sales?.bundles ?? 0} bundles</p>
        <p className="mt-auto shrink-0 truncate pt-2 text-[11px] text-[var(--ink-muted)]">{(sales?.places ?? []).join(", ") || "No location in this range"}</p>
      </Tile>

      <Tile to="/products" area="ready">
        <TileLabel>Ready stock</TileLabel>
        <table className="mt-2 h-full w-full table-fixed text-[11px]">
          <colgroup>
            <col className="w-4" />
            <col />
            <col className="w-10" />
            <col className="w-12" />
            <col className="w-12" />
          </colgroup>
          <thead>
            <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
              <th />
              <th className="pb-1 text-left font-medium">Product</th>
              <th className="pb-1 text-right font-medium">Qty</th>
              <th className="pb-1 text-right font-medium">Price</th>
              <th className="pb-1 text-right font-medium">Each</th>
            </tr>
          </thead>
          <tbody>
            {ready.length === 0 ? (
              <tr><td colSpan={5} className="py-2 text-[var(--ink-muted)]">Nothing on hand</td></tr>
            ) : ready.map((item, index) => (
              <tr key={item.name}>
                <td className="py-1.5"><RankMark place={index + 1} /></td>
                <td className="max-w-0 overflow-hidden py-1.5 pr-1 text-[var(--ink)]"><Marquee text={item.name} /></td>
                <td className="py-1.5 text-right tabular-nums text-[var(--ink-muted)]">{compact(item.on_hand)}</td>
                <td className="py-1.5 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(item.price, true) : "—"}</td>
                <td className="py-1.5 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(item.profit_each, true) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Tile>

      <Tile to="/trading" area="low" bare>
        <LowStockCard items={data?.low_stock_items ?? []} count={data?.low_stock ?? 0} />
      </Tile>

      <Tile to="/accountant/jobs" area="pending">
        <TileLabel>Pending approvals</TileLabel>
        <p className="mt-1 text-2xl font-medium tabular-nums text-[var(--ink)]">{data?.approvals ?? 0}</p>
        <ul className="mt-1 min-h-0 flex-1 overflow-y-auto">
          {(data?.approval_names ?? []).length === 0 ? <li className="text-[11px] text-[var(--ink-muted)]">Nothing waiting</li> : null}
          {(data?.approval_names ?? []).map((name, index) => (
            <li key={`${name}-${index}`} className="truncate text-[11px] text-[var(--ink)]">{name}</li>
          ))}
        </ul>
      </Tile>

      <Tile to="/sales" area="orders">
        <TileLabel>Open orders</TileLabel>
        <p className="mt-2 text-2xl font-medium tabular-nums text-[var(--ink)]">{data?.sales?.pending_orders ?? 0}</p>
        <p className="text-[11px] text-[var(--ink-muted)]">In dispatch pipeline</p>
      </Tile>

      <Tile to="/purchases" area="ship">
        <div className="flex items-center justify-between gap-2" data-ship-sort="">
          <TileLabel>Incoming shipments</TileLabel>
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium capitalize text-[var(--ink)] hover:bg-[var(--hover)]"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((open) => !open)}
            >
              {sortKey}
              <ChevronDown className="size-3 text-[var(--ink-soft)]" />
            </button>
            <button
              type="button"
              className="grid size-7 place-items-center rounded-md hover:bg-[var(--hover)]"
              aria-label={sortDown ? "Down" : "Up"}
              onClick={() => setSortDown((down) => !down)}
            >
              {sortDown
                ? <ArrowDown className="size-3.5 text-[var(--money-down)]" />
                : <ArrowUp className="size-3.5 text-[var(--money-up)]" />}
            </button>
            {sortOpen ? (
              <div className="pop-grow absolute right-0 top-8 z-30 w-28 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
                {(["arrival", "money", "load"] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className={cn(
                      "flex h-8 w-full items-center rounded-md px-2 text-left text-[11px] font-medium capitalize",
                      sortKey === choice ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink)] hover:bg-[var(--hover)]",
                    )}
                    onClick={() => {
                      setSortKey(choice)
                      setSortOpen(false)
                    }}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          <table className="h-full w-full table-fixed text-[11px]">
            <colgroup>
              <col />
              <col className="w-16" />
              <col className="w-12" />
              <col className="w-8" />
            </colgroup>
            <thead className="sticky top-0 bg-[var(--surface)]">
              <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                <th className="pb-1 text-left font-medium">Supplier</th>
                <th className="pb-1 text-left font-medium">Status</th>
                <th className="pb-1 text-right font-medium">Amount</th>
                <th className="pb-1 text-right font-medium">Load</th>
              </tr>
            </thead>
            <tbody>
              {incoming.length === 0 ? (
                <tr><td colSpan={4} className="py-2 text-[var(--ink-muted)]">Nothing on the way</td></tr>
              ) : incoming.map((row, index) => (
                <tr key={`${row.supplier}-${row.created_at}-${index}`}>
                  <td className="max-w-0 overflow-hidden py-0.5 pr-1 text-[var(--ink)]"><Marquee text={row.supplier} /></td>
                  <td className="truncate py-0.5 pr-1 capitalize text-[var(--ink-muted)]">{row.status.replaceAll("_", " ")}</td>
                  <td className="py-0.5 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(row.amount, true) : "—"}</td>
                  <td className="py-0.5 text-right tabular-nums text-[var(--ink-muted)]">{compact(row.load)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tile>

      <Tile to="/sales" area="unpaid">
        <Split
          title="Unpaid invoices"
          leftLabel="GST"
          rightLabel="Non-GST"
          left={unpaid?.gst}
          right={unpaid?.non_gst}
          money={money}
        />
      </Tile>

      <Tile to="/sales" area="billed">
        <TileLabel>Total sales</TileLabel>
        <div className="mt-2 grid min-h-0 flex-1 grid-cols-2">
          <div className="min-w-0 pr-4">
            <p className="text-[11px] text-[var(--ink-soft)]">GST</p>
            <p className="mt-2"><span className="money-figure text-lg">{money ? amount(billed?.gst) : "—"}</span></p>
          </div>
          <div className="min-w-0 border-l border-[var(--line)] pl-4">
            <p className="text-[11px] text-[var(--ink-soft)]">Non-GST</p>
            <p className="mt-2"><span className="money-figure text-lg">{money ? amount(billed?.non_gst) : "—"}</span></p>
          </div>
        </div>
      </Tile>
    </div>
  )
}

function Split({
  title,
  leftLabel,
  rightLabel,
  left,
  right,
  money,
}: {
  title: string
  leftLabel: string
  rightLabel: string
  left?: MoneySide
  right?: MoneySide
  money: boolean
}) {
  return (
    <>
      <TileLabel>{title}</TileLabel>
      <div className="mt-2 grid min-h-0 flex-1 grid-cols-2">
        <Side label={leftLabel} side={left} money={money} />
        <div className="min-w-0 border-l border-[var(--line)] pl-4">
          <Side label={rightLabel} side={right} money={money} />
        </div>
      </div>
    </>
  )
}

function Side({ label, side, money }: { label: string; side?: MoneySide; money: boolean }) {
  return (
    <div className="min-w-0 pr-4">
      <p className="text-[11px] text-[var(--ink-soft)]">{label}</p>
      <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{side?.count ?? 0}</p>
      <p className="mt-1"><span className="money-figure text-sm">{money ? amount(side?.amount) : "—"}</span></p>
      <p className="mt-1 truncate text-[11px] text-[var(--ink-muted)]">{(side?.names ?? []).join(", ") || "None"}</p>
    </div>
  )
}

const RANK = ["#d4af37", "#c5c8ce", "#b87333"]

function RankMark({ place }: { place: number }) {
  const medal = RANK[place - 1]
  return (
    <span
      className="inline-block size-2 rounded-full"
      style={{ background: medal ?? "var(--ink-soft)" }}
      aria-hidden
    />
  )
}

function Marquee({ text }: { text: string }) {
  const outer = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)

  useEffect(() => {
    const box = outer.current
    const label = inner.current
    if (!box || !label) return
    const measure = () => {
      const overflow = label.scrollWidth - box.clientWidth
      setShift(overflow > 8 ? Math.ceil(overflow) : 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    void document.fonts?.ready.then(measure)
    return () => observer.disconnect()
  }, [text])

  useEffect(() => {
    const label = inner.current
    if (!label || shift <= 0) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let alive = true
    let timer = 0
    const travel = (shift / 18) * 1000
    const again = () => {
      timer = window.setTimeout(() => {
        if (!alive) return
        const anim = label.animate(
          [{ transform: "translateX(0)" }, { transform: `translateX(-${shift}px)` }],
          { duration: travel, easing: "linear", fill: "none" },
        )
        anim.onfinish = () => {
          if (alive) again()
        }
      }, 1000)
    }
    again()
    return () => {
      alive = false
      window.clearTimeout(timer)
      label.getAnimations().forEach((anim) => anim.cancel())
    }
  }, [shift])

  return (
    <span ref={outer} className="block w-full min-w-0 overflow-hidden">
      <span ref={inner} className="inline-block whitespace-nowrap">{text}</span>
    </span>
  )
}

function LowStockCard({ items, count }: { items: LowStockItem[]; count: number }) {
  const short = count > 0
  return (
    <div className="interactive-card flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Low stock</p>
        <div className="flex items-center gap-2">
          <span className="text-lg font-medium tabular-nums text-[var(--ink)]">{count}</span>
          <AlertTriangle className="size-3.5 text-[var(--ink-muted)]" />
        </div>
      </div>
      {short ? (
        <ul className="mt-3 flex min-h-0 flex-1 flex-col justify-evenly gap-3">
          {items.map((item) => {
            const make = item.kind === "product" && item.product_type !== "purchased"
            const buy = item.kind === "raw_material" || item.product_type === "purchased" || item.product_type === "both"
            return (
              <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--ink)]">{item.name}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {item.kind === "raw_material" ? "Raw material" : "Product"} · {item.on_hand} on hand, minimum {item.minimum}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {buy ? (
                    <Link
                      to={`/purchases?draft=${item.kind === "raw_material" ? "material" : "product"}&item=${item.id}`}
                      className="rounded-md border border-[var(--line-strong)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
                    >
                      Purchase order
                    </Link>
                  ) : null}
                  {make ? (
                    <Link
                      to={`/production?product=${item.id}`}
                      className="rounded-md bg-[var(--scheme)] px-2.5 py-1 text-[11px] font-medium text-[var(--scheme-fg)] hover:bg-[var(--scheme-hover)]"
                    >
                      Production job
                    </Link>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function TradingCard({ money }: { money: boolean }) {
  const [summary, setSummary] = useState<{
    revenue: string | null
    cost: string | null
    profit: string | null
    margin_pct: string | null
    incoming_orders: number
    incoming_qty: string
  } | null>(null)
  useEffect(() => {
    api<NonNullable<typeof summary>>("/api/trading/summary?period=month").then(setSummary).catch(() => {})
  }, [])
  if (!summary) return null
  const profit = summary.profit == null ? null : Number(summary.profit)
  const figure = (value: string | null) => (value == null ? "—" : `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`)
  return (
    <Link to="/trading" className="interactive-card block rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
      <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-soft)]">Trading</p>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-[var(--ink-muted)]">Revenue</p>
          <p className="money-figure mt-1 text-xl">{money ? figure(summary.revenue) : "—"}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--ink-muted)]">Cost</p>
          <p className="money-figure mt-1 text-xl">{money ? figure(summary.cost) : "—"}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--ink-muted)]">Profit / loss</p>
          <p className={cn("mt-1 text-xl font-semibold tabular-nums", profit != null && profit < 0 ? "money-down" : "money-figure")}>{money ? figure(summary.profit) : "—"}</p>
        </div>
        <div>
          <p className="text-xs text-[var(--ink-muted)]">Incoming traded deliveries</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--ink)]">{summary.incoming_orders}</p>
        </div>
      </div>
    </Link>
  )
}
