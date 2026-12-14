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

import { BentoBlock, BentoSkeletonGrid, BlockLabel, BlurIconSwap } from "@/components/ui/motion"
import { Skeleton } from "@/components/ui/skeleton"
import { Notice, PageTitle } from "@/components/plant-ui"
import { api, errorMessage, peek } from "@/lib/api"
import { cn } from "@/lib/utils"
import { roleCan } from "@/lib/access"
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
type ReadyPiece = {
  name: string
  on_hand: string
  available?: string
  price: string | null
  profit_each: string | null
}
type StockSort = "qty" | "price" | "each"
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

const DASH_SKELETON: ("1x1" | "1x2" | "2x1")[] = [
  "1x2",
  "2x1",
  "1x1",
  "1x1",
  "2x1",
  "1x1",
  "2x1",
  "1x1",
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
        className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--hover)]"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
      >
        {RANGES.find((item) => item.id === period)?.label}
        <ChevronDown className={cn("size-3.5 text-[var(--ink-soft)] transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="pop-grow absolute right-0 z-40 mt-2 w-44 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                "flex h-9 w-full items-center rounded-md px-2.5 text-left text-xs font-medium",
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
  const [period, setPeriod] = useState<Period>("today")
  const [stockSort, setStockSort] = useState<StockSort>("qty")
  const [data, setData] = useState<Dashboard | null>(() => peek<Dashboard>("/api/dashboard?period=today&stock_sort=qty") ?? peek<Dashboard>("/api/dashboard?period=today") ?? peek<Dashboard>("/api/dashboard") ?? null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(() => peek<Dashboard>("/api/dashboard?period=today&stock_sort=qty") === undefined && peek<Dashboard>("/api/dashboard?period=today") === undefined && peek<Dashboard>("/api/dashboard") === undefined)
  const [refreshing, setRefreshing] = useState(false)
  const [rangeOpen, setRangeOpen] = useState(false)
  const [dockRange, setDockRange] = useState(false)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const rangeAnchor = useRef<HTMLDivElement>(null)

  function pickStockSort(next: StockSort) {
    setStockSort(next)
    const cached = peek<Dashboard>(`/api/dashboard?period=${period}&stock_sort=${next}`)
    if (cached) {
      setData(cached)
      setRefreshing(false)
    } else if (data) {
      setRefreshing(true)
    }
  }

  function pickPeriod(next: Period) {
    setPeriod(next)
    const cached = peek<Dashboard>(`/api/dashboard?period=${next}&stock_sort=${stockSort}`)
    if (cached) {
      setData(cached)
      setLoading(false)
      setRefreshing(false)
    } else if (data) {
      setRefreshing(true)
    }
  }

  useEffect(() => {
    let stop = false
    api<Dashboard>(`/api/dashboard?period=${period}&stock_sort=${stockSort}`)
      .then((row) => {
        if (!stop) setData(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
      .finally(() => {
        if (!stop) {
          setLoading(false)
          setRefreshing(false)
        }
      })
    return () => {
      stop = true
    }
  }, [period, stockSort])

  useEffect(() => {
    if (!shown) return
    const pin = () => {
      const node = rangeAnchor.current
      if (!node) return
      const shouldDock = node.getBoundingClientRect().top < 64
      setDockRange(shouldDock)
      if (shouldDock) {
        const slot = document.getElementById("header-range")
        if (slot) setHeaderSlot(slot)
      }
    }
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
        { name: "Running", value: data.production.jobs_in_progress, color: "var(--scheme)" },
        { name: "Done", value: data.production.completed_jobs, color: "var(--money-up)" },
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
          <div className="flex items-center gap-2.5">
            {refreshing ? (
              <span className="text-[11px] font-medium text-[var(--ink-soft)] animate-fade-in">Updating…</span>
            ) : null}
            <div ref={rangeAnchor} className="flex h-10 items-center justify-end">
              {dockRange && shown ? null : (
                <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={pickPeriod} />
              )}
            </div>
          </div>
        )}
      />
      {shown && dockRange && headerSlot ? createPortal(
        <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={pickPeriod} />,
        headerSlot,
      ) : null}

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading ? (
        <BentoSkeletonGrid blocks={DASH_SKELETON} label="Loading the dashboard" />
      ) : (
        <div className={cn("bento-grid transition-opacity duration-200", refreshing && "opacity-75")}>
          {/* Row 1–2: Daily Work (1x2) + Ready Stock (2x1) + Purchase (1x1) + Sales (1x1) */}
          <DashboardTiles data={data} money={money} period={period} stockSort={stockSort} onStockSort={pickStockSort} />

          {/* Row 5–6 alongside Total sales & Unpaid invoices: Production Stage Distribution (2x1 vertical) */}
          <BentoBlock size="2x1" interactive={false} className="justify-between">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BlockLabel>Production stages</BlockLabel>
                </div>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">Real-time job distribution</p>
              </div>
              <Link
                to="/production"
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--scheme)]/40 hover:text-[var(--scheme)]"
              >
                Floor
                <ArrowRight className="size-3" />
              </Link>
            </div>

            <div className="mask-reveal mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-medium">
              <span className="tone tone-amber inline-flex items-center gap-1 rounded-md px-2 py-0.5">
                Pending ({data?.production?.pending_jobs ?? 0})
              </span>
              <span className="tone tone-blue inline-flex items-center gap-1 rounded-md px-2 py-0.5">
                Running ({data?.production?.jobs_in_progress ?? 0})
              </span>
              <span className="tone tone-emerald inline-flex items-center gap-1 rounded-md px-2 py-0.5">
                Done ({data?.production?.completed_jobs ?? 0})
              </span>
            </div>

            <div className="mt-2 min-h-0 flex-1 w-full">
              {chart.length > 0 && shown ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                  <BarChart data={chart} margin={{ top: 10, right: 6, left: -24, bottom: 0 }}>
                    <XAxis
                      dataKey="name"
                      stroke="var(--ink-soft)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      stroke="var(--ink-soft)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--surface-3)",
                        color: "var(--ink)",
                        borderRadius: "8px",
                        border: "1px solid var(--line-strong)",
                        fontSize: "12px",
                        boxShadow: "none",
                      }}
                      cursor={{ fill: "rgba(94, 106, 210, 0.08)" }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} animationDuration={520} animationEasing="ease-out">
                      {chart.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} fillOpacity={0.9} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-[var(--ink-soft)]">
                  No production stage summary
                </div>
              )}
            </div>
          </BentoBlock>

          {/* Row 6 Left: Unpaid invoices (1x2 horizontal) */}
          <BentoBlock size="1x2" to="/sales" reveal>
            <Split
              title="Unpaid invoices"
              leftLabel="GST"
              rightLabel="Non-GST"
              left={data?.unpaid_split?.gst}
              right={data?.unpaid_split?.non_gst}
              money={money}
            />
          </BentoBlock>

          {/* Row 7 Left: Trading (1x2 horizontal, with matched skeleton) */}
          <TradingBlock money={money} />

          {/* Row 7 Right: Floor Quick Links (1x1 horizontal block) */}
          <BentoBlock size="1x1" interactive={false} className="p-4">
            <BlockLabel className="mb-2">Quick links</BlockLabel>
            <div className="grid min-h-0 flex-1 grid-rows-3 gap-1.5">
              <QuickRow to="/production" icon={<Factory className="size-3.5" />} tone="tone-blue" label="Start Production Job" />
              <QuickRow to="/purchases" icon={<Truck className="size-3.5" />} tone="tone-amber" label="Incoming Deliveries" />
              <QuickRow to="/sales" icon={<Receipt className="size-3.5" />} tone="tone-emerald" label="Sales & GST Invoices" />
            </div>
          </BentoBlock>
        </div>
      )}
    </div>
  )
}

