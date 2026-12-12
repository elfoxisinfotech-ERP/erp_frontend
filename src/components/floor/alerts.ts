import { amount, shortUnit, type FloorSummary, type ScrapRate } from "@/components/floor/format"

type DepartmentRow = FloorSummary["departments"][number]

export type DepartmentSeverity = "critical" | "warning" | "healthy" | "idle"

export type DepartmentInsight = {
  severity: DepartmentSeverity
  badgeText: string
  scrapMax: number | null
  overStandard: boolean
  alert: string | null
  shortInsight: string | null
  priorityRank: number
}

export function spanDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 1
  return Math.round((end - start) / 86_400_000) + 1
}

export function highestScrap(rates: ScrapRate[]): number | null {
  let best: number | null = null
  for (const rate of rates) {
    if (rate.percent == null) continue
    const value = Number(rate.percent)
    if (!Number.isFinite(value)) continue
    if (best == null || value > best) best = value
  }
  return best
}

function figure(value: number): string {
  return amount(Math.round(value * 100) / 100)
}

export function floorAlert(input: {
  rates: ScrapRate[]
  standard: number
  otherPercents: (number | null)[]
  madePoints: { quantity: string }[] | null
  madeUnit: string | null
  previousMade: number
  previousDays: number
  person: string | null
}): string | null {
  const over = input.rates
    .map((rate) => (rate.percent == null ? null : Number(rate.percent)))
    .filter((value): value is number => value != null && Number.isFinite(value) && value > input.standard)
    .sort((left, right) => right - left)
  const who = input.person ? ` ${input.person} has the most scrap.` : ""
  if (over.length > 0) {
    return `Scrap is ${figure(over[0])}% against a ${figure(input.standard)}% standard.${who}`
  }
  const mine = highestScrap(input.rates)
  const others = input.otherPercents
  if (mine != null && others.length > 0 && others.every((other) => other == null || mine > other)) {
    return `Highest scrap on the floor at ${figure(mine)}%.${who}`
  }
  const points = input.madePoints
  if (!points?.length || !input.madeUnit || input.previousMade <= 0 || input.previousDays <= 0) return null
  const perDay = points.reduce((sum, point) => sum + Number(point.quantity), 0) / points.length
  const before = input.previousMade / input.previousDays
  if (perDay >= before) return null
  const unitLabel = shortUnit(input.madeUnit) || input.madeUnit
  return `Made ${figure(perDay)} ${unitLabel} a day, below last month's ${figure(before)} ${unitLabel}.`
}

export function departmentInsight(input: {
  row: DepartmentRow
  standard: number
  otherPercents: (number | null)[]
  madePoints: { quantity: string }[] | null
  madeUnit: string | null
  previousMade: number
  previousDays: number
  person: string | null
}): DepartmentInsight {
  const scrapMax = highestScrap(input.row.scrap_pct)
  const overStandard = scrapMax != null && scrapMax > input.standard
  const alert = floorAlert({
    rates: input.row.scrap_pct,
    standard: input.standard,
    otherPercents: input.otherPercents,
    madePoints: input.madePoints,
    madeUnit: input.madeUnit,
    previousMade: input.previousMade,
    previousDays: input.previousDays,
    person: input.person,
  })

  if (overStandard && scrapMax != null) {
    return {
      severity: "critical",
      badgeText: `${figure(scrapMax)}% scrap`,
      scrapMax,
      overStandard: true,
      alert,
      shortInsight: input.person ? `Top scrap: ${input.person}` : `Above ${figure(input.standard)}% scrap standard`,
      priorityRank: 0,
    }
  }

  const mine = scrapMax
  const isFloorMax =
    mine != null &&
    input.otherPercents.length > 0 &&
    input.otherPercents.every((other) => other == null || mine > other)

  if (isFloorMax && mine != null) {
    return {
      severity: "warning",
      badgeText: `Top scrap · ${figure(mine)}%`,
      scrapMax,
      overStandard: false,
      alert,
      shortInsight: input.person ? `Top scrap: ${input.person}` : "Highest scrap on the floor",
      priorityRank: 1,
    }
  }

  const points = input.madePoints
  if (points?.length && input.madeUnit && input.previousMade > 0 && input.previousDays > 0) {
    const perDay = points.reduce((sum, point) => sum + Number(point.quantity), 0) / points.length
    const before = input.previousMade / input.previousDays
    if (perDay < before) {
      const unitLabel = shortUnit(input.madeUnit) || input.madeUnit
      return {
        severity: "warning",
        badgeText: "Below pace",
        scrapMax,
        overStandard: false,
        alert,
        shortInsight: `Pace: ${figure(perDay)} ${unitLabel}/day (was ${figure(before)}/day)`,
        priorityRank: 1,
      }
    }
  }

  const active = input.row.entries > 0 || input.row.open_jobs > 0
  return {
    severity: active ? "healthy" : "idle",
    badgeText: active ? "On target" : "Idle",
    scrapMax,
    overStandard: false,
    alert,
    shortInsight: null,
    priorityRank: active ? 2 : 3,
  }
}
