import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  Factory,
  Package,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wrench,
} from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageLoading } from "@/components/PlantLoader"
import { HoldToOpen } from "@/components/HoldToOpen"
import { Notice, PageTitle, StatCard } from "@/components/plant-ui"
import { api, errorMessage, peek } from "@/lib/api"
import { isDemo } from "@/lib/demo"
import { roleCan } from "@/lib/access"
import { departmentLabel } from "@/lib/labels"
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

type SyncState = "connecting" | "realtime" | "offline" | "server" | "demo"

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
}

export function DashboardPage() {
  const { user } = useAuth()
  const shown = useLocation().pathname === "/dashboard"
  const [data, setData] = useState<Dashboard | null>(() => peek<Dashboard>("/api/dashboard") ?? null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(() => peek<Dashboard>("/api/dashboard") === undefined)
  const [sync, setSync] = useState<SyncState>("connecting")

  useEffect(() => {
    api<Dashboard>("/api/dashboard")
      .then(setData)
      .catch((caught) => setError(errorMessage(caught)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (isDemo()) {
      setSync("demo")
      return
    }
    let stop = false
    async function probe() {
      try {
        const response = await fetch("/api/health/live", { credentials: "include" })
        if (stop) return
        setSync(response.ok ? "realtime" : "server")
      } catch {
        if (!stop) setSync("offline")
      }
    }
    void probe()
    const timer = window.setInterval(() => void probe(), 30_000)
    return () => {
      stop = true
      window.clearInterval(timer)
    }
  }, [])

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
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 text-xs text-[var(--ink-soft)]">
        <div className="flex items-center gap-3">
          <SyncBadge state={sync} />
        </div>
        <div className="flex items-center gap-2">
          <span className="tone tone-emerald inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--money-up)] opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-[var(--money-up)]" />
            </span>
            Live plant sync
          </span>
        </div>
      </div>

      <PageTitle
        title="Dashboard"
        hint="High-level operational overview of production stages, material flows, and billing."
        badge="Executive Overview"
        action={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Link
              to="/production"
              className="flex-1 sm:flex-initial inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--scheme)] px-3.5 text-xs font-semibold text-[var(--scheme-fg)] transition-colors hover:bg-[var(--scheme-hover)]"
            >
              <Factory className="size-3.5 sm:size-4 shrink-0" />
              <span className="truncate">Production</span>
            </Link>
            <Link
              to="/materials"
              className="flex-1 sm:flex-initial inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--hover)]"
            >
              <Boxes className="size-3.5 sm:size-4 shrink-0" />
              <span className="truncate">Raw Stock</span>
            </Link>
            <Link
              to="/products"
              className="flex-1 sm:flex-initial inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--hover)]"
            >
              <Package className="size-3.5 sm:size-4 shrink-0" />
              <span className="truncate">Product Stock</span>
            </Link>
          </div>
        }
      />

      {error ? <Notice variant="error">{error}</Notice> : null}
      {loading ? <PageLoading label="Loading the dashboard" variant="stats" count={4} /> : null}

      {!loading ? (
      <>
      {/* Asymmetrical 12-column Executive Overview Grid */}
      <div className="stagger-grid grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Deliveries & Floor Operations (7 cols) */}
        <HoldToOpen to="/production" className="lg:col-span-7">
        <section className="interactive-card rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-7 overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="size-2 rounded-full bg-[var(--scheme)] shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-[var(--ink)] tracking-tight truncate">
                Deliveries & Floor Operations
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Late jobs</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.late_jobs ?? 0}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Open problems</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.open_problems ?? 0}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Low stock</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.low_stock ?? 0}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Unpaid</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {money && data?.unpaid_amount != null
                  ? `₹${Number(data.unpaid_amount).toLocaleString("en-IN")}`
                  : data?.unpaid_invoices ?? 0}
              </p>
            </div>
          </div>
          {(data?.machines_down ?? []).length > 0 ? (
            <p className="mt-4 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              Down: {(data?.machines_down ?? []).map((machine) => `${machine.name} (${departmentLabel(machine.operation_name)})`).join(", ")}
            </p>
          ) : null}
        </section>
        </HoldToOpen>

        {/* Billing & Orders Summary (5 cols) */}
        <HoldToOpen to="/sales" className="lg:col-span-5">
        <section className="interactive-card rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-7 overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="size-2 rounded-full bg-[var(--scheme)] shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-[var(--ink)] tracking-tight truncate">
                Billing & Orders Summary
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:gap-5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Orders</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.sales?.total_orders ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ink-soft)] truncate">Gross</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Open</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.sales?.pending_orders ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ink-soft)] truncate">Pending</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-soft)] truncate">Unpaid</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink)] truncate">
                {data?.unpaid_invoices ?? 0}
              </p>
              <Link to="/sales" className="mt-1 inline-block text-[11px] font-medium text-[var(--money-down)] hover:underline">
                Review
              </Link>
            </div>
          </div>
        </section>
        </HoldToOpen>
      </div>

      {/* KPI Stat Cards Grid */}
      <div className="stagger-grid grid w-full grid-cols-2 gap-4 lg:grid-cols-4">
        <HoldToOpen to="/production">
          <StatCard
            label="My Open Stages"
            value={data?.my_jobs ?? "–"}
            icon={Wrench}
            hint="Assigned to your role"
          />
        </HoldToOpen>
        <HoldToOpen to="/trading" className={ (data?.low_stock ?? 0) > 0 ? "col-span-2" : undefined }>
          <LowStockCard items={data?.low_stock_items ?? []} count={data?.low_stock ?? 0} />
        </HoldToOpen>
        <HoldToOpen to="/accountant/jobs">
          <StatCard
            label="Pending Approvals"
            value={data?.approvals ?? "–"}
            icon={Clock}
            hint="Inspection sign-off"
          />
        </HoldToOpen>
        <HoldToOpen to="/purchases">
          <StatCard
            label="Incoming Shipments"
            value={data?.incoming_shipments ?? "–"}
            icon={Truck}
            hint="Scheduled material"
          />
        </HoldToOpen>

        {roleCan(user?.role_name, "manage_sales") ? (
          <HoldToOpen to="/sales">
            <StatCard
              label="Unpaid Invoices"
              value={data?.unpaid_invoices ?? "–"}
              icon={Receipt}
              hint="Awaiting payment"
            />
          </HoldToOpen>
        ) : null}

        {roleCan(user?.role_name, "view_financials") && data?.sales?.total_sales != null ? (
          <HoldToOpen to="/sales">
            <StatCard
              label="Total Sales (GST)"
              value={`₹${Number(data.sales.total_sales).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`}
              icon={TrendingUp}
              hint="Gross billing"
              money
              trend={{ text: "Active", positive: true }}
            />
          </HoldToOpen>
        ) : null}

        {data?.sales ? (
          <HoldToOpen to="/sales">
            <StatCard
              label="Open Orders"
              value={data.sales.pending_orders}
              icon={ShoppingBag}
              hint="In dispatch pipeline"
            />
          </HoldToOpen>
        ) : null}
      </div>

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

