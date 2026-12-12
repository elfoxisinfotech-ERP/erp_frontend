import { dayLabel, shortUnit, type FloorEntry, type FloorSummary, type UnitTotal } from "@/components/floor/format"
import type { DepartmentSeries } from "@/components/floor/series"
import { grainLabel, timeGrain, type TimeGrain } from "@/components/floor/yield"

type DepartmentRow = FloorSummary["departments"][number]

export type DailyDepartmentPoint = {
  key: string
  label: string
  made: number
  scrap: number
  scrapPct: number | null
}

export type StaffMemberMetric = {
  name: string
  outputs: UnitTotal[]
  inputs: UnitTotal[]
  scraps: UnitTotal[]
  products: { name: string; unit: string; qty: number; scrapQty: number }[]
  primaryUnit: string
  primaryQty: number
  pacePerActiveDay: number
  activeDays: number
  entryCount: number
  scrapPct: number | null
  scrapSharePct: number | null
  status: "high_scrap" | "lagging" | "top_output" | "steady"
  statusLabel: string
}

export type ProductMetric = {
  name: string
  madeQty: number
  unit: string
  usedTotals: UnitTotal[]
  scrapQty: number
  scrapUnit: string
  scrapPct: number | null
  entryCount: number
}

function addToUnitMap(map: Map<string, { unit: string; qty: number }>, rawUnit: string | null | undefined, qty: number) {
  if (!(qty > 0)) return
  const unit = shortUnit(rawUnit) || (rawUnit ?? "").trim() || "units"
  const key = unit.toLowerCase()
  const existing = map.get(key)
  if (existing) {
    existing.qty += qty
  } else {
    map.set(key, { unit, qty })
  }
}

