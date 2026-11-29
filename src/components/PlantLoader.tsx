import { Loader2 } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"

export function CardListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4" role="status" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4 animate-rise stagger-${Math.min(i + 1, 5)}`}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <Skeleton className="h-12 w-full rounded-lg" />
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]" role="status">
      <div className="flex items-center gap-4 border-b border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} className={`h-3.5 ${c === 0 ? "w-32" : "w-20"}`} />
        ))}
      </div>
      <div className="divide-y divide-[var(--line)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3.5">
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton key={c} className={`h-3.5 ${c === 0 ? "w-40" : c === cols - 1 ? "w-16 ml-auto" : "w-24"}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4" role="status">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-3 animate-rise stagger-${Math.min(i + 1, 5)}`}>
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  )
}

export function PageLoading({
  label = "Loading",
  variant = "cards",
  count = 4,
  cols = 5,
}: {
  label?: string
  variant?: "cards" | "table" | "stats"
  count?: number
  cols?: number
}) {
  return (
    <div className="space-y-4" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {variant === "table"  ? <TableSkeleton rows={count} cols={cols} /> :
       variant === "stats"  ? <StatGridSkeleton count={count} /> :
                              <CardListSkeleton count={count} />}
    </div>
  )
}

export function FormBusy({ show, label = "Saving…" }: { show: boolean; label?: string }) {
  if (!show) return null
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center rounded-xl bg-[var(--canvas)]/75 backdrop-blur-2xs animate-fade-in">
      <div className="flex items-center gap-2.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-3">
        <Loader2 className="size-4 animate-spin text-[var(--scheme)]" />
        <span className="text-xs font-semibold text-[var(--ink-muted)]">{label}</span>
      </div>
    </div>
  )
}

export function PlantLoader() {
  return (
    <div role="status" className="fixed inset-0 grid place-items-center bg-[var(--canvas)] animate-fade-in">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div className="grid size-14 place-items-center rounded-xl border border-[var(--line-strong)] bg-[var(--scheme)] text-[var(--scheme-fg)] font-bold text-2xl">
            S
          </div>
          <span className="absolute -bottom-1 -right-1 size-4 grid place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)]">
            <span className="size-2 rounded-full bg-[var(--money-up)] animate-[pulse-dot_1.5s_ease-in-out_infinite]" />
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin text-[var(--scheme)]" />
          <span className="text-sm font-medium text-[var(--ink-muted)]">Loading workspace…</span>
        </div>
      </div>
    </div>
  )
}
