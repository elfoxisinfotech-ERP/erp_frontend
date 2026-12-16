export const DASH = "—"

function day(value: string): number {
  return Date.parse(`${value.slice(0, 10)}T00:00:00Z`)
}

export function tenureDays(startedOn: string, today: string, endedOn: string | null): number | null {
  const start = day(startedOn)
  const end = day(endedOn ?? today)
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  return Math.round((end - start) / 86_400_000)
}

export function attendanceRate(present: number, half: number, absent: number): number | null {
  const marked = present + half + absent
  if (marked === 0) return null
  return ((present + half * 0.5) / marked) * 100
}

export function laborCostPerUnit(
  gross: number,
  units: { unit: string; quantity: number }[],
): number | null {
  if (units.length !== 1 || units[0].quantity === 0) return null
  return gross / units[0].quantity
}