function SyncBadge({ state }: { state: SyncState }) {
  const label =
    state === "realtime"
      ? "SYNC: REALTIME"
      : state === "demo"
        ? "SYNC: DEMO"
      : state === "offline"
        ? "SYNC: OFFLINE"
        : state === "server"
          ? "SYNC: SERVER ISSUE"
          : "SYNC: CONNECTING"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider",
        state === "realtime" && "sync-live text-[var(--money-up)]",
        state === "offline" && "text-[var(--ink-soft)]",
        state === "server" && "text-amber-300",
        state === "demo" && "text-[var(--ink-soft)]",
        state === "connecting" && "text-[var(--ink-soft)]",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          state === "realtime" && "bg-[var(--money-up)]",
          state === "offline" && "bg-[var(--ink-soft)]",
          state === "server" && "bg-amber-300",
          state === "connecting" && "bg-[var(--ink-soft)]",
        )}
      />
      {label}
    </span>
  )
}

function LowStockCard({ items, count }: { items: LowStockItem[]; count: number }) {
  const short = count > 0
  return (
    <div className="interactive-card rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 min-w-0 flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-soft)]">Low Stock Alert</p>
        <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]">
          <AlertTriangle className="size-4" />
        </div>
      </div>
      <span className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink)] tabular-nums">{count}</span>
      <p className="mt-1 text-xs text-[var(--ink-muted)]">
        {short ? "Below the reorder threshold" : "Healthy"}
      </p>
      {short ? (
        <ul className="mt-4 max-h-48 space-y-2.5 overflow-y-auto border-t border-[var(--line)] pt-3.5 custom-scroll">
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
