import { spanDays } from "@/components/floor/alerts"
import type { FloorEntry } from "@/components/floor/format"
import type { DepartmentSeries } from "@/components/floor/series"

export type TimeGrain = "hour" | "day" | "month"

export type YieldRow = { key: string; label: string; scrap: number | null }

export function timeGrain(from: string, to: string): TimeGrain {
  const span = spanDays(from, to)
  if (span <= 1) return "hour"
  if (span <= 31) return "day"
  return "month"
}

export function grainLabel(grain: TimeGrain): string {
  if (grain === "hour") return "Hours"
  if (grain === "month") return "Months"
  return "Days"
}

function scrapShare(made: number, scrap: number, sameUnit: boolean): number | null {
  if (!sameUnit || !(made > 0)) return null
  return (scrap / made) * 100
}

function dayRows(series: DepartmentSeries | undefined): YieldRow[] {
  const made = series?.made
  if (!made) return []
  const scrap = series?.scrap
  const same = scrap?.unit === made.unit
  const scrapByDate = new Map((scrap?.points ?? []).map((point) => [point.date, Number(point.quantity)]))
  return made.points.map((point) => ({
    key: point.date,
    label: String(Number(point.date.slice(8, 10))),
    scrap: scrapShare(Number(point.quantity), scrapByDate.get(point.date) ?? 0, same),
  }))
}

function monthRows(series: DepartmentSeries | undefined): YieldRow[] {
  const made = series?.made
  if (!made) return []
  const scrap = series?.scrap
  const same = scrap?.unit === made.unit
  const scrapByDate = new Map((scrap?.points ?? []).map((point) => [point.date, Number(point.quantity)]))
  const groups = new Map<string, { made: number; scrap: number }>()
  for (const point of made.points) {
    const key = point.date.slice(0, 7)
    const group = groups.get(key) ?? { made: 0, scrap: 0 }
    group.made += Number(point.quantity)
    group.scrap += scrapByDate.get(point.date) ?? 0
    groups.set(key, group)
  }
  return [...groups].map(([key, group]) => ({
    key,
    label: monthName(key),
    scrap: scrapShare(group.made, group.scrap, same),
  }))
}

function monthName(key: string): string {
  const [year, month] = key.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", {
    month: "short",
    timeZone: "UTC",
  })
}

function istHour(iso: string): number {
  const part = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(iso))
    .find((item) => item.type === "hour")
  return Number(part?.value ?? "0")
}

function hourShare(entries: FloorEntry[]): number | null {
  const made = new Map<string, number>()
  const scrap = new Map<string, number>()
  for (const entry of entries) {
    const output = Number(entry.output_quantity)
    if (output > 0 && entry.output_unit) {
      made.set(entry.output_unit, (made.get(entry.output_unit) ?? 0) + output)
    }
    const lost = Number(entry.scrap_quantity)
    const unit = entry.scrap_unit || entry.output_unit
    if (lost > 0 && unit) scrap.set(unit, (scrap.get(unit) ?? 0) + lost)
  }
  let unit: string | null = null
  let best = 0
  for (const [name, quantity] of made) {
    if (quantity > best) {
      best = quantity
      unit = name
    }
  }
  if (!unit) return null
  const matched = scrap.get(unit) ?? 0
  const otherScrap = [...scrap.keys()].some((name) => name !== unit)
  if (matched === 0 && otherScrap) return null
  return scrapShare(best, matched, true)
}

export function pointEntries(grain: TimeGrain, key: string, entries: FloorEntry[]): FloorEntry[] {
  if (grain === "hour") {
    const hour = Number(key)
    return entries.filter((entry) => istHour(entry.created_at) === hour)
  }
  if (grain === "month") return entries.filter((entry) => entry.entry_date.startsWith(key))
  return entries.filter((entry) => entry.entry_date === key)
}

export function scrapLeader(entries: FloorEntry[]): { name: string; quantity: number; unit: string } | null {
  const scores = new Map<string, { name: string; quantity: number; unit: string }>()
  for (const entry of entries) {
    const lost = Number(entry.scrap_quantity)
    const unit = entry.scrap_unit || entry.output_unit
    if (!(lost > 0) || !unit || unit !== entry.output_unit) continue
    const people = entry.workers.length > 0 ? entry.workers : [{ id: "", name: "Unassigned" }]
    for (const worker of people) {
      const current = scores.get(worker.name) ?? { name: worker.name, quantity: 0, unit }
      current.quantity += lost
      scores.set(worker.name, current)
    }
  }
  let best: { name: string; quantity: number; unit: string } | null = null
  for (const row of scores.values()) {
    if (!best || row.quantity > best.quantity) best = row
  }
  return best
}

function hourRows(entries: FloorEntry[]): YieldRow[] {
  const byHour = new Map<number, FloorEntry[]>()
  for (const entry of entries) {
    const hour = istHour(entry.created_at)
    const list = byHour.get(hour) ?? []
    list.push(entry)
    byHour.set(hour, list)
  }
  if (byHour.size === 0) return []
  const hours = [...byHour.keys()]
  const start = Math.min(...hours)
  const end = Math.max(...hours)
  const rows: YieldRow[] = []
  for (let hour = start; hour <= end; hour += 1) {
    rows.push({
      key: String(hour),
      label: String(hour),
      scrap: hourShare(byHour.get(hour) ?? []),
    })
  }
  return rows
}

export function yieldRows(
  grain: TimeGrain,
  series: DepartmentSeries | undefined,
  entries: FloorEntry[],
): YieldRow[] {
  if (grain === "hour") return hourRows(entries)
  if (grain === "month") return monthRows(series)
  return dayRows(series)
}
