import { useEffect, useMemo, useRef, useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Activity, AlertTriangle, ArrowLeft, Boxes, Factory, RotateCcw, Wrench } from "lucide-react"

import { departmentInsight, highestScrap, spanDays, type DepartmentInsight, type DepartmentSeverity } from "@/components/floor/alerts"
import {
  availableOutputUnits,
  buildDepartmentTrend,
  buildProductBreakdown,
  buildStaffScorecard,
  type StaffMemberMetric,
} from "@/components/floor/departmentMetrics"
import {
  amount,
  dayLabel,
  pluralCount,
  shortUnit,
  totals,
  type FloorEntry,
  type FloorSummary,
} from "@/components/floor/format"
import type { DepartmentSeries, FloorSeries } from "@/components/floor/series"
import { pointEntries, timeGrain, type TimeGrain } from "@/components/floor/yield"
import { StatCard } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api } from "@/lib/api"
import { departmentLabel } from "@/lib/labels"
import { cn } from "@/lib/utils"

type DepartmentRow = FloorSummary["departments"][number]
type Machine = { id: string; name: string; status: string; note: string | null }
type StaffSortKey = "scrap_desc" | "output_asc" | "output_desc" | "days_desc" | "name"

const SEVERITY_PILL: Record<DepartmentSeverity, string> = {
  critical: "tone tone-rose",
  warning: "tone tone-amber",
  healthy: "tone tone-emerald",
  idle: "tone tone-slate",
}

const STAFF_STATUS_PILL: Record<StaffMemberMetric["status"], string> = {
  high_scrap: "tone tone-rose",
  lagging: "tone tone-amber",
  top_output: "tone tone-emerald",
  steady: "tone tone-slate",
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface-3)",
  color: "var(--ink)",
  borderRadius: "8px",
  border: "1px solid var(--line-strong)",
  fontSize: "12px",
}

function focusHeading(point: string | null, grain: TimeGrain): string | null {
  if (!point) return null
  if (point === "line") return "Scrap entries only"
  if (grain === "hour") return `Hour ${String(point).padStart(2, "0")}:00`
  if (grain === "month") return point
  return dayLabel(point)
}

function focusRows(point: string | null, grain: TimeGrain, entries: FloorEntry[]): FloorEntry[] {
  if (!point) return entries
  if (point === "line") return entries.filter((entry) => Number(entry.scrap_quantity) > 0)
  return pointEntries(grain, point, entries)
}

