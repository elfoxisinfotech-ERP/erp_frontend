import { DASH } from "@/components/people/personFigures"

export type MetricRow = { label: string; value: string; money?: boolean }
export type MetricGroup = { title: string; rows: MetricRow[] }

export function PersonMetrics({ groups }: { groups: MetricGroup[] }) {
  const visible = groups.filter((group) => group.rows.length > 0)
  return (
    <div className="grid gap-4">
      {visible.map((group) => (
        <section key={group.title} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2 className="text-[13px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">{group.title}</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {group.rows.map((row) => (
              <div key={row.label} className="grid gap-1">
                <dt className="text-[12px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">{row.label}</dt>
                <dd className="text-sm text-[var(--ink)]">
                  {row.money && row.value !== DASH ? <span className="money-figure">₹{row.value}</span> : row.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