function QuickRow({
  to,
  icon,
  tone,
  label,
}: {
  to: string
  icon: ReactNode
  tone: string
  label: string
}) {
  return (
    <Link
      to={to}
      className="group flex min-h-9 items-center justify-between rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--scheme)]/40 hover:bg-[var(--hover)]"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn("tone grid size-6 shrink-0 place-items-center rounded-md", tone)}>{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <ArrowRight className="size-3.5 shrink-0 text-[var(--ink-soft)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
    </Link>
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

function SortHead({ label, active, onPick }: { label: string; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      className={active ? "font-medium text-[var(--scheme)]" : "font-medium text-[var(--ink-soft)]"}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onPick()
      }}
    >
      {label}
    </button>
  )
}

function DashboardTiles({
  data,
  money,
  period,
  stockSort,
  onStockSort,
}: {
  data: Dashboard | null
  money: boolean
  period: Period
  stockSort: StockSort
  onStockSort: (sort: StockSort) => void
}) {
  const daily = data?.daily_work
  const purchase = data?.purchase_tile
  const sales = data?.sales_tile
  const ready = data?.ready_stock ?? []
  const billed = data?.sales_split
  const [sortKey, setSortKey] = useState<"arrival" | "money" | "load">("arrival")
  const [sortDown, setSortDown] = useState(true)
  const [sortOpen, setSortOpen] = useState(false)

  useEffect(() => {
    if (!sortOpen) return
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest("[data-ship-sort]")) setSortOpen(false)
    }
    document.addEventListener("pointerdown", close)
    return () => document.removeEventListener("pointerdown", close)
  }, [sortOpen])

  const incoming = [...(data?.incoming ?? [])].sort((left, right) => {
    let delta: number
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
    <>
      {/* Row 1 Left: Daily work (1x2 horizontal) */}
      <BentoBlock size="1x2" to="/production" reveal key={`daily-${period}`}>
        <div className="flex items-center justify-between gap-2">
          <BlockLabel>Daily work</BlockLabel>
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">
            {data?.production?.completed_jobs ?? 0} completed
          </span>
        </div>
        <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-3 gap-4">
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--ink-soft)]">Being made</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{daily?.jobs_in_progress ?? 0}</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">{pieces(daily?.good_quantity)} good</p>
            <p className="truncate text-[11px] text-[var(--ink-soft)]" title={(daily?.products ?? []).join(", ")}>
              {(daily?.products ?? []).join(", ") || "No output in range"}
            </p>
          </div>
          <div className="min-w-0 border-l border-[var(--line)] pl-4">
            <p className="text-[11px] text-[var(--ink-soft)]">Scrap</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{pieces(daily?.scrap_quantity)}</p>
            <p className="mt-1 text-[11px] text-[var(--ink-soft)]">
              {data?.open_problems ? `${data.open_problems} open issues` : "No active blockers"}
            </p>
          </div>
          <div className="min-w-0 border-l border-[var(--line)] pl-4">
            <p className="text-[11px] text-[var(--ink-soft)]">Staff</p>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{daily?.staff_count ?? 0}</p>
            <p className="truncate text-[11px] text-[var(--ink-muted)]" title={(daily?.staff ?? []).join(", ")}>
              {(daily?.staff ?? []).join(", ") || "No one signed in"}
            </p>
          </div>
        </div>
      </BentoBlock>

      {/* Row 1–2 Right: Ready stock (2x1 vertical) */}
      <BentoBlock size="2x1" to="/products" reveal>
        <div className="flex items-center justify-between gap-2">
          <BlockLabel>Ready stock</BlockLabel>
          <span className="text-[11px] text-[var(--ink-soft)]">{ready.length} items</span>
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto custom-scroll">
          <table className="w-full table-fixed text-[11px]">
            <colgroup>
              <col className="w-4" />
              <col />
              <col className="w-11" />
              <col className="w-13" />
              <col className="w-12" />
            </colgroup>
            <thead className="sticky top-0 bg-[var(--surface)]">
              <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                <th />
                <th className="pb-1.5 text-left font-medium">Product</th>
                <th className="pb-1.5 text-right font-medium">
                  <SortHead label="Qty" active={stockSort === "qty"} onPick={() => onStockSort("qty")} />
                </th>
                <th className="pb-1.5 text-right font-medium">
                  {money ? <SortHead label="Price" active={stockSort === "price"} onPick={() => onStockSort("price")} /> : "Price"}
                </th>
                <th className="pb-1.5 text-right font-medium">
                  {money ? <SortHead label="Each" active={stockSort === "each"} onPick={() => onStockSort("each")} /> : "Each"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {ready.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-[var(--ink-muted)]">Nothing on hand</td></tr>
              ) : ready.map((item, index) => (
                <tr key={item.name}>
                  <td className="py-2"><RankMark place={index + 1} /></td>
                  <td className="truncate py-2 pr-1 text-[var(--ink)]" title={item.name}>{item.name}</td>
                  <td className="py-2 text-right tabular-nums text-[var(--ink-muted)]">{compact(item.available ?? item.on_hand)}</td>
                  <td className="py-2 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(item.price, true) : "—"}</td>
                  <td className="py-2 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(item.profit_each, true) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </BentoBlock>

      {/* Row 2 Col 1: Purchase (1x1 horizontal) */}
      <BentoBlock size="1x1" to="/purchases" reveal>
        <BlockLabel>Purchase</BlockLabel>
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
        <p className="mt-auto shrink-0 truncate pt-2 text-[11px] text-[var(--ink-muted)]" title={(purchase?.places ?? []).join(", ")}>
          {(purchase?.places ?? []).join(", ") || "No location in this range"}
        </p>
      </BentoBlock>

      {/* Row 2 Col 2: Sales (1x1 horizontal) */}
      <BentoBlock size="1x1" to="/sales" reveal>
        <BlockLabel>Sales</BlockLabel>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{sales?.customers ?? 0}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">Clients · {sales?.bundles ?? 0} bundles</p>
          </div>
          <p className={cn("text-sm font-medium tabular-nums", !money ? "text-[var(--ink-muted)]" : Number(sales?.profit ?? 0) < 0 ? "money-down" : "money-up")}>
            {money ? amount(sales?.profit) : "—"}
          </p>
        </div>
        <p className="mt-auto shrink-0 truncate pt-2 text-[11px] text-[var(--ink-muted)]" title={(sales?.places ?? []).join(", ")}>
          {(sales?.places ?? []).join(", ") || "No location in this range"}
        </p>
      </BentoBlock>

      {/* Row 3–4 Col 1: Low stock (2x1 vertical, stretched link + z-10 accessible action buttons) */}
      <BentoBlock size="2x1" interactive reveal>
        <LowStockBody items={data?.low_stock_items ?? []} count={data?.low_stock ?? 0} />
      </BentoBlock>

      {/* Row 3 Col 2: Pending approvals (1x1 horizontal) */}
      <BentoBlock size="1x1" to="/accountant/jobs" reveal>
        <div className="flex items-center justify-between gap-2">
          <BlockLabel>Pending approvals</BlockLabel>
          <span className="text-lg font-medium tabular-nums text-[var(--ink)]">{data?.approvals ?? 0}</span>
        </div>
        <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto custom-scroll">
          {(data?.approval_names ?? []).length === 0 ? (
            <li className="text-xs text-[var(--ink-soft)]">Nothing waiting</li>
          ) : (
            (data?.approval_names ?? []).map((name, index) => (
              <li key={`${name}-${index}`} className="truncate text-xs text-[var(--ink)]">{name}</li>
            ))
          )}
        </ul>
      </BentoBlock>

      {/* Row 3–4 Col 3: Incoming shipments (2x1 vertical, stretched link + isolated sort controls) */}
      <BentoBlock size="2x1" interactive reveal>
        <div className="flex items-center justify-between gap-2" data-ship-sort="">
          <Link to="/purchases" className="after:absolute after:inset-0 after:z-0 focus:outline-none">
            <BlockLabel>Incoming shipments ({data?.incoming_shipments ?? incoming.length})</BlockLabel>
          </Link>
          <div className="relative z-10 flex items-center gap-1">
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 text-[11px] font-medium capitalize text-[var(--ink)] hover:bg-[var(--hover)]"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((open) => !open)}
            >
              {sortKey}
              <ChevronDown className="size-3 text-[var(--ink-soft)]" />
            </button>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface-2)] hover:bg-[var(--hover)]"
              aria-label={sortDown ? "Sort descending" : "Sort ascending"}
              onClick={() => setSortDown((down) => !down)}
            >
              <BlurIconSwap swapKey={sortDown ? "down" : "up"}>
                {sortDown
                  ? <ArrowDown className="size-3.5 text-[var(--money-down)]" />
                  : <ArrowUp className="size-3.5 text-[var(--money-up)]" />}
              </BlurIconSwap>
            </button>
            {sortOpen ? (
              <div className="pop-grow absolute right-0 top-9 z-30 w-28 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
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
        <div className="relative z-0 mt-2 min-h-0 flex-1 overflow-y-auto custom-scroll">
          <table className="w-full table-fixed text-[11px]">
            <colgroup>
              <col />
              <col className="w-16" />
              <col className="w-13" />
              <col className="w-9" />
            </colgroup>
            <thead className="sticky top-0 bg-[var(--surface)]">
              <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                <th className="pb-1.5 text-left font-medium">Supplier</th>
                <th className="pb-1.5 text-left font-medium">Status</th>
                <th className="pb-1.5 text-right font-medium">Amount</th>
                <th className="pb-1.5 text-right font-medium">Load</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {incoming.length === 0 ? (
                <tr><td colSpan={4} className="py-4 text-[var(--ink-muted)]">Nothing on the way</td></tr>
              ) : incoming.map((row, index) => (
                <tr key={`${row.supplier}-${row.created_at}-${index}`}>
                  <td className="truncate py-1.5 pr-1 text-[var(--ink)]" title={row.supplier}>{row.supplier}</td>
                  <td className="truncate py-1.5 pr-1 capitalize text-[var(--ink-muted)]">{row.status.replaceAll("_", " ")}</td>
                  <td className="py-1.5 text-right tabular-nums text-[var(--ink-muted)]">{money ? compact(row.amount, true) : "—"}</td>
                  <td className="py-1.5 text-right tabular-nums text-[var(--ink-muted)]">{compact(row.load)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </BentoBlock>

      {/* Row 4 Col 2: Open orders (1x1 horizontal) */}
      <BentoBlock size="1x1" to="/sales" reveal>
        <BlockLabel>Open orders</BlockLabel>
        <p className="mt-2 text-2xl font-medium tabular-nums text-[var(--ink)]">{data?.sales?.pending_orders ?? 0}</p>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">In dispatch pipeline</p>
        <p className="mt-auto text-[11px] text-[var(--ink-soft)]">
          {data?.late_jobs ? `${data.late_jobs} past due job${data.late_jobs === 1 ? "" : "s"}` : "Schedule on track"}
        </p>
      </BentoBlock>

      {/* Row 5 Col 1–2: Total sales (1x2 horizontal) */}
      <BentoBlock size="1x2" to="/sales" reveal>
        <BlockLabel>Total sales</BlockLabel>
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
      </BentoBlock>
    </>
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
      <BlockLabel>{title}</BlockLabel>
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
      <p className="text-xl font-medium tabular-nums text-[var(--ink)]">{side?.count ?? 0}</p>
      <p className="mt-1"><span className="money-figure text-sm">{money ? amount(side?.amount) : "—"}</span></p>
      <p className="mt-1 truncate text-[11px] text-[var(--ink-muted)]" title={(side?.names ?? []).join(", ")}>
        {(side?.names ?? []).join(", ") || "None"}
      </p>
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

function LowStockBody({ items, count }: { items: LowStockItem[]; count: number }) {
  const short = count > 0
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link to="/trading" className="after:absolute after:inset-0 after:z-0 focus:outline-none">
          <BlockLabel>Low stock</BlockLabel>
        </Link>
        <div className="relative z-10 flex items-center gap-2 pointer-events-none">
          <span className="text-lg font-medium tabular-nums text-[var(--ink)]">{count}</span>
          <AlertTriangle className="size-3.5 text-[var(--ink-muted)]" />
        </div>
      </div>
      {short ? (
        <ul className="relative z-10 mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto custom-scroll pr-1">
          {items.map((item) => {
            const make = item.kind === "product" && item.product_type !== "purchased"
            const buy = item.kind === "raw_material" || item.product_type === "purchased" || item.product_type === "both"
            return (
              <li key={`${item.kind}-${item.id}`} className="flex flex-col gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)]/70 p-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[var(--ink)]" title={item.name}>{item.name}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {item.kind === "raw_material" ? "Raw material" : "Product"} · {item.on_hand} / min {item.minimum}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {buy ? (
                    <Link
                      to={`/purchases?draft=${item.kind === "raw_material" ? "material" : "product"}&item=${item.id}`}
                      className="inline-flex h-8 items-center rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
                    >
                      Purchase order
                    </Link>
                  ) : null}
                  {make ? (
                    <Link
                      to={`/production?product=${item.id}`}
                      className="inline-flex h-8 items-center rounded-md bg-[var(--scheme)] px-2.5 text-[11px] font-medium text-[var(--scheme-fg)] hover:bg-[var(--scheme-hover)]"
                    >
                      Production job
                    </Link>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-[var(--ink-soft)]">All stock above minimum threshold.</p>
      )}
    </>
  )
}

type TradingSummary = {
  revenue: string | null
  cost: string | null
  profit: string | null
  margin_pct: string | null
  incoming_orders: number
  incoming_qty: string
}

function TradingBlock({ money }: { money: boolean }) {
  const [summary, setSummary] = useState<TradingSummary | null>(() => peek<TradingSummary>("/api/trading/summary?period=month") ?? null)
  const [loading, setLoading] = useState(() => peek<TradingSummary>("/api/trading/summary?period=month") === undefined)

  useEffect(() => {
    let stop = false
    api<TradingSummary>("/api/trading/summary?period=month")
      .then((row) => {
        if (!stop) setSummary(row)
      })
      .catch(() => {})
      .finally(() => {
        if (!stop) setLoading(false)
      })
    return () => {
      stop = true
    }
  }, [])

  if (loading && !summary) {
    return (
      <BentoBlock size="1x2" interactive={false}>
        <BlockLabel>Trading (this month)</BlockLabel>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-20" />
        </div>
      </BentoBlock>
    )
  }

  const profit = summary?.profit == null ? null : Number(summary.profit)
  const figure = (value: string | null | undefined) => (value == null ? "—" : `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`)

  return (
    <BentoBlock size="1x2" to="/products?view=bought" reveal>
      <BlockLabel>Trading (this month)</BlockLabel>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-[11px] text-[var(--ink-muted)]">Revenue</p>
          <p className="mt-1"><span className="money-figure text-base">{money ? figure(summary?.revenue) : "—"}</span></p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--ink-muted)]">Cost</p>
          <p className="mt-1"><span className="money-figure text-base">{money ? figure(summary?.cost) : "—"}</span></p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--ink-muted)]">Profit / loss</p>
          <p className={cn("mt-1 text-base font-medium tabular-nums", profit != null && profit < 0 ? "money-down" : "money-figure")}>
            {money ? figure(summary?.profit) : "—"}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--ink-muted)]">Incoming traded</p>
          <p className="mt-1 text-lg font-medium tabular-nums text-[var(--ink)]">{summary?.incoming_orders ?? 0}</p>
        </div>
      </div>
    </BentoBlock>
  )
}