export function DepartmentPanel({
  onClose,
  onPoint,
  row,
  series,
  alert,
  insight: externalInsight,
  entries,
  from,
  to,
  previousDays = 1,
  standard,
  point,
}: {
  onClose: () => void
  onPoint: (point: string | null) => void
  row: DepartmentRow
  series: DepartmentSeries | undefined
  alert: string | null
  insight?: DepartmentInsight
  entries: FloorEntry[]
  from: string
  to: string
  previousDays?: number
  standard: number
  point: string | null
}) {
  const grain = timeGrain(from, to)
  const unitChoices = useMemo(() => availableOutputUnits(row, series, entries), [row, series, entries])
  const [selectedUnit, setSelectedUnit] = useState("")
  const [trendMetric, setTrendMetric] = useState<"made" | "scrapPct">("made")
  const [staffChartMetric, setStaffChartMetric] = useState<"output" | "scrapPct">("output")
  const [staffSort, setStaffSort] = useState<StaffSortKey>("scrap_desc")
  const [selectedWorker, setSelectedWorker] = useState<string | null>(null)
  const [machines, setMachines] = useState<Machine[]>([])
  const linesRef = useRef<HTMLElement>(null)

  const effectiveUnit =
    selectedUnit && unitChoices.some((unit) => unit.toLowerCase() === selectedUnit.toLowerCase())
      ? selectedUnit
      : (unitChoices[0] ?? "")

  useEffect(() => {
    let live = true
    const range = `date_from=${from}&date_to=${to}`
    api<{ operation_id: string; machines: Machine[] }[]>(`/api/departments?${range}`)
      .then((rows) => {
        if (!live) return
        setMachines(rows.find((item) => item.operation_id === row.operation_id)?.machines ?? [])
      })
      .catch(() => {
        if (live) setMachines([])
      })
    return () => {
      live = false
    }
  }, [from, to, row.operation_id])

  useEffect(() => {
    if (!point) return
    linesRef.current?.scrollIntoView({ block: "nearest" })
  }, [point])

  const insight = useMemo(
    () =>
      externalInsight ??
      departmentInsight({
        row,
        standard,
        otherPercents: [],
        madePoints: series?.made?.points ?? null,
        madeUnit: series?.made?.unit ?? null,
        previousMade: Number(series?.previous_month_made ?? 0),
        previousDays,
        person: series?.top_scrap_worker ?? null,
      }),
    [externalInsight, row, standard, series, previousDays],
  )

  const trend = useMemo(
    () => buildDepartmentTrend(from, to, series, entries, effectiveUnit),
    [from, to, series, entries, effectiveUnit],
  )

  const scorecard = useMemo(
    () => buildStaffScorecard(entries, row, standard, effectiveUnit),
    [entries, row, standard, effectiveUnit],
  )

  const sortedWorkers = useMemo(() => {
    return [...scorecard.workers].sort((left, right) => {
      if (staffSort === "scrap_desc") {
        const diff = (right.scrapPct ?? -1) - (left.scrapPct ?? -1)
        if (diff !== 0) return diff
      } else if (staffSort === "output_asc") {
        const diff = left.primaryQty - right.primaryQty
        if (diff !== 0) return diff
      } else if (staffSort === "output_desc") {
        const diff = right.primaryQty - left.primaryQty
        if (diff !== 0) return diff
      } else if (staffSort === "days_desc") {
        const diff = right.activeDays - left.activeDays
        if (diff !== 0) return diff
      }
      return left.name.localeCompare(right.name)
    })
  }, [scorecard.workers, staffSort])

  const productRows = useMemo(() => buildProductBreakdown(entries), [entries])

  const filteredLines = useMemo(() => {
    const byPoint = focusRows(point, grain, entries)
    const byWorker = selectedWorker
      ? byPoint.filter((entry) =>
          entry.workers.length > 0
            ? entry.workers.some((worker) => worker.name === selectedWorker)
            : selectedWorker === "Unassigned",
        )
      : byPoint
    return [...byWorker].sort(
      (left, right) => right.entry_date.localeCompare(left.entry_date) || right.created_at.localeCompare(left.created_at),
    )
  }, [point, grain, entries, selectedWorker])

  const totalRangeDays = spanDays(from, to)
  const activeDaysCount = useMemo(() => new Set(entries.map((entry) => entry.entry_date)).size, [entries])
  const adHocCount = useMemo(() => entries.filter((entry) => !entry.from_job).length, [entries])
  const unassignedCount = useMemo(() => entries.filter((entry) => entry.workers.length === 0).length, [entries])

  // Pace delta against previous month daily average when primary series unit matches
  const paceTrend = useMemo(() => {
    const madePoints = series?.made?.points ?? []
    const prevTotal = Number(series?.previous_month_made ?? 0)
    if (!madePoints.length || !(prevTotal > 0) || !(previousDays > 0)) return undefined
    const currAvg = madePoints.reduce((sum, item) => sum + Number(item.quantity), 0) / madePoints.length
    const prevAvg = prevTotal / previousDays
    if (!(prevAvg > 0)) return undefined
    const pct = Math.round(((currAvg - prevAvg) / prevAvg) * 100)
    return {
      text: `${pct >= 0 ? "+" : ""}${pct}% pace vs last mo`,
      positive: pct >= 0,
    }
  }, [series, previousDays])

  const prevDailyRef = useMemo(() => {
    if (trend.grain !== "day" || !series?.made) return null
    if (shortUnit(series.made.unit).toLowerCase() !== effectiveUnit.toLowerCase()) return null
    const prevTotal = Number(series.previous_month_made ?? 0)
    if (!(prevTotal > 0) || !(previousDays > 0)) return null
    return Math.round((prevTotal / previousDays) * 100) / 100
  }, [trend.grain, series, effectiveUnit, previousDays])

  const scrapMax = highestScrap(row.scrap_pct)
  const primaryOutput = row.output[0]
  const extraOutput = row.output.slice(1)
  const heading = focusHeading(point, grain)
  const machinesSummary =
    machines.length === 0
      ? "No machines"
      : `${machines.filter((m) => m.status.toLowerCase() === "running" || m.status.toLowerCase() === "active").length}/${machines.length} running`

  const staffChartData = useMemo(
    () =>
      sortedWorkers.map((worker) => ({
        name: worker.name,
        output: worker.primaryQty,
        scrapPct: worker.scrapPct ?? 0,
        status: worker.status,
      })),
    [sortedWorkers],
  )

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-lg font-medium tracking-tight text-[var(--ink)]">{departmentLabel(row.name)}</h3>
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
              SEVERITY_PILL[insight.severity],
            )}
          >
            {insight.badgeText}
          </span>
          <span className="text-xs text-[var(--ink-soft)]">
            {dayLabel(from)} – {dayLabel(to)}
          </span>
        </div>

        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
          onClick={onClose}
        >
          <ArrowLeft className="size-4" />
          All departments
        </button>
      </div>

      {alert ? (
        <div
          className={cn(
            "rounded-lg border border-[var(--line)] border-l-[3px] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--ink-muted)]",
            insight.severity === "critical" ? "border-l-[var(--money-down)]" : "border-l-amber-500",
          )}
        >
          <span className="font-medium text-[var(--ink)]">Alert: </span>
          {alert}
        </div>
      ) : null}

      {/* 1. Department Performance KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Made"
          value={primaryOutput ? `${amount(primaryOutput.quantity)} ${shortUnit(primaryOutput.unit)}` : "—"}
          hint={extraOutput.length > 0 ? `+${totals(extraOutput)}` : `${pluralCount(activeDaysCount, "active day")} of ${totalRangeDays}d`}
          trend={paceTrend}
          icon={Boxes}
        />
        <StatCard
          label="Scrap & Waste"
          value={scrapMax != null ? `${amount(scrapMax)}%` : row.output.length > 0 ? "0%" : "—"}
          hint={row.scrap.length > 0 ? `${totals(row.scrap)} · ${series?.top_scrap_worker ? `top: ${series.top_scrap_worker}` : "logged"}` : `Target ≤ ${standard}%`}
          trend={
            scrapMax != null
              ? { text: scrapMax > standard ? `Over ${standard}% std` : `Within ${standard}% std`, positive: scrapMax <= standard }
              : undefined
          }
          icon={AlertTriangle}
        />
        <StatCard
          label="Material Used"
          value={totals(row.used)}
          hint={`${pluralCount(row.entries, "entry", "entries")}${adHocCount > 0 ? ` · ${adHocCount} ad-hoc` : ""}${unassignedCount > 0 ? ` · ${unassignedCount} unassigned` : ""}`}
          icon={Activity}
        />
        <StatCard
          label="Open Jobs & Crew"
          value={row.open_jobs}
          hint={`${pluralCount(row.workers, "person", "people")} · ${machinesSummary}`}
          icon={Factory}
        />
      </div>

      {/* 2. Graphical Representations */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Daily Output / Scrap % Chart */}
        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-medium text-[var(--ink)]">
                {trend.grainTitle} {trendMetric === "made" ? `Output (${effectiveUnit || "qty"})` : "Scrap %"}
              </h4>
              <p className="text-xs text-[var(--ink-soft)]">
                Click any bar to filter the activity log below
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {unitChoices.length > 1 ? (
                <select
                  aria-label="Chart output unit"
                  value={effectiveUnit}
                  onChange={(event) => setSelectedUnit(event.target.value)}
                  className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
                >
                  {unitChoices.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              ) : null}
              <select
                aria-label="Daily chart metric"
                value={trendMetric}
                onChange={(event) => setTrendMetric(event.target.value as "made" | "scrapPct")}
                className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
              >
                <option value="made">Output</option>
                <option value="scrapPct">Scrap %</option>
              </select>
            </div>
          </div>

          {trend.points.length === 0 ? (
            <div className="grid h-56 place-items-center rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface)] text-xs text-[var(--ink-soft)]">
              No {trend.grainTitle.toLowerCase()} output logged in this range.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                <BarChart data={trend.points} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--ink-soft)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--ink-soft)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={trendMetric === "scrapPct"} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--hover)" }} />
                  {trendMetric === "made" && prevDailyRef != null ? (
                    <ReferenceLine
                      y={prevDailyRef}
                      stroke="var(--ink-soft)"
                      strokeDasharray="4 4"
                      label={{ value: `Prev avg ${prevDailyRef}`, position: "insideTopRight", fill: "var(--ink-soft)", fontSize: 10 }}
                    />
                  ) : null}
                  {trendMetric === "scrapPct" ? (
                    <ReferenceLine
                      y={standard}
                      stroke="var(--ink-soft)"
                      strokeDasharray="4 4"
                      label={{ value: `${standard}% std`, position: "insideTopRight", fill: "var(--ink-soft)", fontSize: 10 }}
                    />
                  ) : null}
                  <Bar
                    dataKey={trendMetric}
                    name={trendMetric === "made" ? `Made (${effectiveUnit})` : "Scrap %"}
                    radius={[4, 4, 0, 0]}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const key = (barData as unknown as { key?: string })?.key
                      if (key) onPoint(point === key ? null : key)
                    }}
                  >
                    {trend.points.map((entry) => {
                      const selected = point === entry.key
                      const fill =
                        trendMetric === "scrapPct"
                          ? (entry.scrapPct ?? 0) > standard
                            ? "var(--money-down)"
                            : "var(--scheme)"
                          : selected
                            ? "var(--scheme-hover)"
                            : "var(--scheme)"
                      return (
                        <Cell
                          key={entry.key}
                          fill={fill}
                          fillOpacity={point && !selected ? 0.45 : 1}
                        />
                      )
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Staff Comparison Chart */}
        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-medium text-[var(--ink)]">
                Staff {staffChartMetric === "output" ? `Output (${effectiveUnit || "qty"})` : "Scrap %"} Comparison
              </h4>
              <p className="text-xs text-[var(--ink-soft)]">
                {staffChartMetric === "output" && scorecard.teamAvgOutput != null
                  ? `Team avg ${amount(scorecard.teamAvgOutput)} ${effectiveUnit} · click a bar to inspect`
                  : `Compared against ${standard}% scrap standard · click a bar to inspect`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {unitChoices.length > 1 ? (
                <select
                  aria-label="Staff chart unit"
                  value={effectiveUnit}
                  onChange={(event) => setSelectedUnit(event.target.value)}
                  className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
                >
                  {unitChoices.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              ) : null}
              <select
                aria-label="Staff chart metric"
                value={staffChartMetric}
                onChange={(event) => setStaffChartMetric(event.target.value as "output" | "scrapPct")}
                className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
              >
                <option value="output">Output Produced</option>
                <option value="scrapPct">Scrap / Waste %</option>
              </select>
            </div>
          </div>

          {staffChartData.length === 0 ? (
            <div className="grid h-56 place-items-center rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface)] text-xs text-[var(--ink-soft)]">
              No staff output logged in this range.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                <BarChart data={staffChartData} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" stroke="var(--ink-soft)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" stroke="var(--ink-muted)" fontSize={11} tickLine={false} axisLine={false} width={110} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--hover)" }} />
                  {staffChartMetric === "output" && scorecard.teamAvgOutput != null ? (
                    <ReferenceLine
                      x={scorecard.teamAvgOutput}
                      stroke="var(--ink-soft)"
                      strokeDasharray="4 4"
                    />
                  ) : null}
                  {staffChartMetric === "scrapPct" ? (
                    <ReferenceLine x={standard} stroke="var(--ink-soft)" strokeDasharray="4 4" />
                  ) : null}
                  <Bar
                    dataKey={staffChartMetric}
                    name={staffChartMetric === "output" ? `Output (${effectiveUnit})` : "Scrap %"}
                    radius={[0, 4, 4, 0]}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const workerName = (barData as unknown as { name?: string })?.name
                      if (workerName) setSelectedWorker((current) => (current === workerName ? null : workerName))
                    }}
                  >
                    {staffChartData.map((entry) => {
                      const active = selectedWorker === entry.name
                      let fill = "var(--scheme)"
                      if (staffChartMetric === "scrapPct") {
                        fill = entry.scrapPct > standard ? "var(--money-down)" : "var(--ink-muted)"
                      } else if (entry.status === "lagging") {
                        fill = "#d97706"
                      }
                      return (
                        <Cell
                          key={entry.name}
                          fill={fill}
                          fillOpacity={selectedWorker && !active ? 0.45 : 1}
                        />
                      )
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* 3. Staff Performance & Waste Scorecard */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h4 className="text-base font-medium tracking-tight text-[var(--ink)]">
              Staff Performance & Waste Scorecard
            </h4>
            <p className="text-xs text-[var(--ink-soft)]">
              Aggregated output, daily pace, material consumed, and scrap per worker. Click a row to filter entries.
            </p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Sort Staff</span>
            <select
              aria-label="Sort staff scorecard"
              value={staffSort}
              onChange={(event) => setStaffSort(event.target.value as StaffSortKey)}
              className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              <option value="scrap_desc">Highest scrap %</option>
              <option value="output_asc">Lagging output first</option>
              <option value="output_desc">Highest output</option>
              <option value="days_desc">Most active days</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </label>
        </div>

        {sortedWorkers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--line)] p-5 text-sm text-[var(--ink-muted)]">
            No worker output logged in this range.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff Member</TableHead>
                <TableHead>Total Made</TableHead>
                <TableHead>Daily Pace & Days</TableHead>
                <TableHead>Scrap & Waste</TableHead>
                <TableHead>Material Used</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedWorkers.map((worker) => {
                const isSelected = selectedWorker === worker.name
                const overScrap = worker.scrapPct != null && worker.scrapPct > standard
                return (
                  <TableRow
                    key={worker.name}
                    onClick={() => setSelectedWorker((current) => (current === worker.name ? null : worker.name))}
                    className={cn("cursor-pointer", isSelected && "bg-[var(--scheme-soft)]")}
                  >
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[var(--ink)]">{worker.name}</span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
                            STAFF_STATUS_PILL[worker.status],
                          )}
                        >
                          {worker.statusLabel}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium tabular-nums text-[var(--ink)]">{totals(worker.outputs)}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                        {worker.products
                          .slice(0, 2)
                          .map((prod) => `${amount(prod.qty)} ${prod.unit} ${prod.name}`)
                          .join(" · ")}
                        {worker.products.length > 2 ? ` +${worker.products.length - 2} more` : ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="tabular-nums text-[var(--ink)]">
                        {worker.primaryUnit ? `${amount(worker.pacePerActiveDay)} ${worker.primaryUnit}/day` : "—"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                        {worker.activeDays}/{totalRangeDays} active days · {pluralCount(worker.entryCount, "line")}
                      </p>
                    </TableCell>
                    <TableCell>
                      {worker.scraps.length === 0 ? (
                        <span className="text-[var(--ink-soft)]">0 (0%)</span>
                      ) : (
                        <div>
                          <p
                            className={cn(
                              "font-medium tabular-nums",
                              overScrap ? "text-[var(--money-down)]" : "text-[var(--ink)]",
                            )}
                          >
                            {totals(worker.scraps)}
                            {worker.scrapPct != null ? ` (${amount(worker.scrapPct)}%)` : ""}
                          </p>
                          {worker.scrapSharePct != null ? (
                            <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                              {amount(worker.scrapSharePct)}% of dept scrap
                            </p>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-[var(--ink-muted)]">{totals(worker.inputs)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {/* 4. Product Breakdown & Machines */}
      {productRows.length > 0 || machines.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {productRows.length > 0 ? (
            <section className={cn("space-y-2", machines.length > 0 ? "lg:col-span-8" : "lg:col-span-12")}>
              <h4 className="text-sm font-medium text-[var(--ink)]">By Product</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Made</TableHead>
                    <TableHead>Used</TableHead>
                    <TableHead>Scrap</TableHead>
                    <TableHead>Lines</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productRows.map((product) => (
                    <TableRow key={`${product.name}-${product.unit}`}>
                      <TableCell className="font-medium text-[var(--ink)]">{product.name}</TableCell>
                      <TableCell className="tabular-nums text-[var(--ink)]">
                        {amount(product.madeQty)} {product.unit}
                      </TableCell>
                      <TableCell className="tabular-nums text-[var(--ink-muted)]">{totals(product.usedTotals)}</TableCell>
                      <TableCell
                        className={cn(
                          "tabular-nums",
                          product.scrapPct != null && product.scrapPct > standard
                            ? "text-[var(--money-down)] font-medium"
                            : "text-[var(--ink-muted)]",
                        )}
                      >
                        {product.scrapQty > 0
                          ? `${amount(product.scrapQty)} ${product.scrapUnit}${product.scrapPct != null ? ` (${amount(product.scrapPct)}%)` : ""}`
                          : "—"}
                      </TableCell>
                      <TableCell className="tabular-nums text-[var(--ink-soft)]">{product.entryCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          ) : null}

          {machines.length > 0 ? (
            <section className="space-y-2 lg:col-span-4">
              <div className="flex items-center gap-2">
                <Wrench className="size-4 text-[var(--ink-soft)]" />
                <h4 className="text-sm font-medium text-[var(--ink)]">Machines ({machines.length})</h4>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 p-4">
                {machines.map((machine) => (
                  <div key={machine.id} className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--ink)]">{machine.name}</p>
                      {machine.note ? <p className="truncate text-[11px] text-[var(--ink-soft)]">{machine.note}</p> : null}
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium capitalize",
                        machine.status.toLowerCase() === "down" ? "tone tone-rose" : "tone tone-emerald",
                      )}
                    >
                      {machine.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* 5. Filterable Lines Activity Log */}
      <section ref={linesRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-medium text-[var(--ink)]">
              {heading ? `Lines · ${heading}` : "Activity Lines"}
            </h4>
            <span className="text-xs text-[var(--ink-soft)]">({filteredLines.length})</span>
            {selectedWorker ? (
              <span className="sharp-badge">{selectedWorker}</span>
            ) : null}
          </div>

          {point || selectedWorker ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onPoint(null)
                setSelectedWorker(null)
              }}
              className="h-9 rounded-md border-[var(--line)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] hover:bg-[var(--hover)]"
            >
              <RotateCcw className="size-3.5" />
              Clear filters
            </Button>
          ) : null}
        </div>

        {filteredLines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--line)] p-5 text-sm text-[var(--ink-muted)]">
            Nothing matches the selected filter in this date range.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Made</TableHead>
                <TableHead>Material Used</TableHead>
                <TableHead>Scrap</TableHead>
                <TableHead>Workers</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLines.map((entry) => {
                const scrapQty = Number(entry.scrap_quantity) || 0
                const scrapUnit = shortUnit(entry.scrap_unit || entry.output_unit)
                const outUnit = shortUnit(entry.output_unit)
                const outQty = Number(entry.output_quantity) || 0
                const entryPct =
                  scrapQty > 0 && outQty > 0 && scrapUnit.toLowerCase() === outUnit.toLowerCase()
                    ? Math.round((scrapQty / outQty) * 10000) / 100
                    : null
                return (
                  <TableRow key={entry.id}>
                    <TableCell className="font-mono text-xs text-[var(--ink-soft)]">{dayLabel(entry.entry_date)}</TableCell>
                    <TableCell className="font-medium text-[var(--ink)]">{entry.output_name}</TableCell>
                    <TableCell className="tabular-nums text-[var(--ink)]">
                      {amount(entry.output_quantity)} {outUnit}
                    </TableCell>
                    <TableCell className="tabular-nums text-[var(--ink-muted)]">
                      {entry.input_name
                        ? `${amount(entry.input_quantity)} ${shortUnit(entry.input_unit)} ${entry.input_name}`
                        : "—"}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "tabular-nums",
                        entryPct != null && entryPct > standard ? "text-[var(--money-down)] font-medium" : "text-[var(--ink-muted)]",
                      )}
                    >
                      {scrapQty > 0
                        ? `${amount(scrapQty)} ${scrapUnit}${entryPct != null ? ` (${amount(entryPct)}%)` : ""}`
                        : "—"}
                    </TableCell>
                    <TableCell className="text-[var(--ink-muted)]">
                      {entry.workers.map((worker) => worker.name).join(", ") || "Unassigned"}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--ink-soft)]">
                      {entry.from_job ? "Job" : "Ad-hoc"}
                      {entry.created_by_name ? ` · ${entry.created_by_name}` : ""}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}

export function DepartmentDesk({
  desk,
  departments,
  series,
  entries,
  from,
  to,
  previousDays,
  onClose,
  onPoint,
}: {
  desk: { id: string; point: string | null }
  departments: DepartmentRow[]
  series: FloorSeries | null
  entries: FloorEntry[]
  from: string
  to: string
  previousDays: number
  onClose: () => void
  onPoint: (point: string | null) => void
}) {
  const row = departments.find((item) => item.operation_id === desk.id)
  if (!row) return null
  const chart = series?.departments.find((item) => item.operation_id === row.operation_id)
  const others = departments
    .filter((item) => item.operation_id !== row.operation_id)
    .map((item) => highestScrap(item.scrap_pct))
  const standard = Number(chart?.default_scrap_percent ?? 5)
  const mark = Number.isFinite(standard) ? standard : 5
  const insight = departmentInsight({
    row,
    standard: mark,
    otherPercents: others,
    madePoints: chart?.made?.points ?? null,
    madeUnit: chart?.made?.unit ?? null,
    previousMade: Number(chart?.previous_month_made ?? 0),
    previousDays,
    person: chart?.top_scrap_worker ?? null,
  })
  return (
    <DepartmentPanel
      onClose={onClose}
      onPoint={onPoint}
      row={row}
      series={chart}
      entries={entries.filter((entry) => entry.operation_id === row.operation_id)}
      from={from}
      to={to}
      previousDays={previousDays}
      standard={mark}
      point={desk.point}
      alert={insight.alert}
      insight={insight}
    />
  )
}
