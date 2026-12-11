import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import {
  Boxes,
  CheckCircle2,
  ChevronUp,
  Clock,
  Factory,
  Loader2,
  Pencil,
  PlusCircle,
  Undo2,
  XCircle,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { StageDesk } from "@/components/StageDesk"
import { MultiWorkerPicker } from "@/components/WorkerPicker"
import { DateRangeBar } from "@/components/floor/DateRangeBar"
import { FloorEntryDialog } from "@/components/floor/FloorEntryDialog"
import { TimelineJump } from "@/components/floor/TimelineJump"
import { istToday } from "@/components/floor/dates"
import { amount, dayLabel, scrapLabel, totals, type FloorEntry, type FloorSummary } from "@/components/floor/format"
import { FormBusy, PageLoading } from "@/components/PlantLoader"
import { Field, FilterPanel, Notice, PageTitle, SearchSelect, StatusBadge } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { api, errorMessage, peek, type Page } from "@/lib/api"
import { departmentLabel } from "@/lib/labels"
import { useFormBusy } from "@/lib/busy"
import { useRefreshWhenShown } from "@/lib/visible"
import { cn } from "@/lib/utils"

type Option = { id: string; label: string }
type Product = { id: string; product_name: string }
type Job = {
  id: string
  product_name: string | null
  quantity: string
  status: string
  estimated_minutes: number
  source: string
  notes: string | null
  due_at: string | null
  overdue: boolean
  created_at: string | null
  created_by_name: string | null
  assigned_user_id: string | null
  assigned_user_name: string | null
  current_operation_name: string | null
  stages_done?: number
  stages_total?: number
  good_quantity?: string
  scrap_quantity?: string
  problem_reason?: string | null
}
type Person = { id: string; first_name: string; last_name: string | null }
type Stage = {
  id: string
  operation_id?: string
  operation_name: string | null
  status: string
  polish_type: string | null
  assigned_user_id: string | null
  worker_id?: string | null
  worker_name?: string | null
  completed_at: string | null
  started_at?: string | null
  good_quantity?: string
  scrap_quantity?: string
  problem_reason?: string | null
  problem_note?: string | null
  problem_machine_name?: string | null
  allows_send_out?: boolean
  standard_scrap_percent?: string | null
  finish_quantity?: string
  outside_quantity?: string
  sends?: { id: string; supplier_name: string; still_out: string; sent_on: string; supplier_id: string; quantity: string }[]
}
type InputRow = {
  id: string
  item_name: string | null
  planned_quantity: string
  actual_quantity: string | null
  wastage_quantity: string
  available: string | null
  kind?: string | null
  taken_quantity?: string
  held_quantity?: string
}
type JobEvent = {
  at: string
  user_name: string
  action: string
  stage: string | null
  detail: string
  worker?: string | null
}
type Variance = {
  at: string
  user_name: string
  kind: string
  item_name: string
  quantity: string
  note: string
  stage: string | null
}
type Detail = Job & {
  stages: Stage[]
  inputs: InputRow[]
  produced_quantity: string | null
  created_at: string | null
  created_by_name: string | null
  events: JobEvent[]
  variances: Variance[]
  sheets_held?: string
  sheets_taken?: string
  remnant_returned?: string
  pieces_here?: string
}

function toLocalInput(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function localStamp(iso: string | null | undefined) {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function stageDone(status: string) {
  return status === "done" || status === "completed"
}

function durationLabel(minutes: number) {
  const days = Math.floor(minutes / 1440)
  const hours = Math.round((minutes % 1440) / 60)
  if (days <= 0) return hours > 0 ? `${hours}h today` : "Same day"
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`
}

function quantityLabel(value: string) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return value
  return String(amount)
}

function titleCase(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function currentStage(job: { status: string; current_operation_name: string | null }) {
  if (job.status === "awaiting_approval") return "Waiting For Approval"
  if (job.status === "completed") return "Finished"
  if (job.status === "cancelled") return "Cancelled"
  if (job.status === "pending") return "Not Started"
  return job.current_operation_name ? titleCase(`${job.current_operation_name} Now`) : "In Progress"
}

function personLabel(person: Person) {
  return [person.first_name, person.last_name].filter(Boolean).join(" ")
}

const DOTS = ["#1e293b", "#0ea5e9", "#d946ef", "#f97316", "#10b981"]
const ROUTE = ["cutting", "shaping", "assembly", "polishing", "coloring", "packaging"]
const STAGE_COLOR: Record<string, string> = {
  cutting: "#1e293b",
  shaping: "#0ea5e9",
  assembly: "#d946ef",
  polishing: "#f97316",
  coloring: "#10b981",
  packaging: "#a78bfa",
}

function stageColor(name: string, index = 0) {
  return STAGE_COLOR[name.toLowerCase()] ?? DOTS[index % DOTS.length]
}

function stageInk(name: string) {
  const color = stageColor(name)
  return color === "#1e293b" ? "var(--stage-fallback)" : color
}

function WorkflowCurve({ stages }: { stages: Stage[] }) {
  type Dot = {
    key: string
    label: string
    x: number
    y: number
    fill: string
    on: boolean
    now: boolean
    muted: boolean
  }
  const spine: Dot[] = []
  const forks: { from: Dot; to: Dot }[] = []
  let y = 14
  stages.forEach((stage, index) => {
    const done = stageDone(stage.status)
    const now = stage.status === "active"
    const name = stage.operation_name ?? "Stage"
    const node: Dot = {
      key: stage.id,
      label: departmentLabel(name),
      x: 10,
      y,
      fill: stageColor(name, index),
      on: done || now,
      now,
      muted: false,
    }
    spine.push(node)
    if (name.toLowerCase().includes("polish")) {
      const chosen = stage.polish_type
      ;(["dry", "wet"] as const).forEach((mode) => {
        y += 18
        const dot: Dot = {
          key: `${stage.id}-${mode}`,
          label: mode === "dry" ? "Dry" : "Wet",
          x: 36,
          y,
          fill: mode === "dry" ? "#0284c7" : "#4f46e5",
          on: chosen === mode,
          now: false,
          muted: chosen != null && chosen !== mode,
        }
        forks.push({ from: node, to: dot })
      })
      y += 8
    }
    y += 36
  })
  const links: { key: string; d: string; stroke: string }[] = []
  const bend = (from: Dot, to: Dot) => {
    const mid = (from.y + to.y) / 2
    return `M ${from.x} ${from.y} C ${from.x} ${mid}, ${to.x} ${mid}, ${to.x} ${to.y}`
  }
  for (let index = 1; index < spine.length; index += 1) {
    const from = spine[index - 1]
    const to = spine[index]
    if (from.label.toLowerCase().includes("polish")) continue
    links.push({ key: `${from.key}-${to.key}`, d: bend(from, to), stroke: "var(--line-strong)" })
  }
  forks.forEach((fork) => {
    const stroke = fork.to.muted ? "var(--line-strong)" : fork.to.on ? fork.to.fill : "var(--line-strong)"
    links.push({ key: fork.to.key, d: bend(fork.from, fork.to), stroke })
    const next = spine[spine.findIndex((node) => node.key === fork.from.key) + 1]
    if (!next) return
    links.push({ key: `${fork.to.key}-onward`, d: bend(fork.to, next), stroke })
  })
  const dots = [...spine, ...forks.map((fork) => fork.to)]
  return (
    <svg width="176" height={Math.max(y - 8, 36)} className="overflow-visible" role="img" aria-label="Workflow">
      {[...links.filter((link) => link.stroke === "var(--line-strong)"), ...links.filter((link) => link.stroke !== "var(--line-strong)")].map((link) => (
        <path key={link.key} d={link.d} fill="none" stroke={link.stroke} strokeWidth="1.75" strokeLinecap="round" />
      ))}
      {dots.map((dot) => (
        <g key={dot.key}>
          {dot.now ? <circle cx={dot.x} cy={dot.y} r="9" fill="none" stroke={dot.fill} strokeOpacity="0.35" /> : null}
          <circle
            cx={dot.x}
            cy={dot.y}
            r={dot.now ? "5.5" : "4.25"}
            fill={dot.muted ? "var(--surface-2)" : dot.on ? dot.fill : "var(--surface)"}
            stroke={dot.muted ? "var(--line-strong)" : dot.fill}
            strokeWidth={dot.on && !dot.muted ? 0 : 1.6}
          />
          <text
            x={dot.x + 12}
            y={dot.y + 4}
            fontSize="11"
            fontWeight={dot.muted ? 500 : dot.now ? 700 : 600}
            fill={dot.muted ? "var(--ink-soft)" : "var(--ink)"}
          >
            {dot.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

export function ProductionPage() {
  const { can, user } = useAuth()
  const [jobs, setJobs] = useState<Job[]>(
    () => peek<Page<Job>>("/api/production-jobs/?page=1&page_size=50")?.items ?? [],
  )
  const [products, setProducts] = useState<Option[]>([])
  const [selected, setSelected] = useState<Detail | null>(null)
  const [loadingJobId, setLoadingJobId] = useState<string | null>(null)
  const openReq = useRef(0)
  const [detailTab, setDetailTab] = useState<"updates" | "variance">("updates")
  const [stageMode, setStageMode] = useState<"desk" | "quick">("desk")
  const [showCancel, setShowCancel] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(
    () => peek<Page<Job>>("/api/production-jobs/?page=1&page_size=50") === undefined,
  )
  const { busy, guard } = useFormBusy()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const dept = searchParams.get("dept") || "all"
  const rangeFrom = searchParams.get("from") || istToday()
  const rangeTo = searchParams.get("to") || rangeFrom
  const [form, setForm] = useState({
    product_id: "",
    quantity: "1",
    days: "0",
    hours: "8",
    notes: "",
    assigned_user_id: "",
    deadline: "",
  })
  const [people, setPeople] = useState<Option[]>([])
  const [statusFilter, setStatusFilter] = useState("all")
  const [sortBy, setSortBy] = useState("newest")
  const [operations, setOperations] = useState<{ id: string; name: string }[]>([])
  const [deskMachines, setDeskMachines] = useState<{ id: string; name: string; status: string }[]>([])
  const [summary, setSummary] = useState<FloorSummary | null>(null)
  const [entries, setEntries] = useState<FloorEntry[]>([])
  const [floorLoading, setFloorLoading] = useState(true)
  const [entryOpen, setEntryOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState<FloorEntry | null>(null)
  const [stageWorkers, setStageWorkers] = useState<string[]>([])
  const [stageQty, setStageQty] = useState("")
  const [stageScrap, setStageScrap] = useState("")
  const [held, setHeld] = useState(false)
  const hold = useRef(false)
  const holdScroll = useRef<number | null>(null)
  const [editJob, setEditJob] = useState<Job | null>(null)
  const [editForm, setEditForm] = useState({
    quantity: "",
    days: "0",
    hours: "1",
    notes: "",
    assigned_user_id: "",
    deadline: "",
  })
  const [cancelReason, setCancelReason] = useState("")
  const [showCreate, setShowCreate] = useState(false)
  const [revertNote, setRevertNote] = useState("")
  const [planNote, setPlanNote] = useState("")
  const [plans, setPlans] = useState<Record<string, string>>({})
  const [variance, setVariance] = useState({ kind: "waste", item_name: "", quantity: "", note: "" })

  async function load() {
    try {
    const [jobPage, productPage, staff] = await Promise.all([
      api<Page<Job>>("/api/production-jobs/?page=1&page_size=50"),
      api<Page<Product>>("/api/products?page=1&page_size=100&brief=true"),
      can("edit_inventory") ? api<Person[]>("/api/users/options") : Promise.resolve([] as Person[]),
    ])
    setJobs(jobPage.items)
    const options = productPage.items.map((item) => ({ id: item.id, label: item.product_name }))
    setProducts(options)
    const names = staff.map((person) => ({ id: person.id, label: personLabel(person) }))
    setPeople(names)
    setForm((current) => ({
      ...current,
      product_id: current.product_id || options[0]?.id || "",
      assigned_user_id: current.assigned_user_id || names[0]?.id || "",
    }))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load().catch((caught) => setError(errorMessage(caught)))
  }, [user?.role_name])
  useRefreshWhenShown("/production", load, (caught) => setError(errorMessage(caught)))

  const productParam = searchParams.get("product")
  const [appliedProduct, setAppliedProduct] = useState<string | null>(null)
  if (productParam && appliedProduct !== productParam) {
    setAppliedProduct(productParam)
    setForm((current) => ({ ...current, product_id: productParam }))
    setShowCreate(true)
  }

  useLayoutEffect(() => {
    if (holdScroll.current == null) return
    window.scrollTo(0, holdScroll.current)
    holdScroll.current = null
  })

  function keepPlace(update: () => void) {
    holdScroll.current = window.scrollY
    update()
    requestAnimationFrame(() => {
      if (holdScroll.current == null) return
      window.scrollTo(0, holdScroll.current)
      holdScroll.current = null
    })
  }

  function setQuery(partial: Record<string, string>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(partial)) next.set(key, value)
    keepPlace(() => setSearchParams(next, { replace: true, preventScrollReset: true }))
  }

  function reloadFloor() {
    setFloorLoading(true)
    const params = new URLSearchParams({ date_from: rangeFrom, date_to: rangeTo, page: "1", page_size: "200" })
    if (dept !== "all") params.set("operation_id", dept)
    return Promise.all([
      api<FloorSummary>(`/api/floor/summary?date_from=${rangeFrom}&date_to=${rangeTo}`),
      api<Page<FloorEntry>>(`/api/floor/entries?${params}`),
      api<Page<{ id: string; name: string }>>("/api/operations?page=1&page_size=100"),
    ]).then(([floor, page, ops]) => {
      setSummary(floor)
      setEntries(page.items)
      setOperations(ops.items)
    }).finally(() => {
      setFloorLoading(false)
    })
  }

  useEffect(() => {
    let alive = true
    setFloorLoading(true)
    const params = new URLSearchParams({ date_from: rangeFrom, date_to: rangeTo, page: "1", page_size: "200" })
    if (dept !== "all") params.set("operation_id", dept)
    Promise.all([
      api<FloorSummary>(`/api/floor/summary?date_from=${rangeFrom}&date_to=${rangeTo}`),
      api<Page<FloorEntry>>(`/api/floor/entries?${params}`),
      api<Page<{ id: string; name: string }>>("/api/operations?page=1&page_size=100"),
    ])
      .then(([floor, page, ops]) => {
        if (!alive) return
        setSummary(floor)
        setEntries(page.items)
        setOperations(ops.items)
      })
      .catch((caught) => {
        if (alive) setError(errorMessage(caught))
      })
      .finally(() => {
        if (alive) setFloorLoading(false)
      })
    return () => {
      alive = false
    }
  }, [rangeFrom, rangeTo, dept])

  const jobParam = searchParams.get("job")
  const openedJob = useRef<string | null>(null)
  useEffect(() => {
    if (!jobParam || openedJob.current === jobParam) return
    openedJob.current = jobParam
    let alive = true
    api<Detail>(`/api/production-jobs/${jobParam}`)
      .then((job) => {
        if (!alive) return
        const inputs = job.inputs ?? []
        setSelected({ ...job, inputs })
        setPlans(Object.fromEntries(inputs.map((row) => [row.id, row.planned_quantity])))
      })
      .catch((caught) => {
        if (alive) setError(errorMessage(caught))
      })
    return () => {
      alive = false
    }
  }, [jobParam])

  const deskOperation = selected?.stages.find((stage) => stage.status === "active")?.operation_id
  useEffect(() => {
    if (!deskOperation) {
      setDeskMachines([])
      return
    }
    let alive = true
    api<{ id: string; name: string; status: string }[]>(`/api/machines?operation_id=${deskOperation}`)
      .then((rows) => {
        if (alive) setDeskMachines(rows)
      })
      .catch(() => {
        if (alive) setDeskMachines([])
      })
    return () => {
      alive = false
    }
  }, [deskOperation])

  function show(job: Detail) {
    const inputs = job.inputs ?? []
    setSelected({ ...job, inputs })
    setPlans(Object.fromEntries(inputs.map((row) => [row.id, row.planned_quantity])))
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setError("")
    await guard(async () => {
    try {
      const minutes = Math.max(1, Number(form.days || 0) * 1440 + Number(form.hours || 0) * 60)
      const job = await api<Detail>("/api/production-jobs/", {
        method: "POST",
        body: JSON.stringify({
          product_id: form.product_id,
          quantity: form.quantity,
          estimated_minutes: minutes,
          notes: form.notes || null,
          assigned_user_id: form.assigned_user_id || null,
          deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        }),
      })
      show(job)
      setShowCreate(false)
      void load().catch((caught) => setError(errorMessage(caught)))
    } catch (caught) {
      setError(errorMessage(caught))
    }
    })
  }

  async function act(path: string, body?: unknown) {
    if (!selected || hold.current) return false
    hold.current = true
    setHeld(true)
    setError("")
    try {
      const job = await api<Detail>(`/api/production-jobs/${selected.id}${path}`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      })
      show(job)
      setJobs((current) =>
        current.map((row) =>
          row.id === job.id
            ? {
                ...row,
                status: job.status,
                quantity: job.quantity,
                current_operation_name: job.current_operation_name,
              }
            : row,
        ),
      )
      if (path.includes("/complete")) {
        setStageWorkers([])
        setStageScrap("")
        setStageQty(String(Number(job.quantity)))
      }
      void load().catch((caught) => setError(errorMessage(caught)))
      void reloadFloor().catch((caught) => setError(errorMessage(caught)))
      return true
    } catch (caught) {
      setError(errorMessage(caught))
      return false
    } finally {
      hold.current = false
      setHeld(false)
    }
  }

  const active = selected?.stages.find((stage) => stage.status === "active")
  const priorFinish = selected ? [...selected.stages].reverse().find((stage) => stage.completed_at) : undefined
  const counts = {
    all: jobs.length,
    pending: jobs.filter((job) => job.status === "pending").length,
    in_progress: jobs.filter((job) => job.status === "in_progress").length,
    awaiting_approval: jobs.filter((job) => job.status === "awaiting_approval").length,
    completed: jobs.filter((job) => job.status === "completed").length,
    cancelled: jobs.filter((job) => job.status === "cancelled").length,
  }
  const routeIndex = (name: string | null) => {
    const index = ROUTE.indexOf((name ?? "").toLowerCase())
    return index === -1 ? ROUTE.length : index
  }
  const selectedOp = operations.find((operation) => operation.id === dept)
  const orderedOps = [...operations].sort((left, right) => routeIndex(left.name) - routeIndex(right.name))
  const visibleJobs = [...jobs]
    .filter((job) => statusFilter === "all" || job.status === statusFilter)
    .filter((job) => dept === "all" || (job.current_operation_name ?? "").toLowerCase() === (selectedOp?.name ?? "").toLowerCase())
    .sort((left, right) => {
      if (sortBy === "oldest") return (left.created_at ?? "").localeCompare(right.created_at ?? "")
      if (sortBy === "deadline") return (left.due_at ?? "9999").localeCompare(right.due_at ?? "9999")
      if (sortBy === "quantity") return Number(right.quantity) - Number(left.quantity)
      if (sortBy === "stage") return routeIndex(left.current_operation_name) - routeIndex(right.current_operation_name)
      if (sortBy === "complete") {
        const ratio = (job: Job) => (job.stages_total ? (job.stages_done ?? 0) / job.stages_total : 0)
        return ratio(right) - ratio(left)
      }
      return (right.created_at ?? "").localeCompare(left.created_at ?? "")
    })
  const visibleEntries = [...entries].sort((left, right) => {
    if (sortBy === "oldest") return left.entry_date.localeCompare(right.entry_date) || left.created_at.localeCompare(right.created_at)
    if (sortBy === "quantity") return Number(right.output_quantity) - Number(left.output_quantity)
    return right.entry_date.localeCompare(left.entry_date) || right.created_at.localeCompare(left.created_at)
  })
  const currentSummary = summary?.departments.find((row) => row.operation_id === dept)

  function beginEdit(job: Job, event: MouseEvent) {
    event.stopPropagation()
    if (hold.current) return
    const days = Math.floor((job.estimated_minutes || 0) / 1440)
    const hours = Math.round(((job.estimated_minutes || 0) % 1440) / 60)
    setEditForm({
      quantity: String(Number(job.quantity)),
      days: String(days),
      hours: String(hours),
      notes: job.notes ?? "",
      assigned_user_id: job.assigned_user_id ?? "",
      deadline: job.due_at ? toLocalInput(job.due_at) : "",
    })
    setEditJob(job)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editJob || hold.current) return
    hold.current = true
    setHeld(true)
    setError("")
    try {
      const minutes = Math.max(1, Number(editForm.days || 0) * 1440 + Number(editForm.hours || 0) * 60)
      const job = await api<Detail>(`/api/production-jobs/${editJob.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          quantity: editForm.quantity,
          notes: editForm.notes || null,
          estimated_minutes: minutes,
          deadline: editForm.deadline ? new Date(editForm.deadline).toISOString() : null,
          ...(editForm.assigned_user_id ? { assigned_user_id: editForm.assigned_user_id } : {}),
        }),
      })
      if (selected?.id === job.id) show(job)
      setEditJob(null)
      void load().catch((caught) => setError(errorMessage(caught)))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      hold.current = false
      setHeld(false)
    }
  }

  async function toggle(id: string) {
    if (hold.current) return
    if (loadingJobId === id) return
    if (selected?.id === id) {
      openReq.current += 1
      setLoadingJobId(null)
      setSelected(null)
      return
    }
    const reqId = ++openReq.current
    setLoadingJobId(id)
    setSelected(null)
    setStageWorkers([])
    setStageScrap("")
    setStageQty("")
    setShowCancel(false)
    setDetailTab("updates")
    setStageMode("desk")
    try {
      const job = await api<Detail>(`/api/production-jobs/${id}`)
      if (openReq.current !== reqId) return
      show(job)
      setStageQty(String(Number(job.quantity)))
    } catch (caught) {
      if (openReq.current === reqId) setError(errorMessage(caught))
    } finally {
      if (openReq.current === reqId) setLoadingJobId(null)
    }
  }

  return (
    <div className="production-floor space-y-6">
      <PageTitle
        title="Production Floor"
        crumbs={selectedOp ? [
          { label: "Production Floor", to: `/production?from=${rangeFrom}&to=${rangeTo}` },
          { label: departmentLabel(selectedOp.name) },
        ] : undefined}
        hint="Daily output, material used, and scrap by department. Open a job below when the work is tied to one."
        icon={Factory}
        badge={`${jobs.length} Active Jobs`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => { setEditingEntry(null); setEntryOpen(true) }}>
              Log entry
            </Button>
          {can("edit_inventory") ? (
            <Dialog open={showCreate} onOpenChange={setShowCreate}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  className="rounded-xl bg-green-600 font-semibold text-white shadow-sm shadow-green-600/20 hover:bg-green-700 transition-all"
                >
                  <PlusCircle className="mr-1.5 size-4" />
                  New Production Job
                </Button>
              </DialogTrigger>
              <DialogContent className="production-dialog sm:max-w-2xl border-gray-200 bg-white">
                <FormBusy show={busy} />
                <DialogHeader>
                  <div className="flex items-center gap-2.5">
                    <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                      <Factory className="size-5" />
                    </div>
                    <DialogTitle className="text-lg font-bold text-gray-900">Initiate New Production Job</DialogTitle>
                  </div>
                </DialogHeader>
                <form className="mt-2 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void create(event)}>
                  <div className="sm:col-span-2">
                    <SearchSelect
                      label="Product to Manufacture"
                      options={products}
                      value={form.product_id}
                      onChange={(product_id) => setForm({ ...form, product_id })}
                      required
                    />
                  </div>
                  <Field label="Target Quantity" required>
                    <Input
                      type="number"
                      min="1"
                      value={form.quantity}
                      onChange={(event) => setForm({ ...form, quantity: event.target.value })}
                    />
                  </Field>
                  <Field label="Days" required>
                    <Input
                      type="number"
                      min="0"
                      value={form.days}
                      onChange={(event) => setForm({ ...form, days: event.target.value })}
                    />
                  </Field>
                  <Field label="Hours" required>
                    <Input
                      type="number"
                      min="0"
                      max="23"
                      value={form.hours}
                      onChange={(event) => setForm({ ...form, hours: event.target.value })}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <SearchSelect
                      label="Assign to"
                      options={people}
                      value={form.assigned_user_id}
                      onChange={(assigned_user_id) => setForm({ ...form, assigned_user_id })}
                    />
                  </div>
                  <Field label="Deadline" className="sm:col-span-2">
                    <Input
                      type="datetime-local"
                      value={form.deadline}
                      onChange={(event) => setForm({ ...form, deadline: event.target.value })}
                    />
                  </Field>
                  <p className="sm:col-span-2 text-[11px] leading-relaxed text-gray-500">
                    Same-day work reminds the assigned person and the person who opened the job at 10:00 if it is still untouched. A deadline alerts admins once it passes.
                  </p>
                  <Field label="Floor Instructions / Notes" className="sm:col-span-2">
                    <Input
                      placeholder="e.g. 2B finish required, handle with care"
                      value={form.notes}
                      onChange={(event) => setForm({ ...form, notes: event.target.value })}
                    />
                  </Field>
                  <DialogFooter className="mt-3 flex items-center justify-end gap-2 sm:col-span-2 border-t border-gray-100 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50"
                      onClick={() => setShowCreate(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={held || busy}
                      className="rounded-xl bg-green-600 font-semibold text-white shadow-sm shadow-green-600/20 hover:bg-green-700 transition-all"
                    >
                      Confirm & Launch Job
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : null}
          </div>
        }
      />

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading ? (
        <PageLoading label="Loading production jobs" variant="table" cols={4} count={5} />
      ) : (
        <div className="space-y-3">
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_auto_16rem]">
          <FilterPanel title="Department">
            <button
              type="button"
              className={cn("rounded-md px-3 py-1.5 text-xs font-semibold", dept === "all" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-50")}
              onClick={() => setQuery({ dept: "all" })}
            >
              All
            </button>
            {orderedOps.map((operation) => {
              const row = summary?.departments.find((item) => item.operation_id === operation.id)
              const on = dept === operation.id
              return (
                <button
                  key={operation.id}
                  type="button"
                  className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold", on ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-50")}
                  onClick={() => setQuery({ dept: operation.id })}
                >
                  <span className="size-1.5 rounded-full" style={{ background: stageColor(operation.name) }} />
                  {departmentLabel(operation.name)} {row?.entries ?? 0}
                </button>
              )
            })}
          </FilterPanel>
          <TimelineJump />
          <FilterPanel title="Sort">
            <select
              className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)]"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="deadline">Deadline</option>
              <option value="quantity">Quantity</option>
              <option value="stage">Workflow stage</option>
              <option value="complete">Most complete first</option>
            </select>
          </FilterPanel>
        </div>
        <DateRangeBar from={rangeFrom} to={rangeTo} onChange={(from, to) => setQuery({ from, to })} />
        {floorLoading ? (
          <div className="space-y-3" role="status" aria-label="Loading floor metrics">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
              <Loader2 className="size-3.5 animate-spin text-[var(--scheme)]" />
              Loading floor summary & entries…
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          </div>
        ) : dept === "all" ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {(summary?.departments ?? []).map((row) => (
              <button
                key={row.operation_id}
                type="button"
                className="rounded-2xl border border-gray-200 bg-white p-4 text-left shadow-xs hover:bg-gray-50"
                onClick={() => setQuery({ dept: row.operation_id })}
              >
                <p className="text-sm font-bold text-gray-900">{departmentLabel(row.name)}</p>
                <p className="mt-2 text-xs text-gray-600">Made {totals(row.output)}</p>
                <p className="text-xs text-gray-600">Used {totals(row.used)}</p>
                <p className="text-xs text-gray-600">Scrap {scrapLabel(row.scrap, row.scrap_pct)}</p>
                <p className="mt-1 text-[11px] text-gray-400">{row.entries} lines · {row.workers} people · {row.open_jobs} open jobs</p>
              </button>
            ))}
          </div>
        ) : (
          <section className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <Metric label="Made" value={totals(currentSummary?.output)} />
              <Metric label="Used" value={totals(currentSummary?.used)} />
              <Metric label="Scrap" value={scrapLabel(currentSummary?.scrap, currentSummary?.scrap_pct)} />
              <Metric label="People" value={String(currentSummary?.workers ?? 0)} />
              <Metric label="Lines" value={String(currentSummary?.entries ?? 0)} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(currentSummary?.people ?? []).map((person) => (
                <button
                  key={person.worker_id}
                  type="button"
                  className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700"
                  onClick={() => navigate(`/people/${person.worker_id}?from=${rangeFrom}&to=${rangeTo}`)}
                >
                  {person.name} · {totals(person.made)}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-gray-400">
                  <tr>
                    <th className="px-3 py-2 font-bold">Date</th>
                    <th className="px-3 py-2 font-bold">People</th>
                    <th className="px-3 py-2 font-bold">Made</th>
                    <th className="px-3 py-2 font-bold">Used</th>
                    <th className="px-3 py-2 font-bold">Scrap</th>
                    <th className="px-3 py-2 font-bold">Note</th>
                    <th className="px-3 py-2 font-bold">Logged by</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-400">Nothing logged in this range.</td></tr>
                  ) : visibleEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="cursor-pointer border-t border-gray-100 hover:bg-gray-50"
                      onClick={() => {
                        if (entry.from_job) {
                          setError("This line came from a job. Revert the stage instead")
                          return
                        }
                        setEditingEntry(entry)
                        setEntryOpen(true)
                      }}
                    >
                      <td className="px-3 py-2 font-medium text-gray-900">{dayLabel(entry.entry_date)}</td>
                      <td className="px-3 py-2">{entry.workers.map((worker) => worker.name).join(", ") || "—"}</td>
                      <td className="px-3 py-2">{amount(entry.output_quantity)} {entry.output_unit} {entry.output_name}</td>
                      <td className="px-3 py-2">{entry.input_name ? `${amount(entry.input_quantity)} ${entry.input_unit ?? ""} ${entry.input_name}` : "—"}</td>
                      <td className="px-3 py-2">{Number(entry.scrap_quantity) > 0 ? `${amount(entry.scrap_quantity)} ${entry.scrap_unit ?? entry.output_unit}` : "—"}</td>
                      <td className="px-3 py-2 text-gray-500">{entry.notes ?? ""}{entry.from_job ? " · From job" : ""}</td>
                      <td className="px-3 py-2 text-gray-500">{entry.created_by_name ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-center">
            <p className="text-xs font-medium tracking-[0.4px] text-[var(--ink-soft)]">Production queue</p>
            <p className="mt-1 text-xs text-[var(--ink-soft)]">Open a job to work the stage</p>
          </div>
          <div className="border-b border-[var(--line)] px-4 py-3">
            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Status</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${counts.all})`, "bg-emerald-700"],
                  ["pending", `Pending (${counts.pending})`, "bg-slate-600"],
                  ["in_progress", `In Progress (${counts.in_progress})`, "bg-blue-600"],
                  ["awaiting_approval", `Awaiting (${counts.awaiting_approval})`, "bg-amber-600"],
                  ["completed", `Completed (${counts.completed})`, "bg-emerald-600"],
                  ["cancelled", `Cancelled (${counts.cancelled})`, "bg-rose-600"],
                ] as const
              ).map(([id, label, tone]) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-semibold",
                    statusFilter === id ? `${tone} text-white` : "text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
                  )}
                  onClick={() => keepPlace(() => setStatusFilter(id))}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-[28rem] flex-col">
                {visibleJobs.length === 0 ? (
                  <p className="flex flex-1 items-center justify-center px-4 text-center text-xs text-[var(--ink-soft)]">
                    No active jobs
                  </p>
                ) : (
                  visibleJobs.map((job) => {
                    const isSelected = selected?.id === job.id
                    const isRowLoading = loadingJobId === job.id
                    const ink = job.current_operation_name && (job.status === "in_progress" || job.status === "active")
                      ? stageInk(job.current_operation_name)
                      : undefined
                    return (
                      <Fragment key={job.id}>
                      {isSelected ? null : (
                      <div
                        aria-busy={isRowLoading}
                        className={cn(
                          "grid cursor-pointer grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] items-center gap-x-6 px-5 py-4 transition-colors",
                          isRowLoading ? "bg-[var(--scheme-soft)]/50 pointer-events-none" : "hover:bg-[var(--hover)]"
                        )}
                        onClick={() => void toggle(job.id)}
                      >
                        <span className="flex items-center gap-2 truncate text-[15px] font-semibold text-[var(--ink)]">
                          {isRowLoading ? <Loader2 className="size-4 shrink-0 animate-spin text-[var(--scheme)]" /> : null}
                          <span className="truncate">{job.product_name ?? "Custom Job"}</span>
                        </span>
                        <span className="truncate text-xs text-[var(--ink-muted)]">
                          Started {localStamp(job.created_at)}
                          {job.created_by_name ? ` · ${job.created_by_name}` : ""}
                        </span>
                        <span className="truncate text-xs text-[var(--ink-muted)]">
                          {durationLabel(job.estimated_minutes || 0)}
                          {job.assigned_user_name ? ` · ${job.assigned_user_name}` : ""}
                          <span className="mx-2 text-[var(--line-strong)]">·</span>
                          Target {quantityLabel(job.quantity)}
                          <span className="mx-2 text-[var(--line-strong)]">·</span>
                          <span className="font-semibold text-[var(--ink)]" style={ink ? { color: ink } : undefined}>{currentStage(job)}</span>
                        </span>
                        {isRowLoading ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--scheme)]/30 bg-[var(--scheme-soft)] px-2 py-1 text-[11px] font-medium text-[var(--scheme)]">
                            Loading…
                          </span>
                        ) : user?.role_name === "super_admin" && job.status !== "completed" && job.status !== "cancelled" ? (
                          <button
                            type="button"
                            className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--hover)]"
                            aria-label="Edit job"
                            onClick={(event) => beginEdit(job, event)}
                          >
                            <Pencil className="size-3.5" />
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                      )}
                      <div>
                          <div className={cn("grid transition-[grid-template-rows] duration-300 ease-out", isSelected || isRowLoading ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                            <div className={cn("min-h-0 overflow-hidden", (isSelected || isRowLoading) && "px-3 py-3")}>
                              {isRowLoading ? (
                                <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-5 animate-fade-in">
                                  <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
                                    <div className="space-y-2">
                                      <div className="flex items-center gap-2">
                                        <Loader2 className="size-4 animate-spin text-[var(--scheme)]" />
                                        <span className="text-sm font-semibold text-[var(--ink)]">Loading {job.product_name ?? "job"} details…</span>
                                      </div>
                                      <Skeleton className="h-3.5 w-64" />
                                    </div>
                                    <Skeleton className="h-8 w-20 rounded-lg" />
                                  </div>
                                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    <Skeleton className="h-14 rounded-lg" />
                                    <Skeleton className="h-14 rounded-lg" />
                                    <Skeleton className="h-14 rounded-lg" />
                                    <Skeleton className="h-14 rounded-lg" />
                                  </div>
                                  <div className="grid gap-4 lg:grid-cols-12">
                                    <div className="space-y-3 lg:col-span-4">
                                      <Skeleton className="h-44 rounded-xl" />
                                      <Skeleton className="h-24 rounded-xl" />
                                    </div>
                                    <div className="lg:col-span-8">
                                      <Skeleton className="h-72 rounded-xl" />
                                    </div>
                                  </div>
                                </div>
                              ) : isSelected && selected ? (
          <section className={cn("relative z-10 @container space-y-5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface-2)] p-4 sm:p-6 text-[var(--ink)] animate-fade-in", held && "pointer-events-none")}>
            {/* Header Strip */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-4">
              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => void toggle(selected.id)}>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-[var(--ink)]">{selected.product_name}</h2>
                  <StatusBadge status={selected.status} />
                  <span
                    className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--ink-muted)]"
                    style={selected.current_operation_name && (selected.status === "in_progress" || selected.status === "active") ? { color: stageInk(selected.current_operation_name) } : undefined}
                  >
                    {currentStage(selected)}
                  </span>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
                  <span>Started {localStamp(selected.created_at)}{selected.created_by_name ? ` · ${selected.created_by_name}` : ""}</span>
                  {selected.assigned_user_name ? <span>· Assigned to <strong className="text-[var(--ink)]">{selected.assigned_user_name}</strong></span> : null}
                  {selected.due_at ? <span>· Due {localStamp(selected.due_at)}</span> : null}
                  {selected.events[0] ? (
                    <span>· Latest: {localStamp(selected.events[0].at)} ({selected.events[0].user_name})</span>
                  ) : priorFinish ? (
                    <span>· Latest: {localStamp(priorFinish.completed_at)} ({departmentLabel(priorFinish.operation_name) || "Stage"} finished)</span>
                  ) : null}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {user?.role_name === "super_admin" && selected.status !== "completed" && selected.status !== "cancelled" ? (
                  <button
                    type="button"
                    className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2 text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                    aria-label="Edit job"
                    onClick={(event) => beginEdit(selected, event)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                  onClick={() => void toggle(selected.id)}
                >
                  <ChevronUp className="size-3.5" />
                  Collapse
                </button>
              </div>
            </div>

            {/* 4 Clean Summary Metric Chips */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-soft)]">Target Qty</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-[var(--ink)]">{quantityLabel(selected.quantity)}</p>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-soft)]">Pieces Here</p>
                <p className="mt-1 text-base font-semibold tabular-nums text-[var(--ink)]">{selected.pieces_here ?? selected.good_quantity ?? "0"}</p>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-soft)]">Sheets (Held / Taken / Rem)</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--ink)]">
                  {selected.sheets_held ?? "0"} / {selected.sheets_taken ?? "0"} / {selected.remnant_returned ?? "0"}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-soft)]">Est. Duration</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                  <Clock className="size-3.5 text-[var(--ink-soft)]" />
                  {durationLabel(selected.estimated_minutes || 0)}
                </p>
              </div>
            </div>

            {(active?.sends ?? []).some((row) => Number(row.still_out) > 0) ? (
              <p className="rounded-lg border border-amber-300/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                Outside at vendor: {(active?.sends ?? [])
                  .filter((row) => Number(row.still_out) > 0)
                  .map((row) => `${row.still_out} at ${row.supplier_name}`)
                  .join(", ")}
              </p>
            ) : null}

            {/* 12-Column Asymmetrical Workspace: Context (4 cols) + Stage Actions (8 cols) */}
            <div className="grid items-start gap-5 lg:grid-cols-12">
              {/* Left 4 Columns: Workflow Route, Materials, History/Variances */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-soft)]">Workflow Route</p>
                  <WorkflowCurve stages={selected.stages} />
                  {selected.status === "awaiting_approval" ? (
                    <p className="mt-2.5 text-xs font-medium text-amber-300">Waiting for approval</p>
                  ) : null}
                  {selected.stages.some((stage) => stageDone(stage.status)) &&
                  (selected.status === "in_progress" || selected.status === "awaiting_approval") &&
                  (can("edit_inventory") || can("approve_jobs") || selected.stages.some((stage) => stage.assigned_user_id === user?.id)) ? (
                    <form
                      className="mt-4 space-y-2 border-t border-[var(--line)] pt-3"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void act("/revert", { note: revertNote }).then((ok) => {
                          if (ok) setRevertNote("")
                        })
                      }}
                    >
                      <Input
                        className="h-8 text-xs"
                        value={revertNote}
                        placeholder="Why step back?"
                        onChange={(event) => setRevertNote(event.target.value)}
                      />
                      <Button type="submit" disabled={held || busy || revertNote.trim().length < 3} variant="outline" size="sm" className="h-8 w-full rounded-lg text-xs">
                        <Undo2 className="mr-1 size-3.5" />
                        Step back stage
                      </Button>
                    </form>
                  ) : null}
                </div>

                {/* Materials Card */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
                  <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-soft)]">
                    <Boxes className="size-3.5 text-[var(--scheme)]" />
                    <span>Materials</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {selected.inputs.length === 0 ? (
                      <p className="text-[var(--ink-soft)]">No materials attached to this job.</p>
                    ) : (
                      selected.inputs.map((input) => (
                        <div key={input.id} className="flex items-center justify-between gap-2 border-b border-[var(--line)] py-1.5 last:border-0">
                          <span className="font-medium text-[var(--ink)]">
                            {input.item_name}
                            {input.kind === "sheet" && Number(input.taken_quantity || 0) > 0 ? ` · taken ${input.taken_quantity}, held ${input.held_quantity ?? "0"}` : ""}
                          </span>
                          {can("approve_jobs") && (selected.status === "in_progress" || selected.status === "awaiting_approval") ? (
                            <label className="flex items-center gap-1.5 text-[var(--ink-soft)]">
                              Plan
                              <Input
                                className="h-7 w-16 text-xs"
                                type="number"
                                min="0"
                                step="any"
                                value={plans[input.id] ?? input.planned_quantity}
                                onChange={(event) => setPlans({ ...plans, [input.id]: event.target.value })}
                              />
                            </label>
                          ) : (
                            <span className="text-[var(--ink-muted)]">
                              <strong className="text-[var(--ink)]">{input.planned_quantity}</strong>
                              {input.available != null ? <span className="text-[var(--ink-soft)]"> · free {input.available}</span> : null}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {can("approve_jobs") &&
                  selected.inputs.length > 0 &&
                  (selected.status === "in_progress" || selected.status === "awaiting_approval") ? (
                    <form
                      className="mt-3 flex gap-2 border-t border-[var(--line)] pt-3"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void act("/requirements", {
                          note: planNote,
                          inputs: selected.inputs.map((input) => ({
                            input_id: input.id,
                            planned_quantity: plans[input.id] ?? input.planned_quantity,
                          })),
                        }).then((ok) => {
                          if (ok) setPlanNote("")
                        })
                      }}
                    >
                      <Input
                        className="h-8 text-xs"
                        value={planNote}
                        placeholder="Reason for change"
                        onChange={(event) => setPlanNote(event.target.value)}
                      />
                      <Button type="submit" disabled={held || busy || planNote.trim().length < 3} size="sm" variant="outline" className="h-8 shrink-0 rounded-lg text-xs">
                        Update
                      </Button>
                    </form>
                  ) : null}
                </div>

                {/* Activity & Variances Tabbed Card */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
                  <div className="mb-3 flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-1">
                    <button
                      type="button"
                      className={cn(
                        "flex-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        detailTab === "updates" ? "bg-[var(--scheme)] text-[var(--scheme-fg)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      )}
                      onClick={() => setDetailTab("updates")}
                    >
                      Updates ({selected.events.length})
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "flex-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        detailTab === "variance" ? "bg-[var(--scheme)] text-[var(--scheme-fg)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      )}
                      onClick={() => setDetailTab("variance")}
                    >
                      Waste / Extra ({selected.variances.length})
                    </button>
                  </div>

                  {detailTab === "updates" ? (
                    selected.events.length === 0 && !selected.stages.some((stage) => stage.completed_at) ? (
                      <p className="text-xs text-[var(--ink-soft)]">Stage moves from here on record the person and time.</p>
                    ) : (
                      <ul className="max-h-60 space-y-2.5 overflow-y-auto custom-scroll pr-1">
                        {selected.events.map((event, index) => (
                          <li key={`${event.at}-${index}`} className="border-b border-[var(--line)] pb-2 last:border-0">
                            <p className="text-[11px] text-[var(--ink-soft)]">
                              {localStamp(event.at)} · {event.user_name}
                            </p>
                            <p className="text-xs leading-snug text-[var(--ink)]">{event.detail}</p>
                            {event.worker ? (
                              <p className="text-[11px] font-semibold" style={{ color: stageInk(event.stage ?? "") }}>Done by {event.worker}</p>
                            ) : null}
                          </li>
                        ))}
                        {selected.events.length === 0
                          ? [...selected.stages]
                              .reverse()
                              .filter((stage) => stage.completed_at)
                              .map((stage) => (
                                <li key={stage.id} className="border-b border-[var(--line)] pb-2 last:border-0">
                                  <p className="text-[11px] text-[var(--ink-soft)]">{localStamp(stage.completed_at)}</p>
                                  <p className="text-xs leading-snug text-[var(--ink)]">
                                    {departmentLabel(stage.operation_name) || "Stage"} finished
                                    {stage.polish_type ? ` (${stage.polish_type})` : ""}
                                  </p>
                                </li>
                              ))
                          : null}
                      </ul>
                    )
                  ) : (
                    <div className="space-y-3">
                      {selected.variances.length === 0 ? (
                        <p className="text-xs text-[var(--ink-soft)]">Nothing logged beyond the plan.</p>
                      ) : (
                        <ul className="space-y-2">
                          {selected.variances.map((row, index) => (
                            <li key={`${row.at}-${index}`} className="text-xs border-b border-[var(--line)] pb-2 last:border-0">
                              <p className="font-medium text-[var(--ink)]">
                                <span
                                  className={cn(
                                    "mr-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                                    row.kind === "extra_made"
                                      ? "tone tone-emerald"
                                      : row.kind === "extra_used"
                                        ? "tone tone-amber"
                                        : "tone tone-rose",
                                  )}
                                >
                                  {row.kind === "extra_made" ? "Extra made" : row.kind === "extra_used" ? "Extra used" : "Wasted"}
                                </span>
                                {row.quantity} {row.item_name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                                {localStamp(row.at)} · {row.user_name}
                                {row.stage ? ` · ${row.stage}` : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                      {(selected.status === "in_progress" || selected.status === "awaiting_approval") &&
                      (can("edit_inventory") || can("approve_jobs") || selected.stages.some((stage) => stage.assigned_user_id === user?.id)) ? (
                        <form
                          className="grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-3"
                          onSubmit={(event) => {
                            event.preventDefault()
                            void act("/variances", variance).then((ok) => {
                              if (ok) setVariance({ kind: "waste", item_name: "", quantity: "", note: "" })
                            })
                          }}
                        >
                          <select
                            className="col-span-2 h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2 text-xs text-[var(--ink)]"
                            value={variance.kind}
                            onChange={(event) => setVariance({ ...variance, kind: event.target.value })}
                          >
                            <option value="waste">Wasted</option>
                            <option value="extra_used">Used more than planned</option>
                            <option value="extra_made">Made extra</option>
                          </select>
                          <Input
                            className="h-8 text-xs"
                            placeholder="Item"
                            value={variance.item_name}
                            onChange={(event) => setVariance({ ...variance, item_name: event.target.value })}
                          />
                          <Input
                            className="h-8 text-xs"
                            type="number"
                            min="0.01"
                            step="any"
                            placeholder="Qty"
                            value={variance.quantity}
                            onChange={(event) => setVariance({ ...variance, quantity: event.target.value })}
                          />
                          <Input
                            className="col-span-2 h-8 text-xs"
                            placeholder="What happened"
                            value={variance.note}
                            onChange={(event) => setVariance({ ...variance, note: event.target.value })}
                          />
                          <Button
                            type="submit"
                            disabled={held || busy || variance.note.trim().length < 3 || !variance.item_name.trim() || !variance.quantity}
                            size="sm"
                            variant="outline"
                            className="col-span-2 h-8 rounded-lg text-xs"
                          >
                            Log variance
                          </Button>
                        </form>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>

              {/* Right 8 Columns: Active Stage Action Desk */}
              <div className="space-y-4 lg:col-span-8">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3.5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-soft)]">Stage Workspace</p>
                      <h3 className="mt-0.5 text-base font-semibold text-[var(--ink)]">{currentStage(selected)}</h3>
                    </div>

                    {active && (active.assigned_user_id === user?.id || can("edit_inventory")) ? (
                      <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-1">
                        <button
                          type="button"
                          className={cn(
                            "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                            stageMode === "desk" ? "bg-[var(--scheme)] text-[var(--scheme-fg)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          )}
                          onClick={() => setStageMode("desk")}
                        >
                          Stage Desk
                        </button>
                        <button
                          type="button"
                          className={cn(
                            "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                            stageMode === "quick" ? "bg-[var(--scheme)] text-[var(--scheme-fg)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          )}
                          onClick={() => setStageMode("quick")}
                        >
                          Quick Complete
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {selected.status === "pending" ? (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[var(--ink)]">Ready to begin production</p>
                        <p className="text-xs text-[var(--ink-muted)]">Hold required materials and open the first stage.</p>
                      </div>
                      <Button
                        type="button"
                        onClick={() => void act("/start")}
                      >
                        <Factory className="mr-1.5 size-4" />
                        Start Production & Hold Stock
                      </Button>
                    </div>
                  ) : null}

                  {active && (active.assigned_user_id === user?.id || can("edit_inventory")) ? (
                    stageMode === "desk" && active.operation_id && (selected.status === "pending" || selected.status === "in_progress") ? (
                      <StageDesk
                        jobId={selected.id}
                        jobStatus={selected.status}
                        quantity={active.finish_quantity || selected.quantity}
                        remaining={String(Math.max(0, Number(active.finish_quantity || selected.quantity) - Number(active.good_quantity || 0) - Number(active.outside_quantity || 0)))}
                        busy={held || busy}
                        inputs={selected.inputs.map((input) => ({
                          input_id: input.id,
                          item_name: input.item_name || "Item",
                          planned_quantity: input.planned_quantity,
                          kind: input.kind,
                          taken_quantity: input.taken_quantity,
                        }))}
                        machines={deskMachines}
                        stage={{ ...active, operation_id: active.operation_id }}
                        post={async (path, body) => {
                          const suffix = path.replace(`/api/production-jobs/${selected.id}`, "")
                          return act(suffix, body)
                        }}
                      />
                    ) : (
                      <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4">
                        <p className="text-xs text-[var(--ink-muted)]">
                          Select up to 3 workers and complete this entire stage in one action.
                        </p>
                        {active.operation_id ? (
                          <MultiWorkerPicker
                            operationId={active.operation_id}
                            value={stageWorkers}
                            onChange={(ids) => setStageWorkers(ids)}
                          />
                        ) : null}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                            Good qty
                            <Input className="h-10" type="number" min="0" step="any" value={stageQty} onChange={(event) => setStageQty(event.target.value)} />
                          </label>
                          <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                            Scrap qty
                            <Input className="h-10" type="number" min="0" step="any" value={stageScrap} onChange={(event) => setStageScrap(event.target.value)} />
                          </label>
                        </div>
                        {active.operation_name?.toLowerCase() === "polishing" ? (
                          <div className="flex flex-wrap gap-2.5 pt-1">
                            <Button
                              type="button"
                              disabled={stageWorkers.length === 0}
                              onClick={() => void act(`/stages/${active.id}/complete`, { polish_type: "dry", worker_ids: stageWorkers, quantity: stageQty || selected.quantity, scrap_quantity: stageScrap || "0" })}
                            >
                              Finish Dry Polish
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={stageWorkers.length === 0}
                              onClick={() => void act(`/stages/${active.id}/complete`, { polish_type: "wet", worker_ids: stageWorkers, quantity: stageQty || selected.quantity, scrap_quantity: stageScrap || "0" })}
                            >
                              Finish Wet Polish
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            disabled={stageWorkers.length === 0}
                            onClick={() => void act(`/stages/${active.id}/complete`, { worker_ids: stageWorkers, quantity: stageQty || selected.quantity, scrap_quantity: stageScrap || "0" })}
                          >
                            <CheckCircle2 className="mr-1.5 size-4" />
                            Mark Stage Complete
                          </Button>
                        )}
                      </div>
                    )
                  ) : null}

                  {selected.status === "awaiting_approval" && can("approve_jobs") ? (
                    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-xs text-[var(--ink-muted)]">
                      <p>
                        Good recorded <strong className="text-[var(--ink)]">{selected.good_quantity ?? "0"}</strong> · scrap <strong className="text-[var(--ink)]">{selected.scrap_quantity ?? "0"}</strong>
                        {selected.problem_reason ? ` · problem: ${selected.problem_reason}` : ""}
                        {selected.inputs.some((input) => input.kind === "sheet" && Number(input.taken_quantity || 0) > 0)
                          ? " · Sheets already taken are not deducted again."
                          : ""}
                      </p>
                      <form
                        className="flex flex-wrap items-end gap-3"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const made = new FormData(event.currentTarget).get("produced")
                          void act("/approve", {
                            produced_quantity: String(made || "0"),
                            inputs: selected.inputs.map((input) => ({
                              input_id: input.id,
                              actual_quantity: Number(input.taken_quantity || 0) > 0 ? input.taken_quantity : input.planned_quantity,
                              wastage_quantity: "0",
                            })),
                          })
                        }}
                      >
                        <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                          Pieces produced
                          <Input name="produced" type="number" min="0" step="any" required defaultValue={String(Number(selected.quantity))} className="h-10 w-32" />
                        </label>
                        <Button type="submit" className="h-10">
                          <CheckCircle2 className="mr-1.5 size-4" />
                          Approve Finished Output
                        </Button>
                      </form>
                    </div>
                  ) : null}

                  {selected.status === "completed" || selected.status === "cancelled" ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      This job is {selected.status}. No further floor actions are needed.
                    </p>
                  ) : null}

                  {/* Collapsible Cancel Job Section */}
                  {(can("approve_jobs") || can("edit_inventory")) &&
                  selected.status !== "completed" &&
                  selected.status !== "cancelled" ? (
                    <div className="border-t border-[var(--line)] pt-3">
                      {!showCancel ? (
                        <button
                          type="button"
                          className="text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--money-down)]"
                          onClick={() => setShowCancel(true)}
                        >
                          Need to cancel this job?
                        </button>
                      ) : (
                        <form
                          className="flex flex-wrap items-center gap-2"
                          onSubmit={(event) => {
                            event.preventDefault()
                            void act("/cancel", { reason: cancelReason, produced_quantity: "0", inputs: [] })
                          }}
                        >
                          <Input
                            className="h-9 flex-1 min-w-48 text-xs"
                            value={cancelReason}
                            placeholder="Reason for job cancellation..."
                            onChange={(event) => setCancelReason(event.target.value)}
                          />
                          <Button type="submit" disabled={held || busy} variant="destructive" size="sm" className="h-9 shrink-0">
                            <XCircle className="mr-1 size-3.5" />
                            Confirm Cancel
                          </Button>
                          <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => setShowCancel(false)}>
                            Keep
                          </Button>
                        </form>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
                              ) : null}
                            </div>
                          </div>
                      </div>
                      </Fragment>
                    )
                  })
                )}
          </div>
        </section>
        </div>
      )}
      {editJob ? (
        <Dialog open onOpenChange={(open) => { if (!open) setEditJob(null) }}>
          <DialogContent className="production-dialog sm:max-w-lg border-gray-200 bg-white">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-gray-900">Edit {editJob.product_name}</DialogTitle>
            </DialogHeader>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void saveEdit(event)}>
              <Field label="Target quantity" required>
                <Input type="number" min="0.001" step="any" value={editForm.quantity} onChange={(event) => setEditForm({ ...editForm, quantity: event.target.value })} />
              </Field>
              <Field label="Days">
                <Input type="number" min="0" value={editForm.days} onChange={(event) => setEditForm({ ...editForm, days: event.target.value })} />
              </Field>
              <Field label="Hours">
                <Input type="number" min="0" max="23" value={editForm.hours} onChange={(event) => setEditForm({ ...editForm, hours: event.target.value })} />
              </Field>
              <Field label="Deadline" className="sm:col-span-2">
                <Input type="datetime-local" value={editForm.deadline} onChange={(event) => setEditForm({ ...editForm, deadline: event.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <SearchSelect label="Assign to" options={people} value={editForm.assigned_user_id} onChange={(assigned_user_id) => setEditForm({ ...editForm, assigned_user_id })} />
              </div>
              <Field label="Instructions" className="sm:col-span-2">
                <Input value={editForm.notes} onChange={(event) => setEditForm({ ...editForm, notes: event.target.value })} />
              </Field>
              <DialogFooter className="sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setEditJob(null)}>Cancel</Button>
                <Button type="submit" disabled={held} className="bg-green-600 text-white hover:bg-green-700">Save job</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
      <FloorEntryDialog
        key={editingEntry?.id ?? "new"}
        open={entryOpen}
        onOpenChange={setEntryOpen}
        departments={orderedOps}
        presetOperationId={dept}
        initial={editingEntry}
        onSaved={() => void reloadFloor().catch((caught) => setError(errorMessage(caught)))}
      />
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-3 py-2 shadow-xs">
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{label}</p>
      <p className="mt-1 text-sm font-semibold text-gray-900">{value}</p>
    </div>
  )
}
