import { DateRangeBar } from "@/components/floor/DateRangeBar"

const SORTS = [
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["deadline", "Deadline"],
  ["quantity", "Quantity"],
  ["stage", "Workflow stage"],
  ["complete", "Most complete first"],
] as const

const selectClass = "h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)]"

export function FloorFilters({
  from,
  to,
  onRange,
}: {
  from: string
  to: string
  onRange: (from: string, to: string) => void
}) {
  return (
    <section className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Range</p>
      <div className="mt-2">
        <DateRangeBar from={from} to={to} onChange={onRange} appearance="floor" />
      </div>
    </section>
  )
}

export function QueueControls({
  sortBy,
  onSort,
  status,
  onStatus,
  counts,
}: {
  sortBy: string
  onSort: (sort: string) => void
  status: string
  onStatus: (status: string) => void
  counts: Record<string, number>
}) {
  const statuses = [
    ["all", `All (${counts.all ?? 0})`],
    ["pending", `Pending (${counts.pending ?? 0})`],
    ["in_progress", `In Progress (${counts.in_progress ?? 0})`],
    ["awaiting_approval", `Awaiting (${counts.awaiting_approval ?? 0})`],
    ["completed", `Completed (${counts.completed ?? 0})`],
    ["cancelled", `Cancelled (${counts.cancelled ?? 0})`],
  ] as const

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-2">
        <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Sort</span>
        <select className={selectClass} value={sortBy} onChange={(event) => onSort(event.target.value)}>
          {SORTS.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-2">
        <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Status</span>
        <select className={selectClass} value={status} onChange={(event) => onStatus(event.target.value)}>
          {statuses.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
