export type ReportPeriod = "today" | "yesterday" | "week" | "days7" | "month" | "days30" | "year"

export type MadeSource = {
  made: { unit?: string; points: { date: string; quantity: string }[] } | null
}

export type MadePoint = { date: string; value: number }

export type MadeSeries = { unit: string; points: MadePoint[] }

function shiftDay(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function weekStart(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const sinceMonday = (weekday + 6) % 7
  return shiftDay(iso, -sinceMonday)
}

export function periodBounds(period: ReportPeriod, today: string) {
  if (period === "yesterday") {
    const day = shiftDay(today, -1)
    return { from: day, to: day }
  }
  if (period === "week") return { from: weekStart(today), to: today }
  if (period === "days7") return { from: shiftDay(today, -6), to: today }
  if (period === "month") return { from: `${today.slice(0, 8)}01`, to: today }
  if (period === "days30") return { from: shiftDay(today, -29), to: today }
  if (period === "year") return { from: `${today.slice(0, 4)}-01-01`, to: today }
  return { from: today, to: today }
}

function toPoints(totals: Map<string, number>): MadePoint[] {
  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, value]) => ({ date, value }))
}

export function sumMade(departments: MadeSource[]): MadeSeries {
  const byUnit = new Map<string, Map<string, number>>()
  for (const department of departments) {
    if (!department.made) continue
    const unit = department.made.unit ?? ""
    const totals = byUnit.get(unit) ?? new Map<string, number>()
    for (const point of department.made.points) {
      const quantity = Number(point.quantity)
      if (!Number.isFinite(quantity)) continue
      totals.set(point.date, (totals.get(point.date) ?? 0) + quantity)
    }
    byUnit.set(unit, totals)
  }
  let unit = ""
  let best = -1
  let chosen = new Map<string, number>()
  for (const [name, totals] of byUnit) {
    const total = [...totals.values()].reduce((sum, value) => sum + value, 0)
    if (total > best) {
      best = total
      unit = name
      chosen = totals
    }
  }
  return { unit, points: toPoints(chosen) }
}
