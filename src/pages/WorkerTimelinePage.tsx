import { useEffect, useMemo, useState } from "react"
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom"
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { UserRound } from "lucide-react"

import { DateRangeBar } from "@/components/floor/DateRangeBar"
import { istToday, shiftDate } from "@/components/floor/dates"
import { amount, dayLabel, totals, type UnitTotal } from "@/components/floor/format"
import { PersonMetrics, type MetricGroup, type MetricRow } from "@/components/people/PersonMetrics"
import { DASH, attendanceRate, laborCostPerUnit, tenureDays } from "@/components/people/personFigures"
import { PageLoading } from "@/components/PlantLoader"
import { PageTitle, type Crumb } from "@/components/plant-ui"
import { useAuth } from "@/auth/AuthContext"
import { ApiError, api, errorMessage, type AttendanceRow, type Page, type UserProfile } from "@/lib/api"
import { departmentLabel } from "@/lib/labels"
import { roleLabel } from "@/lib/roles"

type Timeline = {
  worker_id: string
  name: string
  active: boolean
  employment_type: string
  phone: string | null
  address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  operation_id: string
  operation_name: string
  history: { operation_id: string; operation_name: string; started_on: string; ended_on: string | null }[]
  now: { department: string | null; last_entry_at: string | null; today_entries: number; open_jobs_in_department: number }
  output: UnitTotal[]
  used: UnitTotal[]
  scrap: UnitTotal[]
  scrap_pct: { unit: string; percent: string | null }[]
  active_days: number
  avg_per_active_day: UnitTotal[]
  shared_entries: number
  department_avg_per_worker_day: UnitTotal[]
  daily: { date: string; unit: string; output: string; scrap: string; entries: number }[]
  items: { name: string; unit: string; output: string; scrap: string; entries: number }[]
  feed: { at: string; kind: "entry" | "move"; title: string; detail: string; shared_with: string[] }[]
}

type WagePerson = {
  worker_id: string
  wage_kind: string
  wage_amount: string
  present_days: number
  half_days: number
  absent_dates: string[]
  already_given: string
  owed: string
}

type ActivityLine = {
  id: string
  occurred_at: string
  kind: string
  summary: string
  link: string | null
  actor_user_id: string | null
}

const METRICS = [
  { id: "output", label: "Made" },
  { id: "scrap", label: "Scrap" },
  { id: "pct", label: "Scrap %" },
  { id: "entries", label: "Lines" },
] as const

const SKILL_ROWS: MetricRow[] = [
  { label: "Skills", value: DASH },
  { label: "Certificates", value: DASH },
  { label: "Training hours", value: DASH },
  { label: "Training completion", value: DASH },
  { label: "Second trained person", value: DASH },
  { label: "Incidents", value: DASH },
  { label: "Days since last incident", value: DASH },
]

