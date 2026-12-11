import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Link, useLocation } from "react-router-dom"
import {
  BarChart3,
  Check,
  ChevronDown,
  History,
  Layers,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle, StatusBadge } from "@/components/plant-ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { roleCan } from "@/lib/access"
import { departmentLabel } from "@/lib/labels"
import { api, downloadFile, errorMessage, peek, rupees } from "@/lib/api"
import { cn } from "@/lib/utils"

type Period = "today" | "yesterday" | "week" | "days7" | "month" | "days30" | "year"
type PlannerOrder = { id: string; label: string; customer_name: string; place: string; created_at: string }
type PlannerJob = { id: string; product_name: string | null; department: string | null; status: string; due_at: string | null }
type ScrapPerson = { name: string; good: string; scrap: string }
type DepartmentScrap = {
  name: string
  percent: string
  good: string
  scrap: string
  allowance: string
  good_after: string
  people: ScrapPerson[]
}
type Planner = {
  orders: PlannerOrder[]
  gst_sales?: string | null
  non_gst_sales?: string | null
  jobs: PlannerJob[]
  raw_count: number
  product_count: number
  departments: DepartmentScrap[]
  late_jobs: { id: string; product_name: string | null; due_at: string; status: string; current_operation_name: string | null }[]
  unpaid_count: number
  unpaid_total?: string | null
}
type Stock = { id?: string; kind: string; name: string; on_hand: string; held: string; available: string; status: string }
type Hold = { quantity: string; label: string; kind: string; to: string | null }

function statusTags(status: string) {
  const low = status === "low" || status === "low_stock" || status.endsWith("_low")
  const base = status.replace(/_low$/, "")
  const tags: string[] = []
  if (base && base !== "low" && base !== "low_stock") tags.push(base)
  if (low) tags.push("low")
  if (tags.length === 0) tags.push(status || "normal")
  return tags
}

function statusLabel(tag: string) {
  if (tag === "being_manufactured") return "Being manufactured"
  if (tag === "in_use") return "In use"
  if (tag === "low") return "Low"
  if (tag === "normal") return "Normal"
  return tag.replaceAll("_", " ")
}

function StockStatus({ status }: { status: string }) {
  const low = status === "low" || status === "low_stock" || status.endsWith("_low")
  const base = status.replace(/_low$/, "")
  if (!low && base !== "being_manufactured") return <StatusBadge status={status} />
  return (
    <span className="inline-flex flex-wrap justify-center gap-1">
      {base && base !== "low" && base !== "low_stock" ? (
        <StatusBadge status={base === "being_manufactured" ? "manufactured" : base} label={base.replaceAll("_", " ")} />
      ) : null}
      {low ? <StatusBadge status="low_stock" label="Low" /> : null}
    </span>
  )
}
type Movement = { created_at: string; quantity: string; reason: string; note: string | null }
const RANGES: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "days7", label: "Last 7 days" },
  { id: "month", label: "This month" },
  { id: "days30", label: "Last 30 days" },
  { id: "year", label: "This year" },
]

function compact(value: string | number | null | undefined) {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount)) return "0"
  const abs = Math.abs(amount)
  const sign = amount < 0 ? "-" : ""
  if (abs >= 10000000) return `${sign}${(abs / 10000000).toFixed(abs >= 100000000 ? 0 : 1)}Cr`
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(abs >= 1000000 ? 0 : 1)}Lk`
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}K`
  return amount.toLocaleString("en-IN", { maximumFractionDigits: 3 })
}

function when(value: string | null) {
  if (!value) return "—"
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
}

function istDay(offset = 0) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  return offset === 0 ? today : shiftDay(today, offset)
}

function shiftDay(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

type LedgerSpan = "days30" | "today" | "yesterday" | "month" | "day" | "range"

function ledgerDates(span: LedgerSpan, from: string, to: string) {
  const today = istDay()
  if (span === "today") return { from: today, to: today }
  if (span === "yesterday") {
    const day = shiftDay(today, -1)
    return { from: day, to: day }
  }
  if (span === "month") return { from: `${today.slice(0, 8)}01`, to: today }
  if (span === "day") return from ? { from, to: from } : null
  if (span === "range") return from && to ? { from, to } : null
  return { from: shiftDay(today, -29), to: today }
}

function ledgerGroup(iso: string) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso))
  const today = istDay()
  const shown = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  if (day === today) return `Today, ${shown}`
  if (day === shiftDay(today, -1)) return `Yesterday, ${shown}`
  const month = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long" })
  return day.slice(0, 4) === today.slice(0, 4) ? month : `${month} ${day.slice(0, 4)}`
}

function pinRank(pins: string[], key: string) {
  const index = pins.indexOf(key)
  return index === -1 ? pins.length + 1 : index
}

function WasteMark({ good, scrap }: { good: number; scrap: number }) {
  const total = good + scrap
  const share = total > 0 ? Math.min(100, (scrap / total) * 100) : 0
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]" aria-hidden>
      <div className="h-full" style={{ width: `${share}%`, background: "var(--money-down)" }} />
    </div>
  )
}

