import { YieldChart } from "@/components/floor/YieldChart"
import type { DepartmentInsight, DepartmentSeverity } from "@/components/floor/alerts"
import { amount, pluralCount, shortUnit, totals, type FloorEntry, type FloorSummary } from "@/components/floor/format"
import type { DepartmentSeries } from "@/components/floor/series"
import { timeGrain, yieldRows } from "@/components/floor/yield"
import { departmentLabel } from "@/lib/labels"
import { cn } from "@/lib/utils"

type DepartmentRow = FloorSummary["departments"][number]

const SEVERITY_PILL: Record<DepartmentSeverity, string> = {
  critical: "tone tone-rose",
  warning: "tone tone-amber",
  healthy: "tone tone-emerald",
  idle: "tone tone-slate",
}

const SEVERITY_BORDER: Record<DepartmentSeverity, string> = {
  critical: "border-l-[3px] border-l-[var(--money-down)]",
  warning: "border-l-[3px] border-l-amber-500",
  healthy: "",
  idle: "",
}

export function DepartmentCard({
  row,
  series,
  insight,
  entries,
  from,
  to,
  standard,
  onOpen,
}: {
  row: DepartmentRow
  series: DepartmentSeries | undefined
  insight: DepartmentInsight
  entries: FloorEntry[]
  from: string
  to: string
  standard: number
  onOpen?: (point: string | null) => void
}) {
  const grain = timeGrain(from, to)
  const primaryMade = row.output[0]
  const extraMade = row.output.slice(1)
  const scrapTotal = row.scrap.length > 0 ? totals(row.scrap) : null
  const scrapPctLabel = insight.scrapMax != null ? `${amount(insight.scrapMax)}%` : row.output.length > 0 ? "0%" : "—"

  return (
    <section
      role="button"
      tabIndex={0}
      className={cn(
        "bento-block bento-block-link flex min-h-[172px] cursor-pointer flex-col justify-between gap-4 p-5 text-left sm:flex-row sm:items-stretch",
        SEVERITY_BORDER[insight.severity],
      )}
      onClick={() => onOpen?.(null)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        onOpen?.(null)
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="truncate text-base font-medium tracking-tight text-[var(--ink)] sm:text-lg">
            {departmentLabel(row.name)}
          </p>
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
              SEVERITY_PILL[insight.severity],
            )}
          >
            {insight.badgeText}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-[var(--line)] py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Made</p>
            <p className="mt-1 truncate text-base font-medium tabular-nums text-[var(--ink)] sm:text-lg">
              {primaryMade ? `${amount(primaryMade.quantity)} ${shortUnit(primaryMade.unit)}` : "—"}
            </p>
            {extraMade.length > 0 ? (
              <p className="truncate text-[11px] text-[var(--ink-soft)]">+{totals(extraMade)}</p>
            ) : null}
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Scrap</p>
            <p
              className={cn(
                "mt-1 truncate text-base font-medium tabular-nums sm:text-lg",
                insight.overStandard ? "text-[var(--money-down)]" : "text-[var(--ink)]",
              )}
            >
              {scrapPctLabel}
            </p>
            <p className="truncate text-[11px] text-[var(--ink-soft)]">
              {scrapTotal ? `${scrapTotal} · vs ${standard}%` : `vs ${standard}% std`}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Used</p>
            <p className="mt-1 truncate text-base font-medium tabular-nums text-[var(--ink)] sm:text-lg">
              {totals(row.used)}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] text-[var(--ink-soft)]">
            {pluralCount(row.entries, "line")} · {pluralCount(row.workers, "person", "people")} ·{" "}
            {pluralCount(row.open_jobs, "open job")}
          </p>
          {insight.shortInsight ? (
            <p
              className={cn(
                "truncate text-xs font-medium",
                insight.severity === "critical" ? "text-[var(--money-down)]" : "text-[var(--ink-muted)]",
              )}
            >
              {insight.shortInsight}
            </p>
          ) : null}
        </div>
      </div>

      <YieldChart
        compact
        rows={yieldRows(grain, series, entries)}
        standard={standard}
        grain={grain}
        onPoint={(key) => onOpen?.(key)}
        onLine={() => onOpen?.("line")}
      />
    </section>
  )
}
