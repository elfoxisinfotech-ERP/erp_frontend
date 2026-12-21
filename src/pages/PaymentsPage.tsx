import { useEffect, useState } from "react"
import { Check } from "lucide-react"

import { PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle } from "@/components/plant-ui"
import { api, errorMessage, rupees } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useRefreshWhenShown } from "@/lib/visible"

type LedgerRow = {
  paid_on: string
  paid_at: string | null
  transaction_id: string
  party: string
  name: string
  gst_number: string
  side: string
  amount: string
  outstanding: string
  status: string
}

type Book = "gst" | "non_gst"
type Duration = "days7" | "days30" | "all"

const DURATIONS: { id: Duration; label: string }[] = [
  { id: "days7", label: "7D" },
  { id: "days30", label: "30D" },
  { id: "all", label: "All" },
]

export function PaymentsPage() {
  const [book, setBook] = useState<Book>("gst")
  const [duration, setDuration] = useState<Duration>("all")
  const [rows, setRows] = useState<LedgerRow[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  async function load() {
    const params = new URLSearchParams({ book, duration, sort: "date" })
    const body = await api<{ rows: LedgerRow[] } | LedgerRow[]>(`/api/payments/ledger?${params}`)
    setRows(Array.isArray(body) ? [] : body.rows)
    setError("")
  }

  useEffect(() => {
    setLoading(true)
    void load()
      .catch((caught) => setError(errorMessage(caught)))
      .finally(() => setLoading(false))
  }, [book, duration])

  useRefreshWhenShown("/payments", load, (caught) => setError(errorMessage(caught)))

  return (
    <div className="page-live min-w-0">
      <PageTitle title="Payments" hint="Money received, money sent, and what is still open." />
      {error ? <div className="mt-4"><Notice>{error}</Notice></div> : null}
      <section className="mt-6 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-baseline gap-3">
            <h2 className="text-base font-medium tracking-tight text-[var(--ink)]">Payments</h2>
            <span className="text-sm text-[var(--ink-soft)]">
              {loading ? "…" : `${rows.length} ${rows.length === 1 ? "payment" : "payments"}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PillGroup
              value={book}
              options={[
                { id: "gst", label: "GST" },
                { id: "non_gst", label: "Non-GST" },
              ]}
              onChange={setBook}
            />
            <PillGroup value={duration} options={DURATIONS} onChange={setDuration} />
          </div>
        </header>
        {loading ? <div className="border-t border-[var(--line)] px-5 py-6"><PageLoading variant="table" count={5} cols={8} /></div> : null}
        {!loading && rows.length === 0 ? (
          <p className="border-t border-[var(--line)] px-5 py-8 text-sm text-[var(--ink-soft)]">
            No payment entries recorded yet. Entries will appear here once transactions are added on this server.
          </p>
        ) : null}
        {!loading && rows.length > 0 ? (
          <div className="overflow-x-auto border-t border-[var(--line)]">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="text-left text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Transaction</th>
                  <th className="px-3 py-3 font-medium">Client</th>
                  <th className="px-3 py-3 font-medium">GST</th>
                  <th className="px-3 py-3 font-medium">Side</th>
                  <th className="px-3 py-3 text-right font-medium">Amount</th>
                  <th className="px-3 py-3 text-right font-medium">Outstanding</th>
                  <th className="px-5 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.transaction_id || row.name}-${row.paid_on}-${index}`} className="border-t border-[var(--line)]">
                    <td className="whitespace-nowrap px-5 py-3.5 text-[var(--ink-muted)]">{when(row)}</td>
                    <td className="max-w-[10rem] truncate px-3 py-3.5 font-mono text-xs text-[var(--ink-soft)]" title={row.transaction_id || undefined}>
                      {row.transaction_id || "—"}
                    </td>
                    <td className="px-3 py-3.5 font-medium text-[var(--ink)]">{row.name}</td>
                    <td className="px-3 py-3.5 text-[var(--ink-muted)]">{row.gst_number || "—"}</td>
                    <td className="px-3 py-3.5"><SideMark side={row.side} /></td>
                    <td className="px-3 py-3.5 text-right"><Amount row={row} /></td>
                    <td className="px-3 py-3.5 text-right">
                      <span className="money-figure text-sm">{rupees(row.outstanding)}</span>
                      {Number(row.outstanding) > 0 ? (
                        <span className="mt-1 block text-[11px] text-[var(--ink-soft)]">
                          {row.party === "supplier" ? "Yet to give" : "Yet to receive"}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5 text-right"><StatusMark status={row.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  )
}

function PillGroup<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (next: T) => void
}) {
  return (
    <div className="flex items-center rounded-full border border-[var(--line)] bg-[var(--canvas)] p-0.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={cn(
            "h-7 rounded-full px-3 text-xs font-medium",
            value === option.id
              ? "bg-[var(--surface-3)] text-[var(--ink)]"
              : "text-[var(--ink-soft)] hover:text-[var(--ink)]",
          )}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function SideMark({ side }: { side: string }) {
  if (side === "credit") return <span className="money-up text-xs font-medium">Credit</span>
  if (side === "debit") return <span className="money-down text-xs font-medium">Debit</span>
  return <span className="text-xs text-[var(--ink-soft)]">—</span>
}

function StatusMark({ status }: { status: string }) {
  if (status === "settled") {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-xs text-[var(--ink-soft)]">
        <Check className="size-3.5" />
        Settled
      </span>
    )
  }
  return (
    <span className="inline-flex items-center justify-end gap-1.5 text-xs text-[var(--ink-muted)]">
      <span className="size-1.5 rounded-full bg-[var(--ink-soft)]" />
      Open
    </span>
  )
}

function Amount({ row }: { row: LedgerRow }) {
  if (row.side === "open") return <span className="text-[var(--ink-soft)]">—</span>
  if (row.side === "debit") return <span className="money-down tabular-nums">−{rupees(row.amount)}</span>
  return <span className="money-up tabular-nums">+{rupees(row.amount)}</span>
}

function when(row: LedgerRow) {
  const source = row.paid_at || row.paid_on
  const parsed = new Date(row.paid_at ? source : `${row.paid_on}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return row.paid_on
  const date = parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  if (!row.paid_at) return date
  const time = parsed.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
  return `${date}, ${time}`
}