function RangeMenu({
  period,
  open,
  onOpen,
  onPick,
}: {
  period: Period
  open: boolean
  onOpen: (open: boolean) => void
  onPick: (period: Period) => void
}) {
  return (
    <div className="relative" data-range="">
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)]"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
      >
        {RANGES.find((item) => item.id === period)?.label}
        <ChevronDown className="size-3.5 text-[var(--ink-soft)]" />
      </button>
      {open ? (
        <div className="pop-grow absolute right-0 z-40 mt-2 w-44 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                "flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium",
                period === item.id ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink)] hover:bg-[var(--hover)]",
              )}
              onClick={() => {
                onPick(item.id)
                onOpen(false)
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ColumnPin({
  label,
  align = "left",
  width,
  open,
  choices,
  pins,
  box,
  buttonRef,
  menuRef,
  onOpen,
  onPlace,
  onToggle,
}: {
  label: string
  align?: "left" | "right" | "center"
  width: number
  open: boolean
  choices: { id: string; label: string }[]
  pins: string[]
  box: { top: number; left: number }
  buttonRef: RefObject<HTMLButtonElement | null>
  menuRef: RefObject<HTMLDivElement | null>
  onOpen: (open: boolean) => void
  onPlace: (box: { top: number; left: number }) => void
  onToggle: (id: string) => void
}) {
  const justify = align === "right" ? "justify-end" : align === "center" ? "justify-center" : "justify-start"
  return (
    <TableHead className="p-0 text-xs font-bold text-gray-700">
      <button
        ref={buttonRef}
        type="button"
        data-ledger-menu=""
        className={cn("flex h-11 w-full items-center gap-1 px-4 uppercase", justify)}
        aria-expanded={open}
        onClick={() => {
          const rect = buttonRef.current?.getBoundingClientRect()
          if (rect) onPlace({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - width - 8) })
          onOpen(!open)
        }}
      >
        {label}{pins.length > 0 ? ` · ${pins.length}` : ""}
        <ChevronDown className="size-3.5" />
      </button>
      {open ? createPortal(
        <div
          ref={menuRef}
          data-ledger-menu=""
          className="pop-grow fixed z-50 rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-3 text-left normal-case"
          style={{ top: box.top, left: box.left, width, transformOrigin: "top left" }}
        >
          <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
          <div className="mt-2 grid max-h-60 gap-1.5 overflow-auto">
            {choices.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">Nothing in this list.</p> : null}
            {choices.map((choice) => (
              <button key={choice.id} type="button" className="flex items-center justify-between gap-2" onClick={() => onToggle(choice.id)}>
                <span className="text-xs font-medium text-[var(--ink)]">{choice.label}</span>
                {pins.includes(choice.id) ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      ) : null}
    </TableHead>
  )
}

export function ReportsPage() {
  const { user } = useAuth()
  const shown = useLocation().pathname === "/reports"
  const [planner, setPlanner] = useState<Planner | null>(null)
  const [stock, setStock] = useState<Stock[]>(
    () => peek<{ stock: Stock[] }>("/api/reports/inventory")?.stock ?? [],
  )
  const [movements, setMovements] = useState<Movement[]>(
    () => peek<{ movements: Movement[] }>("/api/reports/inventory")?.movements ?? [],
  )
  const [error, setError] = useState("")
  const [month, setMonth] = useState(() => {
    const now = new Date()
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now)
    return parts.slice(0, 7)
  })
  const [period, setPeriod] = useState<Period>("today")
  const [rangeOpen, setRangeOpen] = useState(false)
  const [dockRange, setDockRange] = useState(false)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const [pastOpen, setPastOpen] = useState(false)
  const rangeAnchor = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(() => peek("/api/reports/inventory") === undefined)
  const [plannerReady, setPlannerReady] = useState(false)
  const money = roleCan(user?.role_name, "view_financials")
  const seesWages = roleCan(user?.role_name, "manage_staff_users") || roleCan(user?.role_name, "view_financials")
  const [wageOwed, setWageOwed] = useState<string | null>(null)
  const [exporting, setExporting] = useState<"sales" | "purchases" | null>(null)
  const [exportMenu, setExportMenu] = useState(false)
  const exportButtonRef = useRef<HTMLButtonElement>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const [exportBox, setExportBox] = useState({ top: 0, left: 0 })
  const [kindPins, setKindPins] = useState<string[]>([])
  const [kindMenu, setKindMenu] = useState(false)
  const [statusPins, setStatusPins] = useState<string[]>([])
  const [statusMenu, setStatusMenu] = useState(false)
  const [statusMenuBox, setStatusMenuBox] = useState({ top: 0, left: 0 })
  const [kindMenuBox, setKindMenuBox] = useState({ top: 0, left: 0 })
  const [holdBox, setHoldBox] = useState({ top: 0, left: 0 })
  const statusButtonRef = useRef<HTMLButtonElement>(null)
  const kindButtonRef = useRef<HTMLButtonElement>(null)
  const statusMenuRef = useRef<HTMLDivElement>(null)
  const kindMenuRef = useRef<HTMLDivElement>(null)
  const holdMenuRef = useRef<HTMLDivElement>(null)
  const holdButtonRef = useRef<HTMLButtonElement | null>(null)
  const [holdsFor, setHoldsFor] = useState<Stock | null>(null)
  const [holds, setHolds] = useState<Hold[]>([])
  const [holdsError, setHoldsError] = useState("")
  const [holdsLoading, setHoldsLoading] = useState(false)
  const [stockQuery, setStockQuery] = useState("")
  const [ledgerOpen, setLedgerOpen] = useState(false)
  const [ledgerSpan, setLedgerSpan] = useState<LedgerSpan>("days30")
  const [ledgerFrom, setLedgerFrom] = useState("")
  const [ledgerTo, setLedgerTo] = useState("")
  const [openStamp, setOpenStamp] = useState<string | null>(null)
  const [ledgerMark, setLedgerMark] = useState("")
  const ledgerBodyRef = useRef<HTMLDivElement>(null)
  const [notePins, setNotePins] = useState<string[]>([])
  const [reasonPins, setReasonPins] = useState<string[]>([])
  const [deltaPins, setDeltaPins] = useState<string[]>([])
  const [noteMenu, setNoteMenu] = useState(false)
  const [reasonMenu, setReasonMenu] = useState(false)
  const [deltaMenu, setDeltaMenu] = useState(false)
  const [noteBox, setNoteBox] = useState({ top: 0, left: 0 })
  const [reasonBox, setReasonBox] = useState({ top: 0, left: 0 })
  const [deltaBox, setDeltaBox] = useState({ top: 0, left: 0 })
  const noteButtonRef = useRef<HTMLButtonElement>(null)
  const reasonButtonRef = useRef<HTMLButtonElement>(null)
  const deltaButtonRef = useRef<HTMLButtonElement>(null)
  const noteMenuRef = useRef<HTMLDivElement>(null)
  const reasonMenuRef = useRef<HTMLDivElement>(null)
  const deltaMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!seesWages) {
      setWageOwed(null)
      return
    }
    let stop = false
    api<{ total_owed: string }>("/api/reports/wages")
      .then((wages) => {
        if (!stop) setWageOwed(wages.total_owed)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
    return () => {
      stop = true
    }
  }, [seesWages])

  useEffect(() => {
    const bounds = ledgerDates(ledgerSpan, ledgerFrom, ledgerTo)
    if (!bounds) {
      setMovements([])
      setLoading(false)
      return
    }
    let stop = false
    api<{ stock: Stock[]; movements: Movement[] }>(`/api/reports/inventory?date_from=${bounds.from}&date_to=${bounds.to}`)
      .then((inventory) => {
        if (stop) return
        setStock(inventory.stock)
        setMovements(inventory.movements)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
      .finally(() => {
        if (!stop) setLoading(false)
      })
    return () => {
      stop = true
    }
  }, [ledgerSpan, ledgerFrom, ledgerTo])

  useEffect(() => {
    let stop = false
    api<Planner>(`/api/reports/planner?period=${period}`)
      .then((row) => {
        if (!stop) setPlanner(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
      .finally(() => {
        if (!stop) setPlannerReady(true)
      })
    return () => {
      stop = true
    }
  }, [period])

  useEffect(() => {
    if (!shown) {
      setPeriod("today")
      setDockRange(false)
      setPastOpen(false)
    }
  }, [shown])

  useEffect(() => {
    setHeaderSlot(document.getElementById("header-range"))
  }, [])

  useEffect(() => {
    if (!shown) return
    const pin = () => {
      const node = rangeAnchor.current
      if (!node) return
      setDockRange(node.getBoundingClientRect().top < 64)
    }
    pin()
    window.addEventListener("scroll", pin, { passive: true })
    return () => window.removeEventListener("scroll", pin)
  }, [shown])

  useEffect(() => {
    if (!rangeOpen) return
    const close = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest("[data-range]")) setRangeOpen(false)
    }
    document.addEventListener("pointerdown", close)
    return () => document.removeEventListener("pointerdown", close)
  }, [rangeOpen])

  useEffect(() => {
    if (!statusMenu && !kindMenu && !holdsFor && !exportMenu && !noteMenu && !reasonMenu && !deltaMenu) return
    function place(anchor: HTMLElement | null, width: number, setBox: (box: { top: number; left: number }) => void) {
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      setBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - width - 8) })
    }
    function follow() {
      place(statusButtonRef.current, 240, setStatusMenuBox)
      place(kindButtonRef.current, 220, setKindMenuBox)
      place(holdButtonRef.current, 280, setHoldBox)
      place(exportButtonRef.current, 220, setExportBox)
      place(noteButtonRef.current, 240, setNoteBox)
      place(reasonButtonRef.current, 240, setReasonBox)
      place(deltaButtonRef.current, 176, setDeltaBox)
    }
    follow()
    function close(event: MouseEvent) {
      const target = event.target as Node
      if (statusMenu && !statusMenuRef.current?.contains(target) && !statusButtonRef.current?.contains(target)) setStatusMenu(false)
      if (kindMenu && !kindMenuRef.current?.contains(target) && !kindButtonRef.current?.contains(target)) setKindMenu(false)
      if (holdsFor && !holdMenuRef.current?.contains(target) && !holdButtonRef.current?.contains(target)) setHoldsFor(null)
      if (exportMenu && !exportMenuRef.current?.contains(target) && !exportButtonRef.current?.contains(target)) setExportMenu(false)
      if (noteMenu && !noteMenuRef.current?.contains(target) && !noteButtonRef.current?.contains(target)) setNoteMenu(false)
      if (reasonMenu && !reasonMenuRef.current?.contains(target) && !reasonButtonRef.current?.contains(target)) setReasonMenu(false)
      if (deltaMenu && !deltaMenuRef.current?.contains(target) && !deltaButtonRef.current?.contains(target)) setDeltaMenu(false)
    }
    window.addEventListener("scroll", follow, true)
    window.addEventListener("resize", follow)
    document.addEventListener("mousedown", close)
    return () => {
      window.removeEventListener("scroll", follow, true)
      window.removeEventListener("resize", follow)
      document.removeEventListener("mousedown", close)
    }
  }, [statusMenu, kindMenu, holdsFor, exportMenu, noteMenu, reasonMenu, deltaMenu])

  const statusChoices = useMemo(() => {
    const seen = new Set<string>()
    for (const row of stock) {
      for (const tag of statusTags(row.status)) seen.add(tag)
    }
    return [...seen]
  }, [stock])

  const orderedStock = useMemo(() => {
    const copy = [...stock]
    copy.sort((left, right) => {
      if (statusPins.length > 0) {
        const pinRank = (row: Stock) => {
          const tags = statusTags(row.status)
          const places = statusPins.map((pin, index) => (tags.includes(pin) ? index : statusPins.length))
          return Math.min(...places)
        }
        const pinned = pinRank(left) - pinRank(right)
        if (pinned !== 0) return pinned
      }
      if (kindPins.length > 0) {
        const kindRank = (row: Stock) => {
          const kind = row.kind === "product" ? "product" : "raw_material"
          const index = kindPins.indexOf(kind)
          return index === -1 ? kindPins.length : index
        }
        const pinned = kindRank(left) - kindRank(right)
        if (pinned !== 0) return pinned
      }
      return left.name.localeCompare(right.name)
    })
    return copy
  }, [stock, kindPins, statusPins])

  const visibleStock = useMemo(() => {
    const query = stockQuery.trim().toLowerCase()
    if (!query) return orderedStock
    return orderedStock.filter((row) => row.name.toLowerCase().includes(query))
  }, [orderedStock, stockQuery])

  const orderedMovements = useMemo(() => {
    const copy = [...movements]
    copy.sort((left, right) => {
      const delta = (row: Movement) => (Number(row.quantity) < 0 ? "negative" : "positive")
      const note = (row: Movement) => row.note || row.reason
      const byDelta = pinRank(deltaPins, delta(left)) - pinRank(deltaPins, delta(right))
      if (byDelta !== 0) return byDelta
      const byNote = pinRank(notePins, note(left)) - pinRank(notePins, note(right))
      if (byNote !== 0) return byNote
      const byReason = pinRank(reasonPins, left.reason) - pinRank(reasonPins, right.reason)
      if (byReason !== 0) return byReason
      return new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
    })
    return copy
  }, [movements, deltaPins, notePins, reasonPins])

  const noteChoices = useMemo(() => {
    const seen = new Set<string>()
    for (const row of movements) seen.add(row.note || row.reason)
    return [...seen].map((id) => ({ id, label: id }))
  }, [movements])

  const reasonChoices = useMemo(() => {
    const seen = new Set<string>()
    for (const row of movements) seen.add(row.reason)
    return [...seen].map((id) => ({ id, label: id.replaceAll("_", " ") }))
  }, [movements])

  useEffect(() => {
    if (!ledgerOpen) return
    const node = ledgerBodyRef.current
    if (!node) return
    const read = () => {
      const rows = node.querySelectorAll<HTMLElement>("[data-bucket]")
      if (!rows.length) {
        setLedgerMark("")
        return
      }
      const head = node.querySelector("thead")?.getBoundingClientRect().bottom ?? node.getBoundingClientRect().top
      let mark = rows[0].dataset.bucket ?? ""
      for (const row of rows) {
        if (row.getBoundingClientRect().top <= head + 4) mark = row.dataset.bucket ?? mark
      }
      setLedgerMark(mark)
    }
    read()
    node.addEventListener("scroll", read, { passive: true })
    return () => node.removeEventListener("scroll", read)
  }, [ledgerOpen, orderedMovements])

  function toggleKindPin(tag: string) {
    setKindPins((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])
  }

  function toggleStatusPin(tag: string) {
    setStatusPins((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])
  }

  function togglePin(tag: string, setPins: (value: string[] | ((current: string[]) => string[])) => void) {
    setPins((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])
  }

  function openHolds(row: Stock, button: HTMLButtonElement) {
    if (!row.id || Number(row.held) <= 0) return
    holdButtonRef.current = button
    const rect = button.getBoundingClientRect()
    setHoldBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 288) })
    setHoldsFor(row)
    setHolds([])
    setHoldsError("")
    setHoldsLoading(true)
    const kind = row.kind === "product" ? "product" : "raw_material"
    api<Hold[]>(`/api/reports/inventory/holds?kind=${kind}&id=${row.id}`)
      .then(setHolds)
      .catch((caught) => setHoldsError(errorMessage(caught)))
      .finally(() => setHoldsLoading(false))
  }

  const orders = planner?.orders ?? []
  const jobs = planner?.jobs ?? []
  const departments = planner?.departments ?? []
  const scrapTotal = departments.reduce((sum, row) => sum + Number(row.scrap || 0), 0)
  const goodTotal = departments.reduce((sum, row) => sum + Number(row.good_after || 0), 0)
  const gstValue = Number(planner?.gst_sales ?? 0)
  const nonGstValue = Number(planner?.non_gst_sales ?? 0)
  const billedShare = gstValue + nonGstValue
  const gstWidth = billedShare > 0 ? (gstValue / billedShare) * 100 : 0
  const rawCount = planner?.raw_count ?? stock.filter((row) => row.kind !== "product").length
  const productCount = planner?.product_count ?? stock.filter((row) => row.kind === "product").length
  const lateJobs = planner?.late_jobs ?? []

  return (
    <div className="space-y-6">
      <PageTitle
        title="Plant Analytics & Reports"
        hint={
          money
            ? "Comprehensive inventory balances, audit ledger, and executive sales analytics."
            : "Live stock ledger, stage volume, and dispatch counts. Sales financials restricted to management."
        }
        icon={BarChart3}
        badge="Analytics"
        action={
            <div className="flex items-center gap-2">
              <div ref={rangeAnchor} className="flex h-9 items-center">
                {dockRange ? null : (
                  <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={setPeriod} />
                )}
              </div>
          {money ? (
            <>
              <input type="month" className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]" value={month} onChange={(event) => setMonth(event.target.value)} />
              <button
                ref={exportButtonRef}
                type="button"
                disabled={exporting !== null}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--scheme)] px-3 text-xs font-medium text-white disabled:opacity-60"
                aria-expanded={exportMenu}
                onClick={() => {
                  const rect = exportButtonRef.current?.getBoundingClientRect()
                  if (rect) setExportBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 228) })
                  setExportMenu((open) => !open)
                }}
              >
                {exporting === "sales" ? "Preparing sale register…" : exporting === "purchases" ? "Preparing purchase register…" : "Export"}
                <ChevronDown className="size-3.5" />
              </button>
              {exportMenu ? createPortal(
                <div
                  ref={exportMenuRef}
                  className="pop-grow fixed z-50 w-56 rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-2 text-left"
                  style={{ top: exportBox.top, left: exportBox.left, transformOrigin: "top left" }}
                >
                  <p className="px-2 py-1 text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">PDF for {month}</p>
                  <button
                    type="button"
                    disabled={exporting !== null}
                    className="flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] disabled:opacity-60"
                    onClick={() => {
                      setExportMenu(false)
                      setExporting("sales")
                      void downloadFile(`/api/reports/ca-export?month=${month}&kind=sales`, `sale_report_${month}.pdf`)
                        .catch((caught) => setError(errorMessage(caught)))
                        .finally(() => setExporting(null))
                    }}
                  >
                    {exporting === "sales" ? "Preparing sale register…" : "Sale GST Register"}
                  </button>
                  <button
                    type="button"
                    disabled={exporting !== null}
                    className="flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] disabled:opacity-60"
                    onClick={() => {
                      setExportMenu(false)
                      setExporting("purchases")
                      void downloadFile(`/api/reports/ca-export?month=${month}&kind=purchases`, `purchase_report_${month}.pdf`)
                        .catch((caught) => setError(errorMessage(caught)))
                        .finally(() => setExporting(null))
                    }}
                  >
                    {exporting === "purchases" ? "Preparing purchase register…" : "Purchase Register"}
                  </button>
                </div>,
                document.body,
              ) : null}
            </>
          ) : null}
            </div>
        }
      />
      {dockRange && headerSlot ? createPortal(
        <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={setPeriod} />,
        headerSlot,
      ) : null}

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading || !plannerReady ? (
        <PageLoading label="Loading reports" variant="stats" count={4} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-4">
            <section className="interactive-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:col-span-2">
              <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">SALES ORDERS</p>
              <table className="mt-2 w-full table-fixed text-[11px]">
                <thead>
                  <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                    <th className="pb-1 text-left font-medium">Order</th>
                    <th className="pb-1 text-left font-medium">Who</th>
                    <th className="pb-1 text-left font-medium">Where</th>
                    <th className="pb-1 text-right font-medium">When</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr><td colSpan={4} className="py-2 text-[var(--ink-muted)]">No orders in this range</td></tr>
                  ) : orders.map((row) => (
                    <tr key={row.id}>
                      <td className="max-w-0 truncate py-1.5 pr-2 text-[var(--ink)]">
                        <Link to="/sales" className="hover:text-[var(--scheme)]">{row.label}</Link>
                      </td>
                      <td className="truncate py-1.5 pr-2 text-[var(--ink-muted)]">{row.customer_name}</td>
                      <td className="truncate py-1.5 pr-2 text-[var(--ink-muted)]">{row.place}</td>
                      <td className="py-1.5 text-right text-[var(--ink-muted)]">{when(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="interactive-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:col-span-2">
              <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">TOTAL SALES BILLING</p>
              <div className="mt-3 grid grid-cols-2">
                <div className="min-w-0 pr-4">
                  <p className="text-[11px] text-[var(--ink-soft)]">GST</p>
                  <p className="mt-2"><span className="money-figure text-lg">{money ? rupees(planner?.gst_sales ?? 0) : "—"}</span></p>
                </div>
                <div className="min-w-0 border-l border-[var(--line)] pl-4">
                  <p className="text-[11px] text-[var(--ink-soft)]">Non-GST</p>
                  <p className="mt-2"><span className="money-figure text-lg">{money ? rupees(planner?.non_gst_sales ?? 0) : "—"}</span></p>
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" aria-hidden>
                <div className="flex h-full">
                  <div style={{ width: `${gstWidth}%` }} className="h-full bg-[var(--ink)]" />
                  <div style={{ width: `${100 - gstWidth}%` }} className="h-full bg-[var(--ink-soft)]" />
                </div>
              </div>
            </section>

            <section className="interactive-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:col-span-4">
              <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">ACTIVE PLANT JOBS</p>
              <table className="mt-2 w-full table-fixed text-[11px]">
                <thead>
                  <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                    <th className="pb-1 text-left font-medium">Job</th>
                    <th className="pb-1 text-center font-medium">Department</th>
                    <th className="pb-1 text-center font-medium">Status</th>
                    <th className="pb-1 text-center font-medium">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.length === 0 ? (
                    <tr><td colSpan={4} className="py-2 text-[var(--ink-muted)]">No jobs in this range</td></tr>
                  ) : jobs.map((job) => (
                    <tr key={job.id}>
                      <td colSpan={4} className="p-0">
                        <Link
                          to={`/production?job=${job.id}`}
                          className="grid grid-cols-4 items-center py-1.5 text-[var(--ink)] hover:text-[var(--scheme)]"
                        >
                          <span className="truncate pr-2">{job.product_name || "Job"}</span>
                          <span className="truncate px-2 text-center text-[var(--ink-muted)]">{departmentLabel(job.department) || "—"}</span>
                          <span className="truncate px-2 text-center capitalize text-[var(--ink-muted)]">{job.status.replaceAll("_", " ")}</span>
                          <span className="text-center text-[var(--ink-muted)]">{when(job.due_at)}</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="interactive-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 lg:col-span-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">SCRAP</p>
                  <p className="mt-1 text-2xl font-medium tabular-nums text-[var(--ink)]">{compact(scrapTotal)}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">After scrap {compact(goodTotal)}</p>
                </div>
                <div className="w-full max-w-xs">
                  <WasteMark good={goodTotal} scrap={scrapTotal} />
                  <p className="mt-1 text-[11px] text-[var(--ink-soft)]">
                    {goodTotal + scrapTotal > 0 ? `${Math.round((scrapTotal / (goodTotal + scrapTotal)) * 100)}% wasted` : "No floor lines in this range"}
                  </p>
                </div>
              </div>
              <table className="mt-4 w-full table-fixed text-[11px]">
                <thead>
                  <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                    <th className="pb-1 text-left font-medium">Department</th>
                    <th className="pb-1 text-center font-medium">%</th>
                    <th className="pb-1 text-center font-medium">Scrap</th>
                    <th className="pb-1 text-center font-medium">After scrap</th>
                    <th className="pb-1 text-right font-medium">Allowance</th>
                    <th className="pb-1 text-left font-medium">People</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.length === 0 ? (
                    <tr><td colSpan={6} className="py-2 text-[var(--ink-muted)]">No departments</td></tr>
                  ) : departments.map((row) => {
                    const scrap = Number(row.scrap || 0)
                    const allowance = Number(row.allowance || 0)
                    const tone = scrap > allowance ? "money-down" : scrap < allowance ? "money-up" : "text-[var(--ink-muted)]"
                    const verdict = scrap > allowance ? "Over" : scrap < allowance ? "Under" : "On allowance"
                    return (
                      <tr key={row.name} className="align-top">
                        <td className="py-2 pr-2 text-[var(--ink)]">{departmentLabel(row.name)}</td>
                        <td className="py-2 text-center tabular-nums text-[var(--ink-muted)]">{compact(row.percent)}</td>
                        <td className="py-2 text-center tabular-nums">
                          <span className={tone}>{compact(row.scrap)}</span>
                          <span className={cn("ml-1", tone)}>{verdict}</span>
                        </td>
                        <td className="py-2 text-center tabular-nums text-[var(--ink)]">{compact(row.good_after)}</td>
                        <td className="py-2 text-right tabular-nums text-[var(--ink-muted)]">{compact(row.allowance)}</td>
                        <td className="py-2">
                          <div className="flex items-start gap-2">
                            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[10px] font-medium text-[var(--ink-muted)]">
                              {row.people.length}
                            </span>
                            <ul className="min-w-0">
                              {row.people.length === 0 ? <li className="text-[var(--ink-muted)]">Nobody assigned</li> : null}
                              {row.people.map((person) => (
                                <li key={person.name} className="truncate text-[var(--ink)]">
                                  {person.name}
                                  <span className="text-[var(--ink-muted)]"> · {compact(person.good)} good · {compact(person.scrap)} scrap</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>

            <section className="interactive-card overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] lg:col-span-4">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                aria-expanded={pastOpen}
                onClick={() => setPastOpen((open) => !open)}
              >
                <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">PAST DUE</span>
                <span className="min-w-0 truncate text-[11px] text-[var(--ink-muted)]">
                  {lateJobs.length} late
                  {" · "}
                  {planner?.unpaid_count ?? 0} unpaid
                  {money && planner?.unpaid_total != null ? ` · ${rupees(planner.unpaid_total)}` : ""}
                  {seesWages && wageOwed != null ? ` · wages ${rupees(wageOwed)}` : ""}
                </span>
              </button>
              {pastOpen ? (
                <div className="border-t border-[var(--line)] px-4 py-3 text-[11px]">
                  <Link to="/sales" className="font-medium text-[var(--ink)] hover:text-[var(--scheme)]">
                    Unpaid invoices {planner?.unpaid_count ?? 0}
                    {money && planner?.unpaid_total != null ? <span className="money-figure ml-2">{rupees(planner.unpaid_total)}</span> : null}
                  </Link>
                  {seesWages && wageOwed != null ? (
                    <p className="mt-2 text-[var(--ink-muted)]">Wage owed this month <span className="money-figure">{rupees(wageOwed)}</span></p>
                  ) : null}
                  <ul className="mt-2 space-y-1">
                    {lateJobs.length === 0 ? <li className="text-[var(--ink-muted)]">No late jobs in this range.</li> : null}
                    {lateJobs.map((job) => (
                      <li key={job.id}>
                        <Link to={`/production?job=${job.id}`} className="font-medium text-[var(--ink)] hover:text-[var(--scheme)]">
                          {job.product_name || "Job"}
                        </Link>
                        <span className="text-[var(--ink-muted)]"> · {departmentLabel(job.current_operation_name) || job.status} · {when(job.due_at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          </div>

      {/* Current Stock Levels Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="grid items-center gap-3 border-b border-gray-100 bg-gray-50/75 px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-green-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Current Plant Inventory Balances
            </span>
          </div>
          <div className="flex items-end justify-center gap-10 text-center text-white">
            <div>
              <p className="text-[11px] font-medium tracking-[0.4px]">Raw stock</p>
              <p className="mt-1 text-sm font-medium tabular-nums">{rawCount}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium tracking-[0.4px]">Product stock</p>
              <p className="mt-1 text-sm font-medium tabular-nums">{productCount}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium tracking-[0.4px]">Recorded</p>
              <p className="mt-1 text-sm font-medium tabular-nums">{rawCount + productCount}</p>
            </div>
          </div>
          <label className="flex items-center gap-2 sm:justify-self-end">
            <span className="text-[11px] font-medium tracking-[0.4px] text-gray-500">Search</span>
            <input
              value={stockQuery}
              onChange={(event) => setStockQuery(event.target.value)}
              placeholder="Item name"
              className="h-10 w-44 rounded-md border border-gray-200 bg-white px-3 text-sm text-[#0a0b0d]"
            />
          </label>
        </div>
        <div className="overflow-x-auto">
          <Table bare>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Item Name</TableHead>
                <TableHead className="p-0 text-xs font-bold text-gray-700">
                  <button
                    ref={kindButtonRef}
                    type="button"
                    className="flex h-11 w-full items-center justify-center gap-1 px-4 uppercase"
                    aria-expanded={kindMenu}
                    onClick={() => {
                      const rect = kindButtonRef.current?.getBoundingClientRect()
                      if (rect) setKindMenuBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 216) })
                      setKindMenu((open) => !open)
                    }}
                  >
                    Category{kindPins.length > 0 ? ` · ${kindPins.length}` : ""}
                    <ChevronDown className="size-3.5" />
                  </button>
                  {kindMenu ? createPortal(
                    <div
                      ref={kindMenuRef}
                      className="pop-grow fixed z-50 w-52 rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-3 text-left normal-case"
                      style={{ top: kindMenuBox.top, left: kindMenuBox.left, transformOrigin: "top left" }}
                    >
                      <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
                      <div className="mt-2 grid gap-1.5">
                        {["product", "raw_material"].map((tag) => (
                          <button key={tag} type="button" className="flex items-center justify-between gap-2" onClick={() => toggleKindPin(tag)}>
                            <span className="inline-block rounded-md border border-gray-200 bg-gray-100/70 px-2 py-0.5 text-xs font-medium capitalize text-[#0a0b0d]">
                              {tag === "product" ? "Product" : "Raw material"}
                            </span>
                            {kindPins.includes(tag) ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>,
                    document.body,
                  ) : null}
                </TableHead>
                <TableHead className="text-center text-xs font-bold text-gray-700">Physical On Hand</TableHead>
                <TableHead className="text-center text-xs font-bold text-gray-700">Allocated / Held</TableHead>
                <TableHead className="text-center text-xs font-bold text-gray-700">Free / Available</TableHead>
                <TableHead className="p-0 text-center text-xs font-bold text-gray-700">
                  <button
                    ref={statusButtonRef}
                    type="button"
                    className="flex h-11 w-full items-center justify-center gap-1 px-4 uppercase"
                    aria-expanded={statusMenu}
                    onClick={() => {
                      const rect = statusButtonRef.current?.getBoundingClientRect()
                      if (rect) setStatusMenuBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 248) })
                      setStatusMenu((open) => !open)
                    }}
                  >
                    Status{statusPins.length > 0 ? ` · ${statusPins.length}` : ""}
                    <ChevronDown className="size-3.5" />
                  </button>
                  {statusMenu ? createPortal(
                    <div
                      ref={statusMenuRef}
                      className="pop-grow fixed z-50 w-60 rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-3 text-left normal-case"
                      style={{ top: statusMenuBox.top, left: statusMenuBox.left, transformOrigin: "top left" }}
                    >
                      <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
                      <div className="mt-2 grid gap-1.5">
                        {statusChoices.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">No tags in this list.</p> : null}
                        {statusChoices.map((tag) => (
                          <button key={tag} type="button" className="flex items-center justify-between gap-2" onClick={() => toggleStatusPin(tag)}>
                            <StatusBadge
                              status={tag === "being_manufactured" ? "manufactured" : tag === "low" ? "low_stock" : tag}
                              label={statusLabel(tag)}
                            />
                            {statusPins.includes(tag) ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
                          </button>
                        ))}
                      </div>
                    </div>,
                    document.body,
                  ) : null}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleStock.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-gray-500">
                    No inventory records found.
                  </TableCell>
                </TableRow>
              ) : (
                visibleStock.map((row) => (
                  <TableRow key={`${row.kind}-${row.id ?? row.name}`} className="border-gray-100 hover:bg-gray-50/80">
                    <TableCell className="font-semibold text-gray-900">{row.name}</TableCell>
                    <TableCell className="text-center">
                      <span className="inline-block rounded-md border border-gray-200 bg-gray-100/70 px-2 py-0.5 text-xs font-medium capitalize text-[#0a0b0d]">
                        {row.kind === "product" ? "Product" : "Raw material"}
                      </span>
                    </TableCell>
                    <TableCell className="text-center font-medium text-gray-700">{row.on_hand}</TableCell>
                    <TableCell className="text-center font-semibold text-amber-700">
                      <button
                        type="button"
                        className={cn(
                          "tabular-nums",
                          Number(row.held) > 0 && "cursor-pointer underline decoration-dotted decoration-amber-700/80 underline-offset-4",
                        )}
                        disabled={!row.id || Number(row.held) <= 0}
                        onClick={(event) => openHolds(row, event.currentTarget)}
                      >
                        {row.held}
                      </button>
                    </TableCell>
                    <TableCell className="text-center font-bold text-green-700">{row.available}</TableCell>
                    <TableCell className="text-center">
                      <StockStatus status={row.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-md text-xs font-bold uppercase tracking-wider text-gray-700"
            aria-expanded={ledgerOpen}
            onClick={() => setLedgerOpen((open) => !open)}
          >
            <History className="size-4 text-green-600" />
            Audit Stock Ledger & Traceability
            <ChevronDown className={cn("size-3.5 transition-transform", ledgerOpen && "rotate-180")} />
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-medium tracking-[0.4px] text-gray-500">Range</span>
              <select
                value={ledgerSpan}
                onChange={(event) => setLedgerSpan(event.target.value as LedgerSpan)}
                className="h-10 rounded-md border border-gray-200 bg-white px-2 text-sm text-[#0a0b0d]"
              >
                <option value="days30">Last 30 days</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="month">This month</option>
                <option value="day">One day</option>
                <option value="range">Date range</option>
              </select>
            </label>
            {ledgerSpan === "day" ? (
              <input
                type="date"
                aria-label="Ledger day"
                value={ledgerFrom}
                onChange={(event) => setLedgerFrom(event.target.value)}
                className="h-10 rounded-md border border-gray-200 bg-white px-2 text-sm text-[#0a0b0d]"
              />
            ) : null}
            {ledgerSpan === "range" ? (
              <>
                <input
                  type="date"
                  aria-label="From"
                  value={ledgerFrom}
                  onChange={(event) => setLedgerFrom(event.target.value)}
                  className="h-10 rounded-md border border-gray-200 bg-white px-2 text-sm text-[#0a0b0d]"
                />
                <input
                  type="date"
                  aria-label="To"
                  value={ledgerTo}
                  onChange={(event) => setLedgerTo(event.target.value)}
                  className="h-10 rounded-md border border-gray-200 bg-white px-2 text-sm text-[#0a0b0d]"
                />
              </>
            ) : null}
          </div>
        </div>
        {ledgerOpen ? (
        <div ref={ledgerBodyRef} className="max-h-96 overflow-auto">
          <Table bare>
            <TableHeader className="sticky top-0 z-10 bg-gray-50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Timestamp</TableHead>
                <ColumnPin
                  label="Item / Note"
                  align="center"
                  width={240}
                  open={noteMenu}
                  choices={noteChoices}
                  pins={notePins}
                  box={noteBox}
                  buttonRef={noteButtonRef}
                  menuRef={noteMenuRef}
                  onOpen={setNoteMenu}
                  onPlace={setNoteBox}
                  onToggle={(id) => togglePin(id, setNotePins)}
                />
                <ColumnPin
                  label="Qty Delta"
                  align="center"
                  width={176}
                  open={deltaMenu}
                  choices={[{ id: "positive", label: "Positive" }, { id: "negative", label: "Negative" }]}
                  pins={deltaPins}
                  box={deltaBox}
                  buttonRef={deltaButtonRef}
                  menuRef={deltaMenuRef}
                  onOpen={setDeltaMenu}
                  onPlace={setDeltaBox}
                  onToggle={(id) => togglePin(id, setDeltaPins)}
                />
                <ColumnPin
                  label="Event Reason"
                  align="center"
                  width={240}
                  open={reasonMenu}
                  choices={reasonChoices}
                  pins={reasonPins}
                  box={reasonBox}
                  buttonRef={reasonButtonRef}
                  menuRef={reasonMenuRef}
                  onOpen={setReasonMenu}
                  onPlace={setReasonBox}
                  onToggle={(id) => togglePin(id, setReasonPins)}
                />
              </TableRow>
              <TableRow className="hover:bg-transparent">
                <TableHead colSpan={4} className="h-7 px-4 text-center text-[11px] font-medium normal-case tracking-normal text-gray-500">
                  {ledgerMark || "—"}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orderedMovements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-xs text-gray-500">
                    No stock movements logged yet.
                  </TableCell>
                </TableRow>
              ) : (
                orderedMovements.map((row, index) => {
                  const isNegative = Number(row.quantity) < 0
                  const stampKey = `${row.created_at}-${index}`
                  const group = ledgerGroup(row.created_at)
                  return (
                    <TableRow key={stampKey} data-bucket={group} className="border-gray-100 hover:bg-gray-50/80">
                      <TableCell>
                        <button
                          type="button"
                          className="text-left text-xs text-gray-500 font-mono"
                          aria-pressed={openStamp === stampKey}
                          onClick={() => setOpenStamp((current) => current === stampKey ? null : stampKey)}
                        >
                          {openStamp === stampKey ? row.created_at : when(row.created_at)}
                        </button>
                      </TableCell>
                      <TableCell className="text-center font-medium text-gray-900">{row.note || row.reason}</TableCell>
                      <TableCell className="text-center">
                        <span
                          className={cn(
                            "inline-block rounded-md px-2 py-0.5 text-xs font-bold",
                            isNegative
                              ? "tone tone-rose"
                              : "tone tone-emerald",
                          )}
                        >
                          {isNegative ? "" : "+"}
                          {row.quantity}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-block rounded-md border border-gray-200 bg-gray-100/70 px-2 py-0.5 text-xs font-medium capitalize text-[#0a0b0d]">
                          {row.reason.replaceAll("_", " ")}
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
        ) : null}
      </div>
      {holdsFor ? createPortal(
        <div
          ref={holdMenuRef}
          className="pop-grow fixed z-50 w-72 rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-3 text-left"
          style={{ top: holdBox.top, left: holdBox.left, transformOrigin: "top left" }}
        >
          <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Held for {holdsFor.name}</p>
          {holdsError ? <p className="mt-2 text-xs text-[#fda4af]">{holdsError}</p> : null}
          {holdsLoading ? <p className="mt-2 text-xs text-[var(--ink-muted)]">Looking up the holds.</p> : null}
          {!holdsLoading && holds.length === 0 && !holdsError ? <p className="mt-2 text-xs text-[var(--ink-muted)]">Nothing is holding this stock.</p> : null}
          <ul className="mt-2 space-y-1.5">
            {holds.map((hold, index) => (
              <li key={`${hold.kind}-${hold.label}-${index}`} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 truncate text-[var(--ink)]">{hold.label}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-semibold text-amber-700">{hold.quantity}</span>
                  {hold.to ? <Link className="font-medium text-[var(--scheme)]" to={hold.to} onClick={() => setHoldsFor(null)}>Open</Link> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      ) : null}
      </>
      )}
    </div>
  )
}
