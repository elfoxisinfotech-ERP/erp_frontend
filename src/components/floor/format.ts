export type UnitTotal = { unit: string; quantity: string }
export type ScrapRate = { unit: string; percent: string | null }

type FloorWorker = { id: string; name: string }

export type FloorEntry = {
  id: string
  entry_date: string
  operation_id: string
  operation_name: string
  workers: FloorWorker[]
  output_name: string
  output_quantity: string
  output_unit: string
  output_product_id: string | null
  input_name: string | null
  input_quantity: string | null
  input_unit: string | null
  input_product_id: string | null
  input_raw_material_id: string | null
  scrap_quantity: string
  scrap_unit: string | null
  notes: string | null
  from_job: boolean
  job_id: string | null
  created_by_name: string | null
  created_at: string
}

type DepartmentSummary = {
  operation_id: string
  name: string
  entries: number
  workers: number
  open_jobs: number
  output: UnitTotal[]
  used: UnitTotal[]
  scrap: UnitTotal[]
  scrap_pct: ScrapRate[]
  people: { worker_id: string; name: string; made: UnitTotal[] }[]
}

export type FloorSummary = {
  date_from: string
  date_to: string
  departments: DepartmentSummary[]
}

const UNIT_SHORTCUTS: Record<string, string> = {
  kilogram: "kg",
  kilograms: "kg",
  kg: "kg",
  kgs: "kg",
  gram: "g",
  grams: "g",
  gm: "g",
  gms: "g",
  piece: "pcs",
  pieces: "pcs",
  pc: "pcs",
  pcs: "pcs",
  unit: "units",
  units: "units",
  liter: "L",
  liters: "L",
  litre: "L",
  litres: "L",
  l: "L",
  milliliter: "mL",
  milliliters: "mL",
  millilitre: "mL",
  millilitres: "mL",
  ml: "mL",
  meter: "m",
  meters: "m",
  metre: "m",
  metres: "m",
  m: "m",
  ton: "t",
  tons: "t",
  tonne: "t",
  tonnes: "t",
}

export function shortUnit(unit: string | null | undefined): string {
  const raw = (unit ?? "").trim()
  if (!raw) return ""
  return UNIT_SHORTCUTS[raw.toLowerCase()] ?? raw
}

export function pluralCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? singular : plural}`
}

export function amount(value: string | number | null | undefined): string {
  if (value == null || value === "") return "0"
  const number = Number(value)
  if (!Number.isFinite(number)) return String(value)
  return number.toLocaleString("en-IN", { maximumFractionDigits: 2 })
}

export function totals(rows: UnitTotal[] | undefined): string {
  if (!rows?.length) return "—"
  return rows.map((row) => `${amount(row.quantity)} ${shortUnit(row.unit)}`.trim()).join(" · ")
}

export function aggregateUnitTotals(groups: (UnitTotal[] | undefined)[]): UnitTotal[] {
  const byUnit = new Map<string, { unit: string; total: number }>()
  for (const list of groups) {
    if (!list) continue
    for (const row of list) {
      const qty = Number(row.quantity)
      if (!Number.isFinite(qty) || qty === 0) continue
      const label = shortUnit(row.unit) || row.unit
      const key = label.toLowerCase()
      const current = byUnit.get(key)
      if (current) {
        current.total += qty
      } else {
        byUnit.set(key, { unit: label, total: qty })
      }
    }
  }
  return [...byUnit.values()].map((entry) => ({
    unit: entry.unit,
    quantity: String(Math.round(entry.total * 100) / 100),
  }))
}

export function scrapLabel(scrap: UnitTotal[] | undefined, rates: ScrapRate[] | undefined): string {
  if (!scrap?.length) return "—"
  return scrap
    .map((row) => {
      const rate = rates?.find((item) => item.unit === row.unit && item.percent != null)
      const pct = rate ? ` (${amount(rate.percent)}%)` : ""
      return `${amount(row.quantity)} ${shortUnit(row.unit)}${pct}`.trim()
    })
    .join(" · ")
}

export function dayLabel(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number)
  if (!year || !month || !day) return iso
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}
