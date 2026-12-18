import type { ReactNode } from "react"
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

export type Amount = string | number | null

export type ItemHold = { quantity: Amount; department: string; job_name: string; job_id: string | null }
export type ItemMove = { at: string; quantity: Amount; reason: string; who: string; note: string | null }
export type ItemPrice = { at: string; price: Amount }
export type ItemBalance = { day: string; quantity: Amount }
export type ItemSupplier = {
  name: string
  price: Amount
  share: Amount
  lead_days: Amount
  received_share: Amount
  failed_share: Amount
}
export type ItemOpen = { at: string; supplier: string; quantity: Amount }
export type ItemCustomer = { name: string; quantity: Amount; price: Amount; usual_price: Amount }
export type ItemScrap = { department: string; scrap_qty: Amount; standard_percent: Amount }
export type ItemEstimate = {
  daily_use: Amount
  days_of_supply: Amount
  days_to_minimum: Amount
  lead_days: Amount
  buy_qty: Amount
  note: string | null
}

export type ItemRecord = {
  id: string
  name: string
  unit: string
  category: string
  kind: "material" | "product"
  show_customers: boolean
  show_output: boolean
  on_hand: Amount
  available: Amount
  held: Amount
  minimum: Amount
  short_by: Amount
  in_use: boolean
  holds: ItemHold[]
  recent_use: Amount
  prior_use: Amount
  days_since_move: number | null
  days_at_zero: number
  estimate: ItemEstimate
  last_buy: Amount
  average_buy: Amount
  last_sell: Amount
  usual_sell: Amount
  stock_value: Amount
  gst_spent: Amount
  plain_spent: Amount
  prices: ItemPrice[]
  suppliers: ItemSupplier[]
  open_orders: ItemOpen[]
  received_count: number
  failed_count: number
  open_count: number
  customers: ItemCustomer[]
  units_made: Amount
  qty_in: Amount
  qty_out: Amount
  last_receipt: string | null
  last_issue: string | null
  balances: ItemBalance[]
  use_points: ItemBalance[]
  moves: ItemMove[]
  scrap: ItemScrap[]
  worst_department: string | null
  good_pieces: Amount
  pieces_started: Amount
}

function shown(value: Amount | number | undefined) {
  if (value === null || value === undefined || value === "") return "—"
  return String(value)
}

function when(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })
}

function dayLabel(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number)
    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-IN", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    })
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })
}

function rupee(value: Amount) {
  if (value === null) return <span className="text-[var(--ink-muted)]">—</span>
  return <span className="money-figure">₹{value}</span>
}

function apart(last: Amount, average: Amount) {
  if (last === null || average === null) return null
  const gap = Number(last) - Number(average)
  if (!Number.isFinite(gap) || gap === 0) return null
  const up = gap > 0
  return (
    <span className={up ? "money-up" : "money-down"}>
      {up ? "Above" : "Below"} the average by ₹{Math.abs(gap).toFixed(2)}
    </span>
  )
}

const BATTERY_SCALE = 10

function stockFill(onHand: number, minimum: number) {
  if (onHand < minimum) return "#f47067"
  if (minimum > 0 && onHand < minimum * 2) return "#e6b325"
  return "#27a644"
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{label}</p>
      <p className={cn("mt-2 text-lg font-medium", tone ?? "text-[var(--ink)]")}>{value}</p>
    </div>
  )
}

function Heading({ children }: { children: string }) {
  return <h2 className="text-[13px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{children}</h2>
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[var(--ink-muted)]">{children}</p>
}

export function ItemRecordView({ record }: { record: ItemRecord }) {
  const short = Number(record.short_by) > 0
  const supply = record.suppliers.length > 0 || record.received_count + record.failed_count + record.open_count > 0
  const loss = record.scrap.length > 0 || record.show_output
  return (
    <div className="grid gap-8">
      <section className="grid gap-3">
        <Heading>Here now</Heading>
        <Quiet>{record.category} · {record.unit}</Quiet>
        <StockGauge record={record} short={short} />
        <Holds holds={record.holds} />
      </section>
      <Movement record={record} />
      <Estimate record={record} />
      <Money record={record} />
      {supply ? <Supply record={record} /> : null}
      {record.show_customers ? <Customers record={record} /> : null}
      <Flow record={record} />
      <Handling moves={record.moves} />
      {loss ? <Loss record={record} /> : null}
    </div>
  )
}

