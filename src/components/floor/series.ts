export type SeriesPoint = { date: string; quantity: string }

export type MetricSeries = { unit: string; points: SeriesPoint[] }

export type DepartmentSeries = {
  operation_id: string
  name: string
  default_scrap_percent: string
  made: MetricSeries | null
  used: MetricSeries | null
  scrap: MetricSeries | null
  previous_month_made: string
  top_scrap_worker: string | null
}

export type FloorSeries = {
  date_from: string
  date_to: string
  previous_from: string
  previous_to: string
  departments: DepartmentSeries[]
}

export function parseDept(dept: string): "all" | string[] {
  if (!dept || dept === "all") return "all"
  const ids = dept.split(",").map((item) => item.trim()).filter(Boolean)
  return ids.length === 0 ? "all" : ids
}