export function WorkerTimelinePage() {
  const { workerId, userId } = useParams()
  const [params, setParams] = useSearchParams()
  const { can } = useAuth()
  const seesWages = can("manage_staff_users") || can("view_financials")
  const today = istToday()
  const from = params.get("from") || shiftDate(today, -6)
  const to = params.get("to") || today
  const [timeline, setTimeline] = useState<Timeline | null>(null)
  const [wage, setWage] = useState<WagePerson | null>(null)
  const [hidePay, setHidePay] = useState(!seesWages)
  const [login, setLogin] = useState<UserProfile | null>(null)
  const [assigned, setAssigned] = useState<string | null>(null)
  const [sessions, setSessions] = useState<AttendanceRow[] | null>(null)
  const [activity, setActivity] = useState<ActivityLine[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState("")
  const [loadedKey, setLoadedKey] = useState("")
  const [metric, setMetric] = useState<(typeof METRICS)[number]["id"]>("output")
  const [unit, setUnit] = useState("")
  const requestKey = `${workerId ?? ""}|${userId ?? ""}|${from}|${to}`
  const loading = Boolean(workerId || userId) && loadedKey !== requestKey

  useEffect(() => {
    if (!workerId && !userId) return
    let alive = true
    const key = `${workerId ?? ""}|${userId ?? ""}|${from}|${to}`
    setLoadedKey("")
    setMissing(false)
    setError("")
    setTimeline(null)
    setWage(null)
    setHidePay(!seesWages)
    setLogin(null)
    setAssigned(null)
    setSessions(null)
    setActivity(null)

    if (workerId) {
      const [year, month] = to.split("-")
      const wagePromise = seesWages
        ? api<{ people: WagePerson[] }>(`/api/wages?year=${year}&month=${Number(month)}`)
            .then((monthPay) => monthPay.people.find((person) => person.worker_id === workerId) ?? null)
            .catch((caught) => {
              if (!(caught instanceof ApiError) || caught.status !== 403) setError(errorMessage(caught))
              return "hidden" as const
            })
        : Promise.resolve("hidden" as const)
      Promise.all([
        api<Timeline>(`/api/floor/workers/${workerId}/timeline?date_from=${from}&date_to=${to}`),
        wagePromise,
      ])
        .then(([row, pay]) => {
          if (!alive) return
          setTimeline(row)
          setUnit((current) => current || row.output[0]?.unit || row.daily[0]?.unit || "")
          if (pay === "hidden") setHidePay(true)
          else {
            setHidePay(false)
            setWage(pay)
          }
          setLoadedKey(key)
        })
        .catch((caught) => {
          if (!alive) return
          if (caught instanceof ApiError && caught.status === 404) setMissing(true)
          else setError(errorMessage(caught))
          setLoadedKey(key)
        })
    }

    if (userId) {
      const [year, month] = to.split("-")
      Promise.allSettled([
        api<UserProfile>(`/api/users/${userId}`),
        api<Page<{ operation_id: string; user_id: string }>>("/api/operations/user-operations?page=1&page_size=100"),
        api<Page<{ id: string; name: string }>>("/api/operations?page=1&page_size=100"),
        api<AttendanceRow[]>(`/api/attendance?year=${year}&month=${Number(month)}`),
        api<ActivityLine[]>(`/api/activity?from=${from}&to=${to}`),
      ]).then((results) => {
        if (!alive) return
        const [userResult, assignmentResult, operationResult, sessionResult, activityResult] = results
        if (userResult.status === "fulfilled") setLogin(userResult.value)
        else if (userResult.reason instanceof ApiError && userResult.reason.status === 404) setMissing(true)
        else if (!(userResult.reason instanceof ApiError) || userResult.reason.status !== 403) setError(errorMessage(userResult.reason))
        if (assignmentResult.status === "fulfilled" && operationResult.status === "fulfilled") {
          const names = Object.fromEntries(operationResult.value.items.map((row) => [row.id, departmentLabel(row.name)]))
          const mine = assignmentResult.value.items
            .filter((row) => row.user_id === userId)
            .map((row) => names[row.operation_id])
            .filter(Boolean)
          setAssigned(mine.length ? mine.join(", ") : DASH)
        } else setAssigned(DASH)
        setSessions(sessionResult.status === "fulfilled" ? sessionResult.value.filter((row) => row.user_id === userId) : null)
        setActivity(activityResult.status === "fulfilled" ? activityResult.value.filter((row) => row.actor_user_id === userId) : null)
        setLoadedKey(key)
      })
    }

    return () => {
      alive = false
    }
  }, [workerId, userId, from, to, seesWages])

  const units = useMemo(() => {
    const found = new Set<string>()
    timeline?.daily.forEach((row) => found.add(row.unit))
    timeline?.output.forEach((row) => found.add(row.unit))
    return [...found]
  }, [timeline])

  const chart = useMemo(() => {
    const chosen = unit || units[0] || ""
    const average = Number(timeline?.department_avg_per_worker_day.find((row) => row.unit === chosen)?.quantity ?? 0)
    return (timeline?.daily ?? [])
      .filter((row) => !chosen || row.unit === chosen)
      .map((row) => {
        const made = Number(row.output)
        const scrap = Number(row.scrap)
        const pct = made > 0 ? Math.round((scrap / made) * 1000) / 10 : 0
        return {
          date: dayLabel(row.date),
          value: metric === "scrap" ? scrap : metric === "pct" ? pct : metric === "entries" ? row.entries : made,
          average,
        }
      })
  }, [timeline, metric, unit, units])

  function setRange(nextFrom: string, nextTo: string) {
    const next = new URLSearchParams(params)
    next.set("from", nextFrom)
    next.set("to", nextTo)
    setParams(next, { replace: true })
  }

  if (!workerId && !userId) return <Navigate to="/departments" replace />

  const name = timeline?.name ?? (login ? [login.first_name, login.last_name].filter(Boolean).join(" ") : "Person")
  const groups = workerId
    ? floorGroups(timeline, wage, hidePay, to)
    : loginGroups(login, assigned, sessions, activity, hidePay)

  return (
    <div className="space-y-5">
      <PageTitle
        title={name}
        hint="Every metric kept for this person."
        icon={UserRound}
        crumbs={personCrumbs(name)}
      />
      <DateRangeBar from={from} to={to} onChange={setRange} />
      {error ? <p className="text-sm text-[var(--money-down)]">{error}</p> : null}
      {missing ? (
        <p className="text-sm text-[var(--ink-muted)]">
          This person is not on file. <Link to="/departments" className="text-[var(--scheme)]">Back</Link>
        </p>
      ) : null}
      {loading ? <PageLoading label="Loading person" variant="cards" count={2} /> : null}
      {!loading && !missing ? <PersonMetrics groups={groups} /> : null}
      {!loading && timeline ? (
        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 text-sm">
              <span className="text-[12px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Chart</span>
              <select
                className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                value={metric}
                onChange={(event) => setMetric(event.target.value as (typeof METRICS)[number]["id"])}
              >
                {METRICS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            {units.length > 1 ? (
              <label className="grid gap-1.5 text-sm">
                <span className="text-[12px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Unit</span>
                <select
                  className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                  value={unit || units[0]}
                  onChange={(event) => setUnit(event.target.value)}
                >
                  {units.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--ink-soft)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-soft)" }} width={36} />
                <Tooltip />
                <Bar dataKey="value" fill="var(--scheme)" radius={4} />
                {metric === "output" && chart[0]?.average ? (
                  <ReferenceLine y={chart[0].average} stroke="var(--ink-soft)" strokeDasharray="4 4" />
                ) : null}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}
    </div>
  )
}

function personCrumbs(name: string): Crumb[] {
  return [
    { label: "Departments", to: "/departments" },
    { label: name || "Person" },
  ]
}

function floorGroups(data: Timeline | null, wage: WagePerson | null, hidePay: boolean, today: string): MetricGroup[] {
  const history = [...(data?.history ?? [])].sort((left, right) => left.started_on.localeCompare(right.started_on))
  const first = history[0]
  const ended = data?.active ? null : history.map((row) => row.ended_on).filter((row): row is string => Boolean(row)).sort().at(-1) ?? null
  const tenure = first ? tenureDays(first.started_on, today, ended) : null
  const gross = wage ? Number(wage.owed) + Number(wage.already_given) : null
  const cost = gross == null || !data ? null : laborCostPerUnit(gross, data.output.map((row) => ({ unit: row.unit, quantity: Number(row.quantity) })))
  const rate = wage ? attendanceRate(wage.present_days, wage.half_days, wage.absent_dates.length) : null
  const emergency = [data?.emergency_contact_name, data?.emergency_contact_phone].filter(Boolean).join(" · ")
  return [
    {
      title: "Identity",
      rows: [
        { label: "Name", value: data?.name || DASH },
        { label: "Phone", value: data?.phone || DASH },
        { label: "Address", value: data?.address || DASH },
        { label: "Emergency contact", value: emergency || DASH },
        { label: "Employment", value: data ? (data.employment_type === "temporary" ? "Temporary" : "Permanent") : DASH },
        { label: "Status", value: data ? (data.active ? "Active" : "Left") : DASH },
        { label: "Email", value: DASH },
        { label: "Role", value: DASH },
      ],
    },
    {
      title: "Place",
      rows: [
        { label: "Current department", value: data ? departmentLabel(data.operation_name) : DASH },
        { label: "Department history", value: history.length ? history.map((row) => `${departmentLabel(row.operation_name)} ${row.started_on}–${row.ended_on ?? "now"}`).join("; ") : DASH },
        { label: "Tenure", value: tenure == null ? DASH : `${tenure} days` },
        { label: "Assigned departments", value: DASH },
        { label: "Shift", value: DASH },
        { label: "Machine", value: DASH },
      ],
    },
    {
      title: "Output",
      rows: [
        { label: "Made", value: totals(data?.output) },
        { label: "Used", value: totals(data?.used) },
        { label: "Scrap", value: totals(data?.scrap) },
        { label: "Scrap percent", value: percents(data?.scrap_pct) },
        { label: "Active days", value: data ? String(data.active_days) : DASH },
        { label: "Average per active day", value: totals(data?.avg_per_active_day) },
        { label: "Department average", value: totals(data?.department_avg_per_worker_day) },
        { label: "Shared lines", value: data ? String(data.shared_entries) : DASH },
        { label: "Products", value: data?.items.length ? data.items.map((item) => `${item.name} ${amount(item.output)} ${item.unit}`).join(", ") : DASH },
        { label: "Lines today", value: data ? String(data.now.today_entries) : DASH },
        { label: "Last line", value: data?.now.last_entry_at ? new Date(data.now.last_entry_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : DASH },
        { label: "Open jobs in department", value: data ? String(data.now.open_jobs_in_department) : DASH },
        { label: "Units per hour", value: DASH },
        { label: "Earned-hours efficiency", value: DASH },
        { label: "First-pass yield", value: DASH },
        { label: "Value added per hour", value: DASH },
      ],
    },
    {
      title: "Time",
      rows: [
        { label: "Present", value: wage ? String(wage.present_days) : DASH },
        { label: "Half", value: wage ? String(wage.half_days) : DASH },
        { label: "Absent", value: wage ? String(wage.absent_dates.length) : DASH },
        { label: "Attendance rate", value: rateText(rate) },
        { label: "Sign-in count", value: DASH },
        { label: "Last sign-in", value: DASH },
        { label: "Session hours", value: DASH },
        { label: "Open session", value: DASH },
        { label: "Clock hours", value: DASH },
        { label: "Overtime hours", value: DASH },
        { label: "Overtime percent", value: DASH },
        { label: "Late", value: DASH },
        { label: "Early leave", value: DASH },
      ],
    },
    hidePay ? { title: "Pay", rows: [] } : {
      title: "Pay",
      rows: [
        { label: "Wage kind", value: wage ? (wage.wage_kind === "monthly" ? "Monthly" : "Daily") : DASH },
        { label: "Rate", value: wage?.wage_amount ?? DASH, money: true },
        { label: "Gross", value: gross == null ? DASH : gross.toFixed(2), money: true },
        { label: "Already given", value: wage?.already_given ?? DASH, money: true },
        { label: "Balance", value: wage?.owed ?? DASH, money: true },
        { label: "Labor cost per good unit", value: cost == null ? DASH : cost.toFixed(2), money: true },
        { label: "Piece rate", value: DASH },
        { label: "Payment dates", value: DASH },
        { label: "Next pay date", value: DASH },
      ],
    },
    { title: "Skill and safety", rows: SKILL_ROWS },
    {
      title: "History",
      rows: [
        ...(data?.feed ?? []).map((item, index) => ({
          label: `${stamp(item.at)} ${index + 1}`,
          value: `${item.kind === "move" ? "Department" : "Work"} · ${item.title}${item.shared_with.length ? ` · shared with ${item.shared_with.join(", ")}` : ""}${item.detail ? ` · ${item.detail}` : ""}`,
        })),
        { label: "Separation reason", value: DASH },
      ],
    },
  ]
}

function loginGroups(
  user: UserProfile | null,
  assigned: string | null,
  sessions: AttendanceRow[] | null,
  activity: ActivityLine[] | null,
  hidePay: boolean,
): MetricGroup[] {
  const closed = sessions?.filter((row) => row.signed_out_at) ?? []
  const hours = sessions == null ? DASH : closed.length ? sessionHours(closed) : DASH
  const last = sessions?.reduce<string | null>((latest, row) => (latest == null || row.signed_in_at > latest ? row.signed_in_at : latest), null)
  return [
    {
      title: "Identity",
      rows: [
        { label: "Name", value: user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : DASH },
        { label: "Phone", value: DASH },
        { label: "Address", value: DASH },
        { label: "Emergency contact", value: DASH },
        { label: "Employment", value: DASH },
        { label: "Status", value: DASH },
        { label: "Email", value: user?.email || DASH },
        { label: "Role", value: user ? roleLabel(user.role_name) : DASH },
      ],
    },
    {
      title: "Place",
      rows: [
        { label: "Current department", value: DASH },
        { label: "Department history", value: DASH },
        { label: "Tenure", value: DASH },
        { label: "Assigned departments", value: assigned ?? DASH },
        { label: "Shift", value: DASH },
        { label: "Machine", value: DASH },
      ],
    },
    {
      title: "Output",
      rows: [
        { label: "Made", value: DASH },
        { label: "Used", value: DASH },
        { label: "Scrap", value: DASH },
        { label: "Scrap percent", value: DASH },
        { label: "Active days", value: DASH },
        { label: "Average per active day", value: DASH },
        { label: "Department average", value: DASH },
        { label: "Shared lines", value: DASH },
        { label: "Products", value: DASH },
        { label: "Lines today", value: DASH },
        { label: "Last line", value: DASH },
        { label: "Open jobs in department", value: DASH },
        { label: "Units per hour", value: DASH },
        { label: "Earned-hours efficiency", value: DASH },
        { label: "First-pass yield", value: DASH },
        { label: "Value added per hour", value: DASH },
      ],
    },
    {
      title: "Time",
      rows: [
        { label: "Present", value: DASH },
        { label: "Half", value: DASH },
        { label: "Absent", value: DASH },
        { label: "Attendance rate", value: DASH },
        { label: "Sign-in count", value: sessions == null ? DASH : String(sessions.length) },
        { label: "Last sign-in", value: last ? stamp(last) : DASH },
        { label: "Session hours", value: hours },
        { label: "Open session", value: sessions == null ? DASH : sessions.some((row) => row.signed_out_at == null) ? "Yes" : sessions.length ? "No" : DASH },
        { label: "Clock hours", value: DASH },
        { label: "Overtime hours", value: DASH },
        { label: "Overtime percent", value: DASH },
        { label: "Late", value: DASH },
        { label: "Early leave", value: DASH },
      ],
    },
    hidePay ? { title: "Pay", rows: [] } : {
      title: "Pay",
      rows: [
        { label: "Wage kind", value: DASH },
        { label: "Rate", value: DASH },
        { label: "Gross", value: DASH },
        { label: "Already given", value: DASH },
        { label: "Balance", value: DASH },
        { label: "Labor cost per good unit", value: DASH },
        { label: "Piece rate", value: DASH },
        { label: "Payment dates", value: DASH },
        { label: "Next pay date", value: DASH },
      ],
    },
    { title: "Skill and safety", rows: SKILL_ROWS },
    {
      title: "History",
      rows: [
        ...(activity ?? []).map((item, index) => ({
          label: `${stamp(item.occurred_at)} ${index + 1}`,
          value: item.link ? `${item.summary} · ${item.link}` : item.summary,
        })),
        { label: "Separation reason", value: DASH },
      ],
    },
  ]
}

function percents(rows: Timeline["scrap_pct"] | undefined): string {
  const shown = (rows ?? []).filter((row) => row.percent != null)
  if (!shown.length) return DASH
  return shown.map((row) => `${row.percent}% ${row.unit}`).join(" · ")
}

function rateText(value: number | null): string {
  if (value == null) return DASH
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`
}

function sessionHours(rows: AttendanceRow[]): string {
  const ms = rows.reduce((sum, row) => sum + (new Date(row.signed_out_at ?? row.signed_in_at).getTime() - new Date(row.signed_in_at).getTime()), 0)
  return (ms / 3_600_000).toFixed(1)
}

function stamp(value: string): string {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
}
