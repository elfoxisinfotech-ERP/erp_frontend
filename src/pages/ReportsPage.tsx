import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Link, useLocation } from "react-router-dom"
import {
  BarChart3,
  Check,
  ChevronDown,
  Download,
  History,
  Layers,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import {
  AccordionReveal,
  BentoBlock,
  BentoSkeletonGrid,
  BlockLabel,
  BlurIconSwap,
  ConfirmButton,
} from "@/components/ui/motion"
import { useConfirmPulse } from "@/lib/confirm-pulse"
import { Skeleton } from "@/components/ui/skeleton"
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
type Movement = { created_at: string; quantity: string; reason: string; note: string | null }
type ReportSection = "all" | "scrap" | "inventory" | "ledger"

const REPORTS_SKELETON: ("1x1" | "1x2" | "2x1")[] = [
  "1x1",
  "1x1",
  "2x1",
  "1x2",
  "1x1",
  "1x1",
  "1x1",
]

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
      <div className="h-full transition-[width] duration-300 ease-out" style={{ width: `${share}%`, background: "var(--money-down)" }} />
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
        className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--hover)]"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
      >
        {RANGES.find((item) => item.id === period)?.label}
        <ChevronDown className={cn("size-3.5 text-[var(--ink-soft)] transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="pop-grow absolute right-0 z-40 mt-2 w-44 origin-top-right rounded-md border border-[var(--line)] bg-[var(--surface-3)] p-1">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                "flex h-9 w-full items-center rounded-md px-2.5 text-left text-xs font-medium",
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
    <TableHead className="p-0">
      <button
        ref={buttonRef}
        type="button"
        data-ledger-menu=""
        className={cn(
          "flex h-11 w-full items-center gap-1 px-4 text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)] uppercase hover:text-[var(--ink)]",
          justify,
        )}
        aria-expanded={open}
        onClick={() => {
          const rect = buttonRef.current?.getBoundingClientRect()
          if (rect) onPlace({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - width - 8) })
          onOpen(!open)
        }}
      >
        {label}{pins.length > 0 ? ` · ${pins.length}` : ""}
        <ChevronDown className={cn("size-3.5 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open ? createPortal(
        <div
          ref={menuRef}
          data-ledger-menu=""
          className="pop-grow fixed z-50 rounded-md border border-[var(--line-strong)] bg-[var(--surface-3)] p-3 text-left normal-case"
          style={{ top: box.top, left: box.left, width, transformOrigin: "top left" }}
        >
          <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
          <div className="mt-2 grid max-h-60 gap-1 overflow-auto custom-scroll">
            {choices.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">Nothing in this list.</p> : null}
            {choices.map((choice) => {
              const pinned = pins.includes(choice.id)
              return (
                <button
                  key={choice.id}
                  type="button"
                  className="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 text-left hover:bg-[var(--hover)]"
                  onClick={() => onToggle(choice.id)}
                >
                  <span className="truncate text-xs font-medium text-[var(--ink)]">{choice.label}</span>
                  <BlurIconSwap swapKey={pinned ? "on" : "off"}>
                    {pinned ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
                  </BlurIconSwap>
                </button>
              )
            })}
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
  const [period, setPeriod] = useState<Period>("today")
  const [planner, setPlanner] = useState<Planner | null>(() => peek<Planner>("/api/reports/planner?period=today") ?? null)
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
  const [rangeOpen, setRangeOpen] = useState(false)
  const [dockRange, setDockRange] = useState(false)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const [pastOpen, setPastOpen] = useState(false)
  const [sectionView, setSectionView] = useState<ReportSection>("all")
  const rangeAnchor = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(() => peek("/api/reports/inventory") === undefined)
  const [plannerReady, setPlannerReady] = useState(() => peek("/api/reports/planner?period=today") !== undefined)
  const [refreshing, setRefreshing] = useState(false)
  const money = roleCan(user?.role_name, "view_financials")
  const seesWages = roleCan(user?.role_name, "manage_staff_users") || roleCan(user?.role_name, "view_financials")
  const [wageOwed, setWageOwed] = useState<string | null>(null)
  const [exporting, setExporting] = useState<"sales" | "purchases" | null>(null)
  const [exportMenu, setExportMenu] = useState(false)
  const exportPulse = useConfirmPulse(1400)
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

  function pickPeriod(next: Period) {
    setPeriod(next)
    const cached = peek<Planner>(`/api/reports/planner?period=${next}`)
    if (cached) {
      setPlanner(cached)
      setPlannerReady(true)
      setRefreshing(false)
    } else if (planner) {
      setRefreshing(true)
    }
  }

  useEffect(() => {
    if (!seesWages) return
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
    if (!bounds) return
    let stop = false
    const path = `/api/reports/inventory?date_from=${bounds.from}&date_to=${bounds.to}`
    api<{ stock: Stock[]; movements: Movement[] }>(path)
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
        if (!stop) {
          setPlannerReady(true)
          setRefreshing(false)
        }
      })
    return () => {
      stop = true
    }
  }, [period])

  useEffect(() => {
    if (!shown) return
    const pin = () => {
      const node = rangeAnchor.current
      if (!node) return
      const shouldDock = node.getBoundingClientRect().top < 64
      setDockRange(shouldDock)
      if (shouldDock) {
        const slot = document.getElementById("header-range")
        if (slot) setHeaderSlot(slot)
      }
    }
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
        const score = (row: Stock) => {
          const tags = statusTags(row.status)
          const places = statusPins.map((pin, index) => (tags.includes(pin) ? index : statusPins.length))
          return Math.min(...places)
        }
        const pinned = score(left) - score(right)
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
    if (!ledgerDates(ledgerSpan, ledgerFrom, ledgerTo)) return []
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
  }, [movements, deltaPins, notePins, reasonPins, ledgerSpan, ledgerFrom, ledgerTo])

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
    if (!ledgerOpen && sectionView !== "ledger") return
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
  }, [ledgerOpen, sectionView, orderedMovements])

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

  function triggerExport(kind: "sales" | "purchases") {
    setExportMenu(false)
    setExporting(kind)
    const filename = kind === "sales" ? `sale_report_${month}.pdf` : `purchase_report_${month}.pdf`
    void downloadFile(`/api/reports/ca-export?month=${month}&kind=${kind}`, filename)
      .then(() => {
        exportPulse.trigger()
      })
      .catch((caught) => setError(errorMessage(caught)))
      .finally(() => setExporting(null))
  }

  const orders = planner?.orders ?? []
  const jobs = planner?.jobs ?? []
  const departments = planner?.departments ?? []
  const visibleWage = seesWages ? wageOwed : null
  const scrapTotal = departments.reduce((sum, row) => sum + Number(row.scrap || 0), 0)
  const goodTotal = departments.reduce((sum, row) => sum + Number(row.good_after || 0), 0)
  const overAllowance = departments.filter((row) => Number(row.scrap || 0) > Number(row.allowance || 0)).length
  const underOrOn = Math.max(0, departments.length - overAllowance)
  const gstValue = Number(planner?.gst_sales ?? 0)
  const nonGstValue = Number(planner?.non_gst_sales ?? 0)
  const billedShare = gstValue + nonGstValue
  const gstWidth = billedShare > 0 ? (gstValue / billedShare) * 100 : 0
  const rawCount = planner?.raw_count ?? stock.filter((row) => row.kind !== "product").length
  const productCount = planner?.product_count ?? stock.filter((row) => row.kind === "product").length
  const lateJobs = planner?.late_jobs ?? []
  const showScrap = sectionView === "all" || sectionView === "scrap"
  const showInventory = sectionView === "all" || sectionView === "inventory"
  const showLedger = sectionView === "all" || sectionView === "ledger"
  const ledgerExpanded = sectionView === "ledger" || ledgerOpen

  return (
    <div className="space-y-6 animate-rise">
      <PageTitle
        title="Plant Analytics & Reports"
        hint={
          money
            ? "Comprehensive inventory balances, audit ledger, and executive sales analytics."
            : "Live stock ledger, stage volume, and dispatch counts. Sales financials restricted to management."
        }
        icon={BarChart3}
        badge="Analytics"
        action={(
          <div className="flex flex-wrap items-center gap-3">
            {refreshing ? (
              <span className="text-[11px] font-medium text-[var(--ink-soft)] animate-fade-in">Updating…</span>
            ) : null}
            <div ref={rangeAnchor} className="flex h-10 items-center">
              {dockRange && shown ? null : (
                <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={pickPeriod} />
              )}
            </div>
            {money ? (
              <>
                <input
                  type="month"
                  aria-label="Export month"
                  className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                />
                <ConfirmButton
                  ref={exportButtonRef}
                  type="button"
                  confirmed={exportPulse.confirmed}
                  confirmedLabel="Downloaded"
                  disabled={exporting !== null}
                  className="h-10 px-4 text-xs"
                  aria-expanded={exportMenu}
                  onClick={() => {
                    const rect = exportButtonRef.current?.getBoundingClientRect()
                    if (rect) setExportBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 228) })
                    setExportMenu((open) => !open)
                  }}
                >
                  <BlurIconSwap swapKey={exporting ?? "idle"}>
                    <Download className="size-3.5" />
                  </BlurIconSwap>
                  {exporting === "sales" ? "Preparing sale register…" : exporting === "purchases" ? "Preparing purchase register…" : "Export"}
                  <ChevronDown className={cn("size-3.5 transition-transform duration-150", exportMenu && "rotate-180")} />
                </ConfirmButton>
                {exportMenu ? createPortal(
                  <div
                    ref={exportMenuRef}
                    className="pop-grow fixed z-50 w-56 rounded-md border border-[var(--line-strong)] bg-[var(--surface-3)] p-2 text-left"
                    style={{ top: exportBox.top, left: exportBox.left, transformOrigin: "top left" }}
                  >
                    <p className="px-2 py-1 text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">PDF for {month}</p>
                    <button
                      type="button"
                      disabled={exporting !== null}
                      className="flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] disabled:opacity-60"
                      onClick={() => triggerExport("sales")}
                    >
                      {exporting === "sales" ? "Preparing sale register…" : "Sale GST Register"}
                    </button>
                    <button
                      type="button"
                      disabled={exporting !== null}
                      className="flex h-9 w-full items-center rounded-md px-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)] disabled:opacity-60"
                      onClick={() => triggerExport("purchases")}
                    >
                      {exporting === "purchases" ? "Preparing purchase register…" : "Purchase Register"}
                    </button>
                  </div>,
                  document.body,
                ) : null}
              </>
            ) : null}
          </div>
        )}
      />
      {shown && dockRange && headerSlot ? createPortal(
        <RangeMenu period={period} open={rangeOpen} onOpen={setRangeOpen} onPick={pickPeriod} />,
        headerSlot,
      ) : null}

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading || !plannerReady ? (
        <BentoSkeletonGrid blocks={REPORTS_SKELETON} label="Loading reports" />
      ) : (
        <>
          {/* Uniform 3-size executive bento summary */}
          <div className={cn("bento-grid transition-opacity duration-200", refreshing && "opacity-75")}>
            {/* Row 1 Col 1: Total Sales Billing (1x1 horizontal) */}
            <BentoBlock size="1x1" interactive={false} reveal>
              <BlockLabel>Total sales billing</BlockLabel>
              <div className="mt-2.5 grid grid-cols-2">
                <div className="min-w-0 pr-3">
                  <p className="text-[11px] text-[var(--ink-soft)]">GST</p>
                  <p className="mt-1"><span className="money-figure text-sm">{money ? rupees(planner?.gst_sales ?? 0) : "—"}</span></p>
                </div>
                <div className="min-w-0 border-l border-[var(--line)] pl-3">
                  <p className="text-[11px] text-[var(--ink-soft)]">Non-GST</p>
                  <p className="mt-1"><span className="money-figure text-sm">{money ? rupees(planner?.non_gst_sales ?? 0) : "—"}</span></p>
                </div>
              </div>
              <div className="mt-auto h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" aria-hidden>
                <div className="flex h-full">
                  <div style={{ width: `${gstWidth}%` }} className="h-full bg-[var(--scheme)] transition-[width] duration-300" />
                  <div style={{ width: `${100 - gstWidth}%` }} className="h-full bg-[var(--ink-soft)]/50 transition-[width] duration-300" />
                </div>
              </div>
            </BentoBlock>

            {/* Row 1 Col 2: Past Due & Payables (1x1 interactive toggle block) */}
            <button
              type="button"
              className="bento-block bento-block-link bento-1x1 flex min-h-0 flex-col justify-between overflow-hidden p-5 text-left"
              aria-expanded={pastOpen}
              onClick={() => setPastOpen((open) => !open)}
            >
              <div className="flex items-center justify-between gap-2">
                <BlockLabel>Past due & holds</BlockLabel>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--scheme)]">
                  {pastOpen ? "Hide" : "Inspect"}
                  <BlurIconSwap swapKey={pastOpen ? "open" : "closed"}>
                    <ChevronDown className={cn("size-3.5 transition-transform duration-150", pastOpen && "rotate-180")} />
                  </BlurIconSwap>
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-[var(--ink-soft)]">Late jobs</p>
                  <p className={cn("text-xl font-medium tabular-nums", lateJobs.length > 0 ? "text-[var(--money-down)]" : "text-[var(--ink)]")}>
                    {lateJobs.length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--ink-soft)]">Unpaid bills</p>
                  <p className="text-xl font-medium tabular-nums text-[var(--ink)]">{planner?.unpaid_count ?? 0}</p>
                </div>
              </div>
              <p className="mt-auto truncate text-[11px] text-[var(--ink-muted)]">
                {money && planner?.unpaid_total != null ? `${rupees(planner.unpaid_total)} unpaid` : "Tap to inspect late jobs"}
                {seesWages && visibleWage != null ? ` · wages ${rupees(visibleWage)}` : ""}
              </p>
            </button>

            {/* Row 1–2 Col 3: Active Plant Jobs (2x1 vertical) */}
            <BentoBlock size="2x1" interactive={false} reveal>
              <div className="flex items-center justify-between gap-2">
                <BlockLabel>Active plant jobs</BlockLabel>
                <span className="text-[11px] text-[var(--ink-soft)]">{jobs.length} shown</span>
              </div>
              <div className="mt-2 min-h-0 flex-1 overflow-y-auto custom-scroll">
                <table className="w-full table-fixed text-[11px]">
                  <colgroup>
                    <col />
                    <col className="w-20" />
                    <col className="w-16" />
                  </colgroup>
                  <thead className="sticky top-0 bg-[var(--surface)]">
                    <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                      <th className="pb-1.5 text-left font-medium">Job</th>
                      <th className="pb-1.5 text-center font-medium">Dept</th>
                      <th className="pb-1.5 text-right font-medium">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {jobs.length === 0 ? (
                      <tr><td colSpan={3} className="py-4 text-[var(--ink-muted)]">No jobs in this range</td></tr>
                    ) : jobs.map((job) => (
                      <tr key={job.id}>
                        <td className="py-1.5 pr-2">
                          <Link
                            to={`/production?job=${job.id}`}
                            className="block truncate font-medium text-[var(--ink)] hover:text-[var(--scheme)]"
                            title={job.product_name || "Job"}
                          >
                            {job.product_name || "Job"}
                          </Link>
                          <span className="block truncate text-[10px] capitalize text-[var(--ink-soft)]">
                            {job.status.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="truncate px-1 py-1.5 text-center text-[var(--ink-muted)]">
                          {departmentLabel(job.department) || "—"}
                        </td>
                        <td className="py-1.5 text-right text-[var(--ink-muted)]">{when(job.due_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </BentoBlock>

            {/* Row 2 Col 1–2: Sales Orders (1x2 horizontal) */}
            <BentoBlock size="1x2" interactive={false} reveal>
              <div className="flex items-center justify-between gap-2">
                <BlockLabel>Sales orders</BlockLabel>
                <span className="text-[11px] text-[var(--ink-soft)]">{orders.length} in range</span>
              </div>
              <div className="mt-2 min-h-0 flex-1 overflow-y-auto custom-scroll">
                <table className="w-full table-fixed text-[11px]">
                  <thead className="sticky top-0 bg-[var(--surface)]">
                    <tr className="text-[10px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                      <th className="pb-1 text-left font-medium">Order</th>
                      <th className="pb-1 text-left font-medium">Who</th>
                      <th className="pb-1 text-left font-medium">Where</th>
                      <th className="pb-1 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {orders.length === 0 ? (
                      <tr><td colSpan={4} className="py-3 text-[var(--ink-muted)]">No orders in this range</td></tr>
                    ) : orders.map((row) => (
                      <tr key={row.id}>
                        <td className="truncate py-1.5 pr-2 text-[var(--ink)]">
                          <Link to="/sales" className="hover:text-[var(--scheme)]">{row.label}</Link>
                        </td>
                        <td className="truncate py-1.5 pr-2 text-[var(--ink-muted)]">{row.customer_name}</td>
                        <td className="truncate py-1.5 pr-2 text-[var(--ink-muted)]">{row.place}</td>
                        <td className="py-1.5 text-right text-[var(--ink-muted)]">{when(row.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </BentoBlock>

            {/* Row 3 Col 1: Scrap Total (1x1 horizontal) */}
            <BentoBlock size="1x1" interactive={false} reveal>
              <BlockLabel>Scrap overview</BlockLabel>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="text-2xl font-medium tabular-nums text-[var(--ink)]">{compact(scrapTotal)}</p>
                <p className="text-xs text-[var(--ink-muted)]">After scrap {compact(goodTotal)}</p>
              </div>
              <div className="mt-auto space-y-1.5">
                <WasteMark good={goodTotal} scrap={scrapTotal} />
                <p className="text-[11px] text-[var(--ink-soft)]">
                  {goodTotal + scrapTotal > 0 ? `${Math.round((scrapTotal / (goodTotal + scrapTotal)) * 100)}% wasted overall` : "No floor lines in this range"}
                </p>
              </div>
            </BentoBlock>

            {/* Row 3 Col 2: Department Scrap Allowance Status (1x1 horizontal) */}
            <BentoBlock size="1x1" interactive={false} reveal>
              <BlockLabel>Scrap vs standard</BlockLabel>
              <div className="mt-2.5 grid grid-cols-2">
                <div>
                  <p className="text-[11px] text-[var(--ink-soft)]">Over allowance</p>
                  <p className={cn("text-2xl font-medium tabular-nums", overAllowance > 0 ? "money-down" : "text-[var(--ink)]")}>
                    {overAllowance}
                  </p>
                </div>
                <div className="border-l border-[var(--line)] pl-4">
                  <p className="text-[11px] text-[var(--ink-soft)]">Within / under</p>
                  <p className="money-up text-2xl font-medium tabular-nums">{underOrOn}</p>
                </div>
              </div>
              <p className="mt-auto text-[11px] text-[var(--ink-soft)]">
                {departments.length} floor departments tracked
              </p>
            </BentoBlock>

            {/* Row 3 Col 3: Inventory Totals (1x1 horizontal — fixes invisible text-white counters) */}
            <BentoBlock size="1x1" interactive={false} reveal>
              <BlockLabel>Inventory totals</BlockLabel>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[11px] text-[var(--ink-soft)]">Raw stock</p>
                  <p className="mt-1 text-xl font-medium tabular-nums text-[var(--ink)]">{rawCount}</p>
                </div>
                <div className="border-l border-[var(--line)] pl-3">
                  <p className="text-[11px] text-[var(--ink-soft)]">Products</p>
                  <p className="mt-1 text-xl font-medium tabular-nums text-[var(--ink)]">{productCount}</p>
                </div>
                <div className="border-l border-[var(--line)] pl-3">
                  <p className="text-[11px] text-[var(--ink-soft)]">Recorded</p>
                  <p className="mt-1 text-xl font-medium tabular-nums text-[var(--ink)]">{rawCount + productCount}</p>
                </div>
              </div>
              <p className="mt-auto text-[11px] text-[var(--ink-soft)]">
                Live balance SKUs & materials
              </p>
            </BentoBlock>
          </div>

          {/* Smooth height-auto disclosure for Past Due breakdown */}
          <AccordionReveal open={pastOpen} flashKey={pastOpen ? "past-open" : ""}>
            <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
                <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)] uppercase">Past due & payables breakdown</p>
                <div className="flex flex-wrap items-center gap-4">
                  <Link to="/sales" className="font-medium text-[var(--ink)] hover:text-[var(--scheme)]">
                    Unpaid invoices: {planner?.unpaid_count ?? 0}
                    {money && planner?.unpaid_total != null ? <span className="money-figure ml-2 text-xs">{rupees(planner.unpaid_total)}</span> : null}
                  </Link>
                  {seesWages && visibleWage != null ? (
                    <span className="text-[var(--ink-muted)]">
                      Wage owed this month <span className="money-figure ml-1 text-xs">{rupees(visibleWage)}</span>
                    </span>
                  ) : null}
                </div>
              </div>
              <ul className="mt-3 space-y-2">
                {lateJobs.length === 0 ? <li className="text-[var(--ink-muted)]">No late jobs in this range.</li> : null}
                {lateJobs.map((job) => (
                  <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)]/60 px-3 py-2">
                    <Link to={`/production?job=${job.id}`} className="font-medium text-[var(--ink)] hover:text-[var(--scheme)]">
                      {job.product_name || "Job"}
                    </Link>
                    <span className="text-[var(--ink-muted)]">
                      {departmentLabel(job.current_operation_name) || job.status} · Due {when(job.due_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </AccordionReveal>

          {/* Progressive disclosure view switch per AGENTS.md */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-medium tracking-tight text-[var(--ink)]">Detailed breakdowns</h2>
              <p className="text-xs text-[var(--ink-soft)]">Focus on one report table or scan all sections together.</p>
            </div>
            <label className="grid gap-1">
              <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Section</span>
              <select
                aria-label="Filter report section"
                value={sectionView}
                onChange={(event) => setSectionView(event.target.value as ReportSection)}
                className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)]"
              >
                <option value="all">All sections</option>
                <option value="scrap">Scrap by department</option>
                <option value="inventory">Inventory balances</option>
                <option value="ledger">Audit stock ledger</option>
              </select>
            </label>
          </div>

          {showScrap ? (
            <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
              <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-3.5">
                <BlockLabel>Scrap by department</BlockLabel>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] table-fixed text-xs">
                  <thead className="border-b border-[var(--line)] bg-[var(--surface-2)]/60">
                    <tr className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                      <th className="px-4 py-3 text-left font-medium">Department</th>
                      <th className="w-20 px-4 py-3 text-center font-medium">%</th>
                      <th className="w-32 px-4 py-3 text-center font-medium">Scrap</th>
                      <th className="w-28 px-4 py-3 text-center font-medium">After scrap</th>
                      <th className="w-28 px-4 py-3 text-right font-medium">Allowance</th>
                      <th className="px-4 py-3 text-left font-medium">People</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {departments.length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-[var(--ink-muted)]">No departments</td></tr>
                    ) : departments.map((row) => {
                      const scrap = Number(row.scrap || 0)
                      const allowance = Number(row.allowance || 0)
                      const tone = scrap > allowance ? "money-down" : scrap < allowance ? "money-up" : "text-[var(--ink-muted)]"
                      const verdict = scrap > allowance ? "Over" : scrap < allowance ? "Under" : "On allowance"
                      return (
                        <tr key={row.name} className="align-top hover:bg-[var(--hover)]">
                          <td className="px-4 py-3 font-medium text-[var(--ink)]">{departmentLabel(row.name)}</td>
                          <td className="px-4 py-3 text-center tabular-nums text-[var(--ink-muted)]">{compact(row.percent)}</td>
                          <td className="px-4 py-3 text-center tabular-nums">
                            <span className={tone}>{compact(row.scrap)}</span>
                            <span className={cn("ml-1.5 text-[11px]", tone)}>{verdict}</span>
                          </td>
                          <td className="px-4 py-3 text-center tabular-nums text-[var(--ink)]">{compact(row.good_after)}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-[var(--ink-muted)]">{compact(row.allowance)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-start gap-2">
                              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-2)] text-[10px] font-medium text-[var(--ink-muted)]">
                                {row.people.length}
                              </span>
                              <ul className="min-w-0 space-y-0.5">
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
              </div>
            </section>
          ) : null}

          {showInventory ? (
            <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 text-[var(--scheme)]" />
                  <span className="text-xs font-medium uppercase tracking-[0.4px] text-[var(--ink)]">
                    Current Plant Inventory Balances
                  </span>
                </div>
                <label className="flex items-center gap-2">
                  <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Search</span>
                  <input
                    value={stockQuery}
                    onChange={(event) => setStockQuery(event.target.value)}
                    placeholder="Item name"
                    className="h-10 w-48 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                  />
                </label>
              </div>
              <div className="overflow-x-auto">
                <Table bare>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item Name</TableHead>
                      <TableHead className="p-0">
                        <button
                          ref={kindButtonRef}
                          type="button"
                          className="flex h-11 w-full items-center justify-center gap-1 px-4 text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)] uppercase hover:text-[var(--ink)]"
                          aria-expanded={kindMenu}
                          onClick={() => {
                            const rect = kindButtonRef.current?.getBoundingClientRect()
                            if (rect) setKindMenuBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 216) })
                            setKindMenu((open) => !open)
                          }}
                        >
                          Category{kindPins.length > 0 ? ` · ${kindPins.length}` : ""}
                          <ChevronDown className={cn("size-3.5 transition-transform duration-150", kindMenu && "rotate-180")} />
                        </button>
                        {kindMenu ? createPortal(
                          <div
                            ref={kindMenuRef}
                            className="pop-grow fixed z-50 w-52 rounded-md border border-[var(--line-strong)] bg-[var(--surface-3)] p-3 text-left normal-case"
                            style={{ top: kindMenuBox.top, left: kindMenuBox.left, transformOrigin: "top left" }}
                          >
                            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
                            <div className="mt-2 grid gap-1">
                              {["product", "raw_material"].map((tag) => {
                                const pinned = kindPins.includes(tag)
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    className="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 hover:bg-[var(--hover)]"
                                    onClick={() => toggleKindPin(tag)}
                                  >
                                    <span className="inline-block rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--ink)]">
                                      {tag === "product" ? "Product" : "Raw material"}
                                    </span>
                                    <BlurIconSwap swapKey={pinned ? "on" : "off"}>
                                      {pinned ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
                                    </BlurIconSwap>
                                  </button>
                                )
                              })}
                            </div>
                          </div>,
                          document.body,
                        ) : null}
                      </TableHead>
                      <TableHead className="text-center">Physical On Hand</TableHead>
                      <TableHead className="text-center">Allocated / Held</TableHead>
                      <TableHead className="text-center">Free / Available</TableHead>
                      <TableHead className="p-0 text-center">
                        <button
                          ref={statusButtonRef}
                          type="button"
                          className="flex h-11 w-full items-center justify-center gap-1 px-4 text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)] uppercase hover:text-[var(--ink)]"
                          aria-expanded={statusMenu}
                          onClick={() => {
                            const rect = statusButtonRef.current?.getBoundingClientRect()
                            if (rect) setStatusMenuBox({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.left), window.innerWidth - 248) })
                            setStatusMenu((open) => !open)
                          }}
                        >
                          Status{statusPins.length > 0 ? ` · ${statusPins.length}` : ""}
                          <ChevronDown className={cn("size-3.5 transition-transform duration-150", statusMenu && "rotate-180")} />
                        </button>
                        {statusMenu ? createPortal(
                          <div
                            ref={statusMenuRef}
                            className="pop-grow fixed z-50 w-60 rounded-md border border-[var(--line-strong)] bg-[var(--surface-3)] p-3 text-left normal-case"
                            style={{ top: statusMenuBox.top, left: statusMenuBox.left, transformOrigin: "top left" }}
                          >
                            <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Show these on top</p>
                            <div className="mt-2 grid gap-1">
                              {statusChoices.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">No tags in this list.</p> : null}
                              {statusChoices.map((tag) => {
                                const pinned = statusPins.includes(tag)
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    className="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 hover:bg-[var(--hover)]"
                                    onClick={() => toggleStatusPin(tag)}
                                  >
                                    <StatusBadge
                                      status={tag === "being_manufactured" ? "manufactured" : tag === "low" ? "low_stock" : tag}
                                      label={statusLabel(tag)}
                                    />
                                    <BlurIconSwap swapKey={pinned ? "on" : "off"}>
                                      {pinned ? <Check className="size-3.5 text-[var(--scheme)]" /> : <span className="size-3.5" />}
                                    </BlurIconSwap>
                                  </button>
                                )
                              })}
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
                        <TableCell colSpan={6} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                          No inventory records found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleStock.map((row) => {
                        const heldPositive = Number(row.held) > 0 && Boolean(row.id)
                        return (
                          <TableRow key={`${row.kind}-${row.id ?? row.name}`}>
                            <TableCell className="font-medium text-[var(--ink)]">{row.name}</TableCell>
                            <TableCell className="text-center">
                              <span className="inline-block rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--ink-muted)]">
                                {row.kind === "product" ? "Product" : "Raw material"}
                              </span>
                            </TableCell>
                            <TableCell className="text-center font-medium tabular-nums text-[var(--ink-muted)]">{row.on_hand}</TableCell>
                            <TableCell className="text-center">
                              {heldPositive ? (
                                <button
                                  type="button"
                                  className="tone tone-amber inline-flex min-h-8 min-w-12 items-center justify-center rounded-md px-2.5 text-xs font-medium tabular-nums hover:opacity-90"
                                  onClick={(event) => openHolds(row, event.currentTarget)}
                                >
                                  {row.held}
                                </button>
                              ) : (
                                <span className="tabular-nums text-[var(--ink-soft)]">{row.held}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center font-medium tabular-nums text-[var(--ink)]">{row.available}</TableCell>
                            <TableCell className="text-center">
                              <StockStatus status={row.status} />
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          ) : null}

          {showLedger ? (
            <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-3.5">
                <button
                  type="button"
                  className="inline-flex h-10 items-center gap-2 rounded-md px-1 text-xs font-medium uppercase tracking-[0.4px] text-[var(--ink)] hover:text-[var(--scheme)]"
                  aria-expanded={ledgerExpanded}
                  onClick={() => setLedgerOpen((open) => !open)}
                >
                  <History className="size-4 text-[var(--scheme)]" />
                  Audit Stock Ledger & Traceability
                  <BlurIconSwap swapKey={ledgerExpanded ? "open" : "closed"}>
                    <ChevronDown className={cn("size-3.5 transition-transform duration-150", ledgerExpanded && "rotate-180")} />
                  </BlurIconSwap>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">
                    <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Range</span>
                    <select
                      value={ledgerSpan}
                      onChange={(event) => setLedgerSpan(event.target.value as LedgerSpan)}
                      className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)]"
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
                      className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)]"
                    />
                  ) : null}
                  {ledgerSpan === "range" ? (
                    <>
                      <input
                        type="date"
                        aria-label="From"
                        value={ledgerFrom}
                        onChange={(event) => setLedgerFrom(event.target.value)}
                        className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)]"
                      />
                      <input
                        type="date"
                        aria-label="To"
                        value={ledgerTo}
                        onChange={(event) => setLedgerTo(event.target.value)}
                        className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 text-sm text-[var(--ink)]"
                      />
                    </>
                  ) : null}
                </div>
              </div>
              <AccordionReveal open={ledgerExpanded} flashKey={ledgerExpanded ? "ledger-open" : ""}>
                <div ref={ledgerBodyRef} className="max-h-96 overflow-auto custom-scroll">
                  <Table bare>
                    <TableHeader className="sticky top-0 z-10 bg-[var(--surface-2)]">
                      <TableRow>
                        <TableHead>Timestamp</TableHead>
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
                        <TableHead colSpan={4} className="h-7 px-4 text-center text-[11px] font-medium normal-case tracking-normal text-[var(--ink-soft)]">
                          {ledgerMark || "—"}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orderedMovements.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                            No stock movements logged yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        orderedMovements.map((row, index) => {
                          const isNegative = Number(row.quantity) < 0
                          const stampKey = `${row.created_at}-${index}`
                          const group = ledgerGroup(row.created_at)
                          return (
                            <TableRow key={stampKey} data-bucket={group}>
                              <TableCell>
                                <button
                                  type="button"
                                  className="-ml-2 inline-flex min-h-8 items-center rounded-md px-2 text-left font-mono text-xs text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                                  aria-pressed={openStamp === stampKey}
                                  onClick={() => setOpenStamp((current) => current === stampKey ? null : stampKey)}
                                >
                                  {openStamp === stampKey ? row.created_at : when(row.created_at)}
                                </button>
                              </TableCell>
                              <TableCell className="text-center font-medium text-[var(--ink)]">{row.note || row.reason}</TableCell>
                              <TableCell className="text-center">
                                <span
                                  className={cn(
                                    "inline-block rounded-md px-2 py-0.5 text-xs font-medium tabular-nums",
                                    isNegative ? "tone tone-rose" : "tone tone-emerald",
                                  )}
                                >
                                  {isNegative ? "" : "+"}
                                  {row.quantity}
                                </span>
                              </TableCell>
                              <TableCell className="text-center">
                                <span className="inline-block rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium capitalize text-[var(--ink-muted)]">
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
              </AccordionReveal>
            </section>
          ) : null}

          {holdsFor ? createPortal(
            <div
              ref={holdMenuRef}
              className="pop-grow fixed z-50 w-72 rounded-md border border-[var(--line-strong)] bg-[var(--surface-3)] p-3 text-left"
              style={{ top: holdBox.top, left: holdBox.left, transformOrigin: "top left" }}
            >
              <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Held for {holdsFor.name}</p>
              {holdsError ? <p className="mt-2 text-xs text-[var(--money-down)]">{holdsError}</p> : null}
              {holdsLoading ? (
                <div className="mt-2 space-y-2" role="status" aria-label="Loading holds">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : null}
              {!holdsLoading && holds.length === 0 && !holdsError ? (
                <p className="mt-2 text-xs text-[var(--ink-muted)]">Nothing is holding this stock.</p>
              ) : null}
              <ul className="mt-2 space-y-1.5">
                {holds.map((hold, index) => (
                  <li key={`${hold.kind}-${hold.label}-${index}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-[var(--ink)]">{hold.label}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tone tone-amber rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums">{hold.quantity}</span>
                      {hold.to ? <Link className="font-medium text-[var(--scheme)] hover:underline" to={hold.to} onClick={() => setHoldsFor(null)}>Open</Link> : null}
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