function Holds({ holds }: { holds: ItemHold[] }) {
  if (holds.length === 0) return <Quiet>Nothing is holding this stock.</Quiet>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Department</TableHead>
          <TableHead>Job</TableHead>
          <TableHead className="text-center">Held</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {holds.map((hold) => (
          <TableRow key={`${hold.job_id ?? hold.job_name}-${hold.department}`}>
            <TableCell>{hold.department}</TableCell>
            <TableCell>{hold.job_name}</TableCell>
            <TableCell className="text-center">{shown(hold.quantity)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function StockGauge({ record, short }: { record: ItemRecord; short: boolean }) {
  const onHand = Number(record.on_hand) || 0
  const minimum = Number(record.minimum) || 0
  const scale = minimum > 0 ? minimum * BATTERY_SCALE : Math.max(onHand, 1)
  const fill = Math.min(Math.max(onHand / scale, 0), 1)
  const mark = minimum > 0 ? Math.min(minimum / scale, 1) : null
  return (
    <div className="flex items-stretch gap-6 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6">
      <div className="grid flex-1 gap-4 sm:grid-cols-2">
        <GaugeFact label="On hand" value={shown(record.on_hand)} />
        <GaugeFact label="Available" value={shown(record.available)} />
        <GaugeFact label="Minimum" value={shown(record.minimum)} />
        <GaugeFact label="Short of minimum" value={shown(record.short_by)} tone={short ? "text-[#f47067]" : undefined} />
      </div>
      <div className="flex items-stretch gap-2">
        <div className="flex h-40 flex-col justify-between text-[11px] font-medium text-[var(--ink-soft)]">
          <span>{shown(scale)}</span>
          <span>0</span>
        </div>
        <div className="relative h-40 w-12 rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-1">
          <div className="relative h-full">
            <div
              className="absolute inset-x-0 bottom-0 rounded-sm"
              style={{ height: `${fill * 100}%`, background: stockFill(onHand, minimum) }}
            />
            {mark === null ? null : (
              <div
                className="absolute inset-x-0 border-t border-dashed border-[#8f1d24]"
                style={{ bottom: `${mark * 100}%` }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function GaugeFact({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">{label}</p>
      <p className={cn("mt-2 text-lg font-medium", tone ?? "text-[var(--ink)]")}>{value}</p>
    </div>
  )
}

function Movement({ record }: { record: ItemRecord }) {
  const points = record.use_points.map((point) => ({ label: dayLabel(point.day), quantity: Number(point.quantity) }))
  return (
    <section className="grid gap-3">
      <Heading>How it has been used</Heading>
      <Series points={points} />
      <p className="text-sm text-[var(--ink-muted)]">
        Last 30 days {shown(record.recent_use)}. The 30 before {shown(record.prior_use)}. Days since a movement {shown(record.days_since_move)}. Days at zero {record.days_at_zero}.
      </p>
    </section>
  )
}

function Estimate({ record }: { record: ItemRecord }) {
  const estimate = record.estimate
  const buy = estimate.buy_qty
  return (
    <section className="grid gap-3 rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-4">
      <Heading>Estimate</Heading>
      <Quiet>From the last 90 days. This sits apart from the counted stock above.</Quiet>
      {estimate.note ? <Quiet>{estimate.note}</Quiet> : null}
      {estimate.note ? null : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Figure label="Average daily use" value={shown(estimate.daily_use)} />
          <Figure label="Days of supply" value={shown(estimate.days_of_supply)} />
          <Figure label="Days to minimum" value={shown(estimate.days_to_minimum)} />
          <Figure label="Usual lead time" value={estimate.lead_days === null ? "—" : `${shown(estimate.lead_days)} days`} />
        </div>
      )}
      {buy === null || estimate.note ? null : Number(buy) > 0 ? (
        <Quiet>Buy {shown(buy)} {record.unit} to cover the usual lead time.</Quiet>
      ) : (
        <Quiet>The usual lead time is already covered.</Quiet>
      )}
    </section>
  )
}

function Money({ record }: { record: ItemRecord }) {
  const priced = record.last_buy !== null || record.stock_value !== null || record.prices.length > 0
  if (!priced && record.gst_spent === null) return null
  return (
    <section className="grid gap-3">
      <Heading>What it is worth</Heading>
      <div className="flex flex-wrap items-end gap-6">
        <div className="grid gap-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Last buy</p>
          {rupee(record.last_buy)}
        </div>
        <div className="grid gap-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Average buy</p>
          {rupee(record.average_buy)}
        </div>
        <div className="grid gap-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Stock value</p>
          {rupee(record.stock_value)}
        </div>
        {record.show_customers ? (
          <div className="grid gap-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Last sell</p>
            {rupee(record.last_sell)}
          </div>
        ) : null}
      </div>
      {apart(record.last_buy, record.average_buy)}
      <div className="flex flex-wrap gap-6">
        {record.gst_spent !== null ? <p className="text-sm text-[var(--ink-muted)]">GST spent {rupee(record.gst_spent)}</p> : null}
        {record.plain_spent !== null ? <p className="text-sm text-[var(--ink-muted)]">Non-GST spent {rupee(record.plain_spent)}</p> : null}
      </div>
      <PriceChart prices={record.prices} />
    </section>
  )
}

function PriceChart({ prices }: { prices: ItemPrice[] }) {
  if (prices.length === 0) return null
  const data = prices.map((point) => ({ label: dayLabel(point.at), price: Number(point.price) }))
  return (
    <div className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis dataKey="label" tick={{ fill: "#8a8f98", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "#8a8f98", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
          <Tooltip />
          <Line type="monotone" dataKey="price" stroke="#5e6ad2" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function Supply({ record }: { record: ItemRecord }) {
  return (
    <section className="grid gap-3">
      <Heading>Suppliers and deliveries</Heading>
      <div className="grid gap-3 sm:grid-cols-3">
        <Figure label="Received" value={String(record.received_count)} />
        <Figure label="Failed" value={String(record.failed_count)} />
        <Figure label="Still open" value={String(record.open_count)} />
      </div>
      {record.suppliers.length === 0 ? <Quiet>No supplier has sold this yet.</Quiet> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-center">Share</TableHead>
              <TableHead className="text-center">Lead days</TableHead>
              <TableHead className="text-center">Received</TableHead>
              <TableHead className="text-center">Failed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {record.suppliers.map((row) => (
              <TableRow key={row.name}>
                <TableCell>{row.name}</TableCell>
                <TableCell className="text-right">{row.price === null ? "—" : rupee(row.price)}</TableCell>
                <TableCell className="text-center">{shown(row.share)}%</TableCell>
                <TableCell className="text-center">{shown(row.lead_days)}</TableCell>
                <TableCell className="text-center">{shown(row.received_share)}%</TableCell>
                <TableCell className="text-center">{shown(row.failed_share)}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {record.open_orders.length === 0 ? <Quiet>Nothing is on the way. A purchase order has no promised arrival date.</Quiet> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ordered</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead className="text-center">Still out</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {record.open_orders.map((row) => (
              <TableRow key={`${row.at}-${row.supplier}`}>
                <TableCell>{when(row.at)}</TableCell>
                <TableCell>{row.supplier}</TableCell>
                <TableCell className="text-center">{shown(row.quantity)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

function Customers({ record }: { record: ItemRecord }) {
  return (
    <section className="grid gap-3">
      <Heading>Who buys it</Heading>
      {record.show_output ? <Figure label="Units made, last 90 days" value={shown(record.units_made)} /> : null}
      {record.customers.length === 0 ? <Quiet>No delivered or dispatched sales.</Quiet> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead className="text-center">Qty</TableHead>
              <TableHead className="text-right">Price paid</TableHead>
              <TableHead className="text-right">Usual price</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {record.customers.map((row) => (
              <TableRow key={row.name}>
                <TableCell>{row.name}</TableCell>
                <TableCell className="text-center">{shown(row.quantity)}</TableCell>
                <TableCell className="text-right">{row.price === null ? "—" : rupee(row.price)}</TableCell>
                <TableCell className="text-right">{row.usual_price === null ? "—" : rupee(row.usual_price)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

function Series({ points }: { points: { label: string; quantity: number }[] }) {
  if (points.length === 0) return null
  return (
    <div className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <XAxis dataKey="label" tick={{ fill: "#8a8f98", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tick={{ fill: "#8a8f98", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
          <Tooltip />
          <Line type="monotone" dataKey="quantity" stroke="#5e6ad2" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function Flow({ record }: { record: ItemRecord }) {
  const points = record.balances.map((point) => ({ label: dayLabel(point.day), quantity: Number(point.quantity) }))
  return (
    <section className="grid gap-3">
      <Heading>How the stock moved</Heading>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure label="In, last 90 days" value={shown(record.qty_in)} />
        <Figure label="Out, last 90 days" value={shown(record.qty_out)} />
        <Figure label="Last receipt" value={when(record.last_receipt)} />
        <Figure label="Last issue" value={when(record.last_issue)} />
      </div>
      <Series points={points} />
    </section>
  )
}

function Handling({ moves }: { moves: ItemMove[] }) {
  return (
    <section className="grid gap-3">
      <Heading>Who touched it</Heading>
      {moves.length === 0 ? <Quiet>No stock movements yet.</Quiet> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead className="text-center">Qty</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {moves.map((row) => (
              <TableRow key={`${row.at}-${row.reason}-${row.quantity}`}>
                <TableCell>{when(row.at)}</TableCell>
                <TableCell>{row.who}</TableCell>
                <TableCell className="capitalize">{row.reason.replaceAll("_", " ")}{row.note ? ` · ${row.note}` : ""}</TableCell>
                <TableCell className="text-center">{shown(row.quantity)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

function Loss({ record }: { record: ItemRecord }) {
  return (
    <section className="grid gap-3">
      <Heading>Where it was lost</Heading>
      {record.show_output ? (
        <Quiet>Good pieces {shown(record.good_pieces)} against {shown(record.pieces_started)} started.</Quiet>
      ) : null}
      {record.worst_department ? <Quiet>Most scrap: {record.worst_department}.</Quiet> : null}
      {record.scrap.length === 0 ? <Quiet>No scrap recorded.</Quiet> : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Department</TableHead>
              <TableHead className="text-center">Scrap</TableHead>
              <TableHead className="text-center">Standard %</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {record.scrap.map((row) => (
              <TableRow key={row.department}>
                <TableCell>{row.department}</TableCell>
                <TableCell className="text-center">{shown(row.scrap_qty)}</TableCell>
                <TableCell className="text-center">{shown(row.standard_percent)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}
