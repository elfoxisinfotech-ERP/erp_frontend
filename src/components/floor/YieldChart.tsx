import { grainLabel, type TimeGrain, type YieldRow } from "@/components/floor/yield"

const PAD_L = 26
const PAD_R = 6
const PAD_T = 8
const PAD_B = 16
const PLOT_W = 148
const PLOT_H = 88

export function YieldChart({
  rows,
  standard,
  grain,
  compact = false,
  onPoint,
  onLine,
}: {
  rows: YieldRow[]
  standard: number
  grain: TimeGrain
  made?: string
  compact?: boolean
  onPoint?: (key: string) => void
  onLine?: () => void
}) {
  const plotted = rows.length > 0 ? rows : [{ key: "empty", label: "", scrap: null }]
  const nonNullPoints = plotted.filter((row): row is YieldRow & { scrap: number } => row.scrap != null)
  const mark = Number.isFinite(standard) ? Math.min(100, Math.max(0, standard)) : 5

  if (compact && nonNullPoints.length < 2) {
    return (
      <div className="flex w-full flex-col justify-between rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface-2)]/50 px-3 py-3 sm:ml-auto sm:w-44 sm:shrink-0">
        <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
          {grainLabel(grain)} trend
        </span>
        <p className="mt-2 text-xs text-[var(--ink-muted)]">
          {nonNullPoints.length === 1 ? "1 day logged" : "No daily trend yet"}
        </p>
        <p className="mt-1 text-[11px] text-[var(--ink-soft)]">Target ≤ {mark}% scrap</p>
      </div>
    )
  }

  const maxScrap = nonNullPoints.reduce((best, row) => Math.max(best, row.scrap), 0)
  const yMax = Math.min(100, Math.max(15, Math.ceil(Math.max(maxScrap, mark * 2) / 5) * 5))
  const midTick = Math.round(yMax / 2)
  const grids = [0, midTick, yMax]

  const width = PAD_L + PLOT_W + PAD_R
  const height = PAD_T + PLOT_H + PAD_B
  const xOf = (index: number) => {
    if (plotted.length <= 1) return PAD_L + PLOT_W / 2
    return PAD_L + (index / (plotted.length - 1)) * PLOT_W
  }
  const yOf = (percent: number) => PAD_T + (1 - Math.min(yMax, Math.max(0, percent)) / yMax) * PLOT_H

  const scrapSegments = segments(plotted, (row) => row.scrap)
  const overMark = maxScrap > mark
  const lineStroke = overMark ? "var(--money-down)" : "var(--ink-muted)"
  const labelEvery = plotted.length > 10 ? Math.ceil(plotted.length / 5) : 1

  return (
    <div className={compact ? "w-full sm:ml-auto sm:w-44 sm:shrink-0" : "w-full sm:ml-auto sm:w-52 sm:shrink-0"}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
          {grainLabel(grain)} · Scrap %
        </p>
        <span className="text-[10px] text-[var(--ink-soft)]">{mark}% std</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-1 h-auto w-full"
        role="img"
        aria-label={`${grainLabel(grain)} scrap trend against ${mark}% standard.`}
      >
        {grids.map((percent) => (
          <line
            key={percent}
            x1={PAD_L}
            x2={PAD_L + PLOT_W}
            y1={yOf(percent)}
            y2={yOf(percent)}
            stroke="var(--line)"
            strokeWidth="1"
          />
        ))}
        <line
          x1={PAD_L}
          x2={PAD_L + PLOT_W}
          y1={yOf(mark)}
          y2={yOf(mark)}
          stroke="var(--ink-soft)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        {scrapSegments.map((segment) => {
          const points = segment.map((point) => `${xOf(point.index)},${yOf(point.value)}`).join(" ")
          return (
            <g key={`scrap-${segment.map((point) => point.index).join("-")}`}>
              {onLine ? (
                <polyline
                  fill="none"
                  stroke="transparent"
                  strokeWidth="10"
                  points={points}
                  role="button"
                  aria-label="Scrap mark"
                  className="cursor-pointer"
                  onClick={(event) => {
                    event.stopPropagation()
                    onLine()
                  }}
                />
              ) : null}
              <polyline fill="none" stroke={lineStroke} strokeWidth="1.75" points={points} />
            </g>
          )
        })}
        {plotted.map((row, index) => {
          if (row.scrap == null) return null
          const dotColor = row.scrap > mark ? "var(--money-down)" : "var(--ink)"
          return (
            <g
              key={row.key}
              role="button"
              tabIndex={0}
              aria-label={`${grainLabel(grain)} ${row.label}`}
              className={onPoint ? "cursor-pointer" : undefined}
              onClick={
                onPoint
                  ? (event) => {
                      event.stopPropagation()
                      onPoint(row.key)
                    }
                  : undefined
              }
              onKeyDown={
                onPoint
                  ? (event) => {
                      if (event.key !== "Enter" && event.key !== " ") return
                      event.preventDefault()
                      event.stopPropagation()
                      onPoint(row.key)
                    }
                  : undefined
              }
            >
              <circle cx={xOf(index)} cy={yOf(row.scrap)} r="8" fill="transparent" />
              <circle cx={xOf(index)} cy={yOf(row.scrap)} r="2.5" fill={dotColor} />
            </g>
          )
        })}
        {grids.map((percent) => (
          <text key={`axis-${percent}`} x={0} y={yOf(percent) + 3} fill="var(--ink-soft)" fontSize="9">
            {percent}%
          </text>
        ))}
        {plotted.map((row, index) =>
          row.label && index % labelEvery === 0 ? (
            <text
              key={`${row.key}-label`}
              x={xOf(index)}
              y={height - 2}
              fill="var(--ink-soft)"
              fontSize="9"
              textAnchor="middle"
            >
              {row.label}
            </text>
          ) : null,
        )}
      </svg>
      {!compact ? (
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--ink-soft)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-3.5" style={{ backgroundColor: lineStroke }} />
            Scrap %
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3.5 border-t border-dashed border-[var(--ink-soft)]" />
            {mark}% standard
          </span>
        </p>
      ) : null}
    </div>
  )
}

function segments(
  rows: YieldRow[],
  value: (row: YieldRow) => number | null,
): { index: number; value: number }[][] {
  const groups: { index: number; value: number }[][] = []
  let current: { index: number; value: number }[] = []
  rows.forEach((row, index) => {
    const next = value(row)
    if (next == null) {
      if (current.length) groups.push(current)
      current = []
      return
    }
    current.push({ index, value: next })
  })
  if (current.length) groups.push(current)
  return groups
}
