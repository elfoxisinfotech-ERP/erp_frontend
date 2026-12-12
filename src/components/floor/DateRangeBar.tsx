import { matchingPreset, presetRange, type DatePreset } from "@/components/floor/dates"
import { FilterPanel } from "@/components/plant-ui"
import { cn } from "@/lib/utils"

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
]

export function DateRangeBar({
  from,
  to,
  onChange,
  appearance = "legacy",
}: {
  from: string
  to: string
  onChange: (from: string, to: string) => void
  appearance?: "legacy" | "floor"
}) {
  const active = matchingPreset(from, to)
  const floor = appearance === "floor"
  const controls = (
    <>
      {PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-semibold",
            floor
              ? active === preset.id
                ? "bg-[var(--scheme)] text-white"
                : "text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
              : active === preset.id
                ? "bg-gray-900 text-white"
                : "text-gray-500 hover:bg-gray-50 hover:text-gray-900",
          )}
          onClick={() => {
            if (preset.id === "custom") return
            const range = presetRange(preset.id)
            onChange(range.from, range.to)
          }}
        >
          {preset.label}
        </button>
      ))}
      <label className={cn("flex items-center gap-1.5 text-[11px] font-semibold", floor ? "text-[var(--ink-soft)]" : "text-gray-500")}>
        From
        <input
          type="date"
          className={cn(
            "h-8 px-2 text-xs",
            floor
              ? "rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"
              : "rounded-xl border border-gray-200 bg-white text-gray-800",
          )}
          value={from}
          onChange={(event) => onChange(event.target.value, to < event.target.value ? event.target.value : to)}
        />
      </label>
      <label className={cn("flex items-center gap-1.5 text-[11px] font-semibold", floor ? "text-[var(--ink-soft)]" : "text-gray-500")}>
        To
        <input
          type="date"
          className={cn(
            "h-8 px-2 text-xs",
            floor
              ? "rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"
              : "rounded-xl border border-gray-200 bg-white text-gray-800",
          )}
          value={to}
          onChange={(event) => onChange(from, event.target.value < from ? from : event.target.value)}
        />
      </label>
    </>
  )
  if (floor) return <div className="flex flex-wrap items-center gap-1.5">{controls}</div>
  return <FilterPanel title="Range">{controls}</FilterPanel>
}