function mapToUnitTotals(map: Map<string, { unit: string; qty: number }>): UnitTotal[] {
  return [...map.values()]
    .sort((a, b) => b.qty - a.qty)
    .map((item) => ({
      unit: item.unit,
      quantity: String(Math.round(item.qty * 100) / 100),
    }))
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

export function availableOutputUnits(row: DepartmentRow, series: DepartmentSeries | undefined, entries: FloorEntry[]): string[] {
  const seen = new Map<string, string>()
  const push = (unit: string | null | undefined) => {
    const short = shortUnit(unit)
    if (!short) return
    const key = short.toLowerCase()
    if (!seen.has(key)) seen.set(key, short)
  }
  if (series?.made?.unit) push(series.made.unit)
  for (const item of row.output) push(item.unit)
  for (const entry of entries) push(entry.output_unit)
  return [...seen.values()]
}

export function buildDepartmentTrend(
  from: string,
  to: string,
  series: DepartmentSeries | undefined,
  entries: FloorEntry[],
  selectedUnit: string,
): { grain: TimeGrain; grainTitle: string; points: DailyDepartmentPoint[] } {
  const grain = timeGrain(from, to)
  const grainTitle = grainLabel(grain)
  const unitKey = selectedUnit.toLowerCase()

  const buckets = new Map<string, { label: string; made: number; scrap: number }>()

  const useSeries =
    grain !== "hour" &&
    series?.made &&
    shortUnit(series.made.unit).toLowerCase() === unitKey

  if (useSeries && series?.made) {
    const scrapSame = series.scrap && shortUnit(series.scrap.unit).toLowerCase() === unitKey
    const scrapByDate = new Map(
      (scrapSame ? series.scrap?.points ?? [] : []).map((point) => [point.date, Number(point.quantity)]),
    )
    for (const point of series.made.points) {
      const key = grain === "month" ? point.date.slice(0, 7) : point.date
      const label = grain === "month" ? point.date.slice(0, 7) : dayLabel(point.date)
      const current = buckets.get(key) ?? { label, made: 0, scrap: 0 }
      current.made += Number(point.quantity) || 0
      current.scrap += scrapByDate.get(point.date) ?? 0
      buckets.set(key, current)
    }
  } else {
    for (const entry of entries) {
      const outUnit = shortUnit(entry.output_unit).toLowerCase()
      const scrapUnit = shortUnit(entry.scrap_unit || entry.output_unit).toLowerCase()
      const outQty = outUnit === unitKey ? Number(entry.output_quantity) || 0 : 0
      const scrapQty = scrapUnit === unitKey ? Number(entry.scrap_quantity) || 0 : 0
      if (!(outQty > 0) && !(scrapQty > 0)) continue

      let key = entry.entry_date
      let label = dayLabel(entry.entry_date)
      if (grain === "hour") {
        const hour = istHour(entry.created_at)
        key = String(hour)
        label = `${String(hour).padStart(2, "0")}:00`
      } else if (grain === "month") {
        key = entry.entry_date.slice(0, 7)
        label = key
      }
      const current = buckets.get(key) ?? { label, made: 0, scrap: 0 }
      current.made += outQty
      current.scrap += scrapQty
      buckets.set(key, current)
    }
  }

  const sorted = [...buckets.entries()]
    .sort(([left], [right]) => (grain === "hour" ? Number(left) - Number(right) : left.localeCompare(right)))
    .map(([key, bucket]) => ({
      key,
      label: bucket.label,
      made: Math.round(bucket.made * 100) / 100,
      scrap: Math.round(bucket.scrap * 100) / 100,
      scrapPct: bucket.made > 0 ? Math.round((bucket.scrap / bucket.made) * 10000) / 100 : null,
    }))

  return { grain, grainTitle, points: sorted }
}

export function buildStaffScorecard(
  entries: FloorEntry[],
  row: DepartmentRow,
  standard: number,
  focusUnit: string,
): { workers: StaffMemberMetric[]; teamAvgOutput: number | null; teamAvgPace: number | null } {
  const focusKey = focusUnit.toLowerCase()
  const deptScrapByUnit = new Map<string, number>()
  for (const s of row.scrap) {
    const key = shortUnit(s.unit).toLowerCase()
    deptScrapByUnit.set(key, (deptScrapByUnit.get(key) ?? 0) + (Number(s.quantity) || 0))
  }

  type Acc = {
    name: string
    outMap: Map<string, { unit: string; qty: number }>
    inMap: Map<string, { unit: string; qty: number }>
    scrapMap: Map<string, { unit: string; qty: number }>
    products: Map<string, { name: string; unit: string; qty: number; scrapQty: number }>
    dates: Set<string>
    entryCount: number
  }

  const byWorker = new Map<string, Acc>()

  for (const entry of entries) {
    const names = entry.workers.length > 0 ? entry.workers.map((worker) => worker.name) : ["Unassigned"]
    const outQty = Number(entry.output_quantity) || 0
    const outUnit = shortUnit(entry.output_unit) || entry.output_unit
    const inQty = Number(entry.input_quantity) || 0
    const scrapQty = Number(entry.scrap_quantity) || 0
    const scrapUnit = shortUnit(entry.scrap_unit || entry.output_unit) || outUnit

    for (const name of names) {
      const acc = byWorker.get(name) ?? {
        name,
        outMap: new Map(),
        inMap: new Map(),
        scrapMap: new Map(),
        products: new Map(),
        dates: new Set<string>(),
        entryCount: 0,
      }
      acc.entryCount += 1
      acc.dates.add(entry.entry_date)
      addToUnitMap(acc.outMap, outUnit, outQty)
      addToUnitMap(acc.inMap, entry.input_unit, inQty)
      addToUnitMap(acc.scrapMap, scrapUnit, scrapQty)

      const prodKey = `${entry.output_name}::${outUnit.toLowerCase()}`
      const prod = acc.products.get(prodKey) ?? {
        name: entry.output_name,
        unit: outUnit,
        qty: 0,
        scrapQty: 0,
      }
      prod.qty += outQty
      if (scrapUnit.toLowerCase() === outUnit.toLowerCase()) {
        prod.scrapQty += scrapQty
      }
      acc.products.set(prodKey, prod)
      byWorker.set(name, acc)
    }
  }

  const draft = [...byWorker.values()].map((acc) => {
    const outputs = mapToUnitTotals(acc.outMap)
    const inputs = mapToUnitTotals(acc.inMap)
    const scraps = mapToUnitTotals(acc.scrapMap)

    const focusOut = focusKey ? acc.outMap.get(focusKey)?.qty ?? 0 : outputs[0] ? Number(outputs[0].quantity) : 0
    const primaryUnit = focusKey
      ? acc.outMap.get(focusKey)?.unit ?? focusUnit
      : outputs[0]?.unit ?? ""

    // Compute scrap % on the worker's highest-rate matching output/scrap unit
    let worstScrapPct: number | null = null
    let topSharePct: number | null = null
    for (const [uKey, sInfo] of acc.scrapMap) {
      const oInfo = acc.outMap.get(uKey)
      if (oInfo && oInfo.qty > 0) {
        const pct = Math.round((sInfo.qty / oInfo.qty) * 10000) / 100
        if (worstScrapPct == null || pct > worstScrapPct) worstScrapPct = pct
      }
      const deptTotalScrap = deptScrapByUnit.get(uKey) ?? 0
      if (deptTotalScrap > 0) {
        const share = Math.round((sInfo.qty / deptTotalScrap) * 1000) / 10
        if (topSharePct == null || share > topSharePct) topSharePct = share
      }
    }

    const activeDays = acc.dates.size
    const pacePerActiveDay = activeDays > 0 ? Math.round((focusOut / activeDays) * 100) / 100 : 0

    return {
      name: acc.name,
      outputs,
      inputs,
      scraps,
      products: [...acc.products.values()].sort((a, b) => b.qty - a.qty),
      primaryUnit,
      primaryQty: Math.round(focusOut * 100) / 100,
      pacePerActiveDay,
      activeDays,
      entryCount: acc.entryCount,
      scrapPct: worstScrapPct,
      scrapSharePct: topSharePct,
    }
  })

  const peersWithFocusOutput = draft.filter((worker) => worker.primaryQty > 0 && worker.name !== "Unassigned")
  const teamAvgOutput =
    peersWithFocusOutput.length > 0
      ? Math.round(
          (peersWithFocusOutput.reduce((sum, worker) => sum + worker.primaryQty, 0) / peersWithFocusOutput.length) * 100,
        ) / 100
      : null
  const teamAvgPace =
    peersWithFocusOutput.length > 0
      ? Math.round(
          (peersWithFocusOutput.reduce((sum, worker) => sum + worker.pacePerActiveDay, 0) / peersWithFocusOutput.length) *
            100,
        ) / 100
      : null
  const maxFocusQty = peersWithFocusOutput.reduce((best, worker) => Math.max(best, worker.primaryQty), 0)

  const workers: StaffMemberMetric[] = draft.map((worker) => {
    const isHighScrap = worker.scrapPct != null && worker.scrapPct > standard
    const isLagging =
      peersWithFocusOutput.length >= 2 &&
      worker.name !== "Unassigned" &&
      ((teamAvgOutput != null && worker.primaryQty < teamAvgOutput * 0.7) ||
        (teamAvgPace != null && worker.pacePerActiveDay < teamAvgPace * 0.7))
    const isTop =
      !isHighScrap &&
      !isLagging &&
      peersWithFocusOutput.length >= 2 &&
      worker.primaryQty > 0 &&
      worker.primaryQty === maxFocusQty

    let status: StaffMemberMetric["status"] = "steady"
    let statusLabel = "Steady"
    if (isHighScrap) {
      status = "high_scrap"
      statusLabel = "High scrap"
    } else if (isLagging) {
      status = "lagging"
      statusLabel = "Lagging"
    } else if (isTop) {
      status = "top_output"
      statusLabel = "Top output"
    }

    return {
      ...worker,
      status,
      statusLabel,
    }
  })

  return { workers, teamAvgOutput, teamAvgPace }
}

export function buildProductBreakdown(entries: FloorEntry[]): ProductMetric[] {
  const byProduct = new Map<
    string,
    {
      name: string
      unit: string
      madeQty: number
      usedMap: Map<string, { unit: string; qty: number }>
      scrapQty: number
      scrapUnit: string
      entryCount: number
    }
  >()

  for (const entry of entries) {
    const unit = shortUnit(entry.output_unit) || entry.output_unit
    const key = `${entry.output_name}::${unit.toLowerCase()}`
    const current = byProduct.get(key) ?? {
      name: entry.output_name,
      unit,
      madeQty: 0,
      usedMap: new Map(),
      scrapQty: 0,
      scrapUnit: unit,
      entryCount: 0,
    }
    current.madeQty += Number(entry.output_quantity) || 0
    current.entryCount += 1
    addToUnitMap(current.usedMap, entry.input_unit, Number(entry.input_quantity) || 0)
    const sQty = Number(entry.scrap_quantity) || 0
    if (sQty > 0) {
      current.scrapQty += sQty
      current.scrapUnit = shortUnit(entry.scrap_unit || entry.output_unit) || unit
    }
    byProduct.set(key, current)
  }

  return [...byProduct.values()]
    .sort((a, b) => b.madeQty - a.madeQty)
    .map((item) => {
      const sameUnit = item.scrapUnit.toLowerCase() === item.unit.toLowerCase()
      return {
        name: item.name,
        madeQty: Math.round(item.madeQty * 100) / 100,
        unit: item.unit,
        usedTotals: mapToUnitTotals(item.usedMap),
        scrapQty: Math.round(item.scrapQty * 100) / 100,
        scrapUnit: item.scrapUnit,
        scrapPct: sameUnit && item.madeQty > 0 ? Math.round((item.scrapQty / item.madeQty) * 10000) / 100 : null,
        entryCount: item.entryCount,
      }
    })
}
