import { useId } from "react"

import { cn } from "@/lib/utils"

type Point = { date: string; value: number }

const WIDTH = 560
const HEIGHT = 148
const PAD_X = 12
const PAD_Y = 16

function dayLabel(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  if (!year || !month || !day) return iso
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  })
}

function figure(value: number) {
  return value.toLocaleString("en-IN", { maximumFractionDigits: value >= 100 ? 0 : 1 })
}

function plotX(index: number, count: number) {
  if (count <= 1) return WIDTH / 2
  return PAD_X + (index * (WIDTH - PAD_X * 2)) / (count - 1)
}

function plotY(value: number, max: number) {
  const top = PAD_Y
  const base = HEIGHT - PAD_Y
  if (max <= 0) return base
  return base - (value / max) * (base - top)
}

function curve(points: { x: number; y: number }[]) {
  if (points.length === 0) return ""
  let path = `M ${points[0].x} ${points[0].y}`
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index]
    const next = points[index + 1]
    const mid = current.x + (next.x - current.x) / 2
    path += ` C ${mid} ${current.y}, ${mid} ${next.y}, ${next.x} ${next.y}`
  }
  return path
}

function labelIndexes(count: number, active: number) {
  if (count <= 8) return new Set(Array.from({ length: count }, (_, index) => index))
  const marks = new Set<number>([0, count - 1, active])
  const step = Math.ceil(count / 6)
  for (let index = 0; index < count; index += step) marks.add(index)
  return marks
}

export function MadeChart({
  points,
  unit,
  activeIndex,
  onActive,
}: {
  points: Point[]
  unit?: string
  activeIndex: number
  onActive: (index: number) => void
}) {
  const gradientId = useId().replace(/:/g, "")
  const max = points.reduce((highest, point) => Math.max(highest, point.value), 0)
  const drawn = points.map((point, index) => ({
    ...point,
    x: plotX(index, points.length),
    y: plotY(point.value, max),
  }))
  const active = drawn[Math.min(Math.max(activeIndex, 0), Math.max(drawn.length - 1, 0))]
  const line = max > 0 && drawn.length > 1 ? curve(drawn) : ""
  const area = line
    ? `${line} L ${drawn[drawn.length - 1].x} ${HEIGHT - PAD_Y} L ${drawn[0].x} ${HEIGHT - PAD_Y} Z`
    : ""
  const marks = labelIndexes(drawn.length, active ? drawn.indexOf(active) : 0)
  const guides = [0, 0.25, 0.5, 0.75, 1]

  const activeAt = drawn.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), drawn.length - 1)

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 pt-4">
      <div className="flex h-36 flex-col justify-between text-[10px] tabular-nums text-[var(--ink-soft)]">
        <span>{max > 0 ? figure(max) : "0"}</span>
        <span>{max > 0 ? figure(max / 2) : ""}</span>
        <span>0</span>
      </div>
      <div className="relative h-36 min-w-0">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--scheme)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--scheme)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {guides.map((share) => {
              const y = PAD_Y + (1 - share) * (HEIGHT - PAD_Y * 2)
              return (
                <line
                  key={share}
                  x1={PAD_X}
                  y1={y}
                  x2={WIDTH - PAD_X}
                  y2={y}
                  stroke="var(--line)"
                  strokeDasharray="3 3"
                />
              )
            })}
            {area ? <path d={area} fill={`url(#${gradientId})`} /> : null}
            {line ? (
              <path d={line} fill="none" stroke="var(--scheme)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            ) : null}
            {active && max > 0 ? (
              <>
                <line
                  x1={active.x}
                  y1={PAD_Y}
                  x2={active.x}
                  y2={HEIGHT - PAD_Y}
                  stroke="var(--scheme)"
                  strokeOpacity="0.45"
                  strokeDasharray="2 2"
                />
                <circle cx={active.x} cy={active.y} r="4" fill="var(--scheme)" stroke="var(--surface)" strokeWidth="2" />
              </>
            ) : null}
          </svg>
          {drawn.length > 0 ? (
            <div className="absolute inset-0 flex">
              {drawn.map((point, index) => (
                <button
                  key={point.date}
                  type="button"
                  className="h-full flex-1 cursor-pointer"
                  aria-label={`Made on ${dayLabel(point.date)}`}
                  onMouseEnter={() => onActive(index)}
                  onClick={() => onActive(index)}
                />
              ))}
            </div>
          ) : null}
          {active ? (
            <div
              className="pointer-events-none absolute -top-1 -translate-x-1/2 rounded-md border border-[var(--line)] bg-[var(--surface-3)] px-2 py-0.5 text-[10px] tabular-nums text-[var(--scheme)]"
              style={{ left: `${(active.x / WIDTH) * 100}%` }}
            >
              {figure(active.value)} {unit || "made"}
            </div>
          ) : null}
      </div>
      <div />
      <div className="relative mt-2 h-4">
        {drawn.map((point, index) => marks.has(index) ? (
          <span
            key={point.date}
            className={cn(
              "absolute -translate-x-1/2 text-[10px] tabular-nums text-[var(--ink-soft)]",
              index === activeAt && "font-medium text-[var(--scheme)]",
            )}
            style={{ left: `${(point.x / WIDTH) * 100}%` }}
          >
            {dayLabel(point.date)}
          </span>
        ) : null)}
      </div>
    </div>
  )
}
