import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { Navigate, useLocation } from "react-router-dom"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  ArrowUpDown,
  DollarSign,
  Factory,
  Layers,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import {
  DateSort,
  EmptyState,
  Field,
  FilterPanel,
  Notice,
  PageTitle,
  SearchPill,
  SearchSelect,
  StatCard,
  StatusBadge,
} from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  FloatingPaletteWindow,
  PaletterActionStrip,
  SelectableBlock,
  type PaletteDrawerTab,
} from "@/components/paletter/PaletterControls"
import { ProfileComparePanel } from "@/components/paletter/ProfileComparePanel"
import {
  BUILT_IN_PROFILES,
  buildTokenVars,
  DEFAULT_SHARP_BADGE,
  DEFAULT_TOKEN_MAP,
  DEFAULT_TONE_MAP,
  defaultStatusBadgeMap,
  defaultToneTextMap,
  formatAiPaletteSpec,
  INITIAL_CHART_DATA,
  INITIAL_TABLE_ROWS,
  STATUS_BADGE_SPECS,
  TONE_SPECS,
  type BadgeColorPair,
  type ChartSeriesPoint,
  type ElementColorOverride,
  type ElementId,
  type PaletteMode,
  type PaletteProfile,
  type SampleOrderRow,
} from "@/components/paletter/paletterTokens"
import { cn } from "@/lib/utils"

type SortField = "date" | "amount" | "units" | "orderNo"
type SortDirection = "asc" | "desc"

const CUSTOM_PROFILES_KEY = "erp.paletter.custom_profiles.v1"

const QUICK_DATE_SORTS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "all", label: "All" },
]

const SEARCH_OPTIONS = [
  { id: "all", label: "All Departments" },
  { id: "Extrusion", label: "Extrusion Floor" },
  { id: "Cutting", label: "Cutting Line" },
  { id: "Assembly", label: "Assembly Desk" },
  { id: "Packing", label: "Packing Bay" },
]

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`
}

function loadCustomProfiles(): PaletteProfile[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(CUSTOM_PROFILES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PaletteProfile[]) : []
  } catch {
    return []
  }
}

/**
 * Isolated Colour Paletter & UI Elements Workbench under Company Profile.
 */
export function ColourPaletterPage() {
  const { can } = useAuth()
  const { pathname } = useLocation()
  const isOnPaletterRoute = pathname === "/settings/colour-paletter"

  // Profiles & comparison state
  const [customProfiles, setCustomProfiles] = useState<PaletteProfile[]>(loadCustomProfiles)
  const [activeProfileId, setActiveProfileId] = useState<string>("linear-dark")
  const [activeMode, setActiveMode] = useState<PaletteMode>("dark")
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareAId, setCompareAId] = useState("shrusti-dark")
  const [compareBId, setCompareBId] = useState("shrusti-light")

  // Design tokens, badge styles, element overrides & floating palette drawer
  const [tokens, setTokens] = useState<Record<string, string>>(() => ({ ...DEFAULT_TOKEN_MAP }))
  const [toneColors, setToneColors] = useState<Record<string, string>>(() => ({ ...DEFAULT_TONE_MAP }))
  const [toneTextColors, setToneTextColors] = useState<Record<string, string>>(() => defaultToneTextMap("dark"))
  const [statusBadges, setStatusBadges] = useState<Record<string, BadgeColorPair>>(() => defaultStatusBadgeMap("dark"))
  const [sharpBadge, setSharpBadge] = useState<BadgeColorPair>(() => ({ ...DEFAULT_SHARP_BADGE }))
  const [elementOverrides, setElementOverrides] = useState<Partial<Record<ElementId, ElementColorOverride>>>({})
  const [selectedElement, setSelectedElement] = useState<ElementId>("stat-card")
  const [pickerArmed, setPickerArmed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<PaletteDrawerTab>("element")
  const [editContentMode, setEditContentMode] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [copiedSpec, setCopiedSpec] = useState(false)

  // Editable UI copy & sample data
  const [pageTitleText, setPageTitleText] = useState("Colour Paletter")
  const [pageHintText, setPageHintText] = useState(
    "Pick a preset, click any element with the Selector to open the movable palette window, then download the AI Palette File.",
  )
  const [primaryBtnLabel, setPrimaryBtnLabel] = useState("Save Changes")
  const [secondaryBtnLabel, setSecondaryBtnLabel] = useState("Export Sheet")
  const [sampleInput, setSampleInput] = useState("SDS-2026-041")
  const [sampleNotes, setSampleNotes] = useState("Custom die profile · 2.4mm gauge · Priority dispatch")
  const [noticeText, setNoticeText] = useState("Live plant sync is connected. Changes preview on this tab only.")
  const [kpiRevenue, setKpiRevenue] = useState(482500)
  const [kpiCost, setKpiCost] = useState(194200)
  const [chartData, setChartData] = useState<ChartSeriesPoint[]>(() => INITIAL_CHART_DATA)
  const [tableRows, setTableRows] = useState<SampleOrderRow[]>(() => INITIAL_TABLE_ROWS)

  // Interactive sorts, filters, toggles & dialog state
  const [dateFilter, setDateFilter] = useState("30d")
  const [deptFilter, setDeptFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [sortField, setSortField] = useState<SortField>("date")
  const [sortDir, setSortDir] = useState<SortDirection>("desc")
  const [segmentTab, setSegmentTab] = useState<"all" | "active" | "closed">("all")
  const [showMoneyFigures, setShowMoneyFigures] = useState(true)
  const [showChartGrid, setShowChartGrid] = useState(true)
  const [compactTable, setCompactTable] = useState(false)
  const [livePlantSync, setLivePlantSync] = useState(true)
  const [showPendingBar, setShowPendingBar] = useState(true)
  const [showRunningBar, setShowRunningBar] = useState(true)
  const [showDoneBar, setShowDoneBar] = useState(true)
  const [showRevenueArea, setShowRevenueArea] = useState(true)
  const [showCostArea, setShowCostArea] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)

  const allProfiles = useMemo(() => [...BUILT_IN_PROFILES, ...customProfiles], [customProfiles])
  const activeProfile = useMemo(
    () => allProfiles.find((p) => p.id === activeProfileId) ?? BUILT_IN_PROFILES[0],
    [allProfiles, activeProfileId],
  )

  const currentDraftProfile: PaletteProfile = useMemo(
    () => ({
      id: "__draft__",
      name: "Current Workbench Draft",
      subtitle: "Live unsaved token & element edits",
      mode: activeMode,
      tokens,
      toneColors,
      toneTextColors,
      statusBadges,
      sharpBadge,
      elementOverrides,
    }),
    [activeMode, tokens, toneColors, toneTextColors, statusBadges, sharpBadge, elementOverrides],
  )

  const resolvedVars = useMemo(() => buildTokenVars(tokens), [tokens])

  const scopedBadgeCss = useMemo(() => {
    const toneRules = TONE_SPECS.map((tone) => {
      const color = toneColors[tone.id] ?? tone.defaultHex
      const text = toneTextColors[tone.id] ?? (activeMode === "light" ? tone.defaultLightText : tone.defaultDarkText)
      return `
        html [data-paletter-root] .tone.${tone.className} {
          background-color: color-mix(in srgb, ${color} 18%, transparent) !important;
          border-color: ${color} !important;
          color: ${text} !important;
        }
      `
    }).join("\n")

    const statusRules = STATUS_BADGE_SPECS.map((spec) => {
      const defaultText = activeMode === "light" ? spec.defaultLightText : spec.defaultDarkText
      const pair = statusBadges[spec.id] ?? { color: spec.defaultColor, text: defaultText }
      return `
        html [data-paletter-root] [data-status-badge="${spec.id}"] .tone {
          background-color: color-mix(in srgb, ${pair.color} 18%, transparent) !important;
          border-color: ${pair.color} !important;
          color: ${pair.text} !important;
        }
      `
    }).join("\n")

    return `
      html [data-paletter-root][data-paletter-mode="light"] .money-figure,
      html [data-paletter-root] [data-paletter-mode="light"] .money-figure {
        border: 1px solid var(--line);
      }
      html [data-paletter-root] .sharp-badge {
        background-color: color-mix(in srgb, ${sharpBadge.color} 18%, transparent) !important;
        border: 1px solid color-mix(in srgb, ${sharpBadge.color} 35%, transparent) !important;
        color: ${sharpBadge.text} !important;
      }
      ${toneRules}
      ${statusRules}
    `
  }, [toneColors, toneTextColors, statusBadges, sharpBadge, activeMode])

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PROFILES_KEY, JSON.stringify(customProfiles))
    } catch {
      // Ignore storage quota errors
    }
  }, [customProfiles])

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const list = tableRows.filter((row) => {
      if (deptFilter !== "all" && row.department !== deptFilter) return false
      if (statusFilter !== "all" && row.status !== statusFilter) return false
      if (segmentTab === "active" && (row.status === "completed" || row.status === "cancelled")) return false
      if (segmentTab === "closed" && row.status !== "completed" && row.status !== "cancelled") return false
      if (dateFilter.startsWith("range:")) {
        const [, start, end] = dateFilter.split(":")
        if (start && row.date < start) return false
        if (end && row.date > end) return false
      }
      if (query) {
        const hay = `${row.orderNo} ${row.customer} ${row.department} ${row.status}`.toLowerCase()
        if (!hay.includes(query)) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const factor = sortDir === "asc" ? 1 : -1
      if (sortField === "amount") return (a.amount - b.amount) * factor
      if (sortField === "units") return (a.units - b.units) * factor
      if (sortField === "orderNo") return a.orderNo.localeCompare(b.orderNo) * factor
      return a.date.localeCompare(b.date) * factor
    })
  }, [tableRows, deptFilter, statusFilter, segmentTab, dateFilter, searchQuery, sortField, sortDir])

  if (!can("manage_company")) return <Navigate to="/dashboard" replace />

  function handleSelectProfile(profile: PaletteProfile) {
    setActiveProfileId(profile.id)
    setActiveMode(profile.mode)
    setTokens({ ...DEFAULT_TOKEN_MAP, ...profile.tokens })
    setToneColors({ ...DEFAULT_TONE_MAP, ...profile.toneColors })
    setToneTextColors({ ...defaultToneTextMap(profile.mode), ...profile.toneTextColors })
    setStatusBadges({ ...defaultStatusBadgeMap(profile.mode), ...profile.statusBadges })
    setSharpBadge(profile.sharpBadge ? { ...profile.sharpBadge } : { ...DEFAULT_SHARP_BADGE })
    setElementOverrides(profile.elementOverrides ? { ...profile.elementOverrides } : {})
  }

  function handleSaveCurrentProfile(name: string, mode: PaletteMode) {
    const id = `custom-${Date.now()}`
    const created: PaletteProfile = {
      id,
      name,
      subtitle: `Saved ${mode} profile`,
      mode,
      tokens: { ...tokens },
      toneColors: { ...toneColors },
      toneTextColors: { ...toneTextColors },
      statusBadges: { ...statusBadges },
      sharpBadge: { ...sharpBadge },
      elementOverrides: Object.keys(elementOverrides).length ? { ...elementOverrides } : undefined,
    }
    setCustomProfiles((prev) => [...prev, created])
    setActiveProfileId(id)
    setActiveMode(mode)
    setCompareBId(id)
  }

  function handleDeleteCustomProfile(id: string) {
    setCustomProfiles((prev) => prev.filter((item) => item.id !== id))
    if (activeProfileId === id) {
      handleSelectProfile(BUILT_IN_PROFILES[0])
    }
    if (compareAId === id) setCompareAId("shrusti-dark")
    if (compareBId === id) setCompareBId("shrusti-light")
  }

  function handleTokenChange(token: string, nextValue: string) {
    setTokens((prev) => {
      const next = { ...prev, [token]: nextValue }
      if (token === "--scheme") {
        next["--scheme-soft"] = `color-mix(in srgb, ${nextValue} 18%, transparent)`
      }
      return next
    })
  }

  function handleTokenReset(token: string) {
    setTokens((prev) => ({
      ...prev,
      [token]: activeProfile.tokens[token] ?? DEFAULT_TOKEN_MAP[token] ?? prev[token],
    }))
  }

  function handleCopy(key: string, value: string) {
    void navigator.clipboard?.writeText(value).catch(() => {})
    setCopiedKey(key)
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current))
    }, 1500)
  }

  function buildCurrentSpecText(): string {
    return formatAiPaletteSpec({
      profileName: activeProfile.name,
      mode: activeMode,
      tokens,
      toneColors,
      toneTextColors,
      statusBadges,
      sharpBadge,
      elementOverrides,
    })
  }

  function handleCopySpec() {
    void navigator.clipboard?.writeText(buildCurrentSpecText()).catch(() => {})
    setCopiedSpec(true)
    window.setTimeout(() => setCopiedSpec(false), 1800)
  }

  function handleDownloadSpec() {
    const content = buildCurrentSpecText()
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const slug = activeProfile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
    const link = document.createElement("a")
    link.href = url
    link.download = `erp-palette-${slug || "custom"}.md`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function handleUpdateElementColor(id: ElementId, channel: keyof ElementColorOverride, value: string) {
    setElementOverrides((prev) => {
      const current = prev[id] ?? {}
      const nextEl = { ...current, [channel]: value || undefined }
      if (!nextEl.bg && !nextEl.text && !nextEl.border && !nextEl.accent) {
        const clone = { ...prev }
        delete clone[id]
        return clone
      }
      return { ...prev, [id]: nextEl }
    })
  }

  function handleResetElement(id: ElementId) {
    setElementOverrides((prev) => {
      const clone = { ...prev }
      delete clone[id]
      return clone
    })
  }

  function handleResetAll() {
    handleSelectProfile(BUILT_IN_PROFILES[0])
    setChartData(INITIAL_CHART_DATA)
    setTableRows(INITIAL_TABLE_ROWS)
    setKpiRevenue(482500)
    setKpiCost(194200)
    setPageTitleText("Colour Paletter")
    setPageHintText(
      "Pick a preset, click any element with the Selector to open the movable palette window, then download the AI Palette File.",
    )
    setPrimaryBtnLabel("Save Changes")
    setSecondaryBtnLabel("Export Sheet")
    setNoticeText("Live plant sync is connected. Changes preview on this tab only.")
    setPickerArmed(false)
  }

  function toggleSortColumn(field: SortField) {
    if (sortField === field) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"))
    } else {
      setSortField(field)
      setSortDir("desc")
    }
  }

  function handleSelectElement(id: ElementId) {
    setSelectedElement(id)
    setDrawerTab(id === "status-badges" ? "badges" : "element")
    setDrawerOpen(true)
  }

  function updateChartPoint(index: number, field: keyof Omit<ChartSeriesPoint, "name">, raw: string) {
    const parsed = Number(raw)
    if (Number.isNaN(parsed)) return
    setChartData((prev) => prev.map((pt, idx) => (idx === index ? { ...pt, [field]: Math.max(0, parsed) } : pt)))
  }

  function updateTableRow(id: string, patch: Partial<SampleOrderRow>) {
    setTableRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const barChartEl = elementOverrides["bar-chart"]
  const areaChartEl = elementOverrides["area-chart"]
  const primaryBtnEl = elementOverrides["primary-btn"]
  const secondaryBtnEl = elementOverrides["secondary-btn"]
  const moneyEl = elementOverrides["money-figure"]
  const noticeEl = elementOverrides["notice-banner"]
  const dialogEl = elementOverrides["dialog-card"]

  const chartPendingColor = barChartEl?.accent || tokens["--chart-1"]
  const chartRunningColor = tokens["--chart-2"]
  const chartDoneColor = tokens["--chart-4"]
  const trendRevenueColor = areaChartEl?.accent || tokens["--chart-4"]
  const trendCostColor = tokens["--chart-5"]
  const barAxisColor = barChartEl?.text || tokens["--ink-soft"]
  const areaAxisColor = areaChartEl?.text || tokens["--ink-soft"]
  const netProfit = kpiRevenue - kpiCost

  return (
    <div
      data-paletter-root
      data-paletter-mode={activeMode}
      style={resolvedVars as CSSProperties}
      className="space-y-6 rounded-xl bg-[var(--canvas)] p-4 text-[var(--ink)] transition-colors sm:p-5"
    >
      <style>{scopedBadgeCss}</style>

      <PageTitle
        title={pageTitleText}
        hint={pageHintText}
        icon={Palette}
        badge={`${activeProfile.name} (${activeMode})`}
        crumbs={[
          { label: "Company Profile", to: "/settings/company" },
          { label: "Colour Paletter" },
        ]}
      />

      {/* 1. Presets & Side-by-Side Comparison */}
      <ProfileComparePanel
        profiles={allProfiles}
        activeProfileId={activeProfileId}
        currentDraftProfile={currentDraftProfile}
        chartData={chartData}
        compareOpen={compareOpen}
        onToggleCompare={() => setCompareOpen((open) => !open)}
        compareAId={compareAId}
        compareBId={compareBId}
        onChangeCompareA={setCompareAId}
        onChangeCompareB={setCompareBId}
        onSelectProfile={handleSelectProfile}
        onSaveCurrentProfile={handleSaveCurrentProfile}
        onDeleteCustomProfile={handleDeleteCustomProfile}
      />

      {/* Compact Action Strip */}
      <PaletterActionStrip
        pickerArmed={pickerArmed}
        onTogglePicker={() => setPickerArmed((armed) => !armed)}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((open) => !open)}
        selectedElement={selectedElement}
        editContentMode={editContentMode}
        onToggleEditContentMode={() => setEditContentMode((current) => !current)}
        copiedSpec={copiedSpec}
        onCopySpec={handleCopySpec}
        onDownloadSpec={handleDownloadSpec}
        onResetAll={handleResetAll}
      />

      {/* In-Flow Sorts & Filter Panel (stays in place on the page, not stuck to top) */}
      <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] p-4">
        <div className="grid gap-3 lg:grid-cols-12 lg:items-center">
          <SelectableBlock
            id="sort-bar"
            label="Sorts & FilterPanel"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["sort-bar"]}
            onSelect={handleSelectElement}
            className="lg:col-span-6"
          >
            <div className="flex flex-col gap-2 xl:flex-row xl:items-stretch">
              <div className="min-w-0 flex-1">
                <DateSort quick={QUICK_DATE_SORTS} value={dateFilter} onChange={setDateFilter} />
              </div>
              <FilterPanel title="Sort">
                {(
                  [
                    { field: "date", label: "Newest" },
                    { field: "amount", label: "Amount" },
                    { field: "units", label: "Units" },
                    { field: "orderNo", label: "Order #" },
                  ] as const
                ).map((item) => {
                  const active = sortField === item.field
                  return (
                    <button
                      key={item.field}
                      type="button"
                      onClick={() => toggleSortColumn(item.field)}
                      className={cn(
                        "inline-flex h-10 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-[var(--scheme-soft)] text-[var(--scheme)]"
                          : "text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
                      )}
                    >
                      {item.label}
                      {active ? <ArrowUpDown className="size-3" /> : null}
                    </button>
                  )
                })}
              </FilterPanel>
            </div>
          </SelectableBlock>

          <SelectableBlock
            id="dropdown-select"
            label="Dropdowns"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["dropdown-select"]}
            onSelect={handleSelectElement}
            className="lg:col-span-4"
          >
            <div className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-2.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Status</span>
                <select
                  aria-label="Filter table by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)]"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="running">Running</option>
                  <option value="awaiting_approval">Awaiting Approval</option>
                  <option value="in_delivery">In Delivery</option>
                  <option value="purchased">Purchased</option>
                  <option value="completed">Completed</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>

              <SearchSelect
                label="Department"
                options={SEARCH_OPTIONS}
                value={deptFilter}
                onChange={setDeptFilter}
                placeholder="Pick department..."
              />
            </div>
          </SelectableBlock>

          <SelectableBlock
            id="search-pill"
            label="Search Pill"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["search-pill"]}
            onSelect={handleSelectElement}
            className="lg:col-span-2"
          >
            <div className="flex items-center justify-end rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-2.5">
              <SearchPill value={searchQuery} onChange={setSearchQuery} placeholder="Search orders..." />
            </div>
          </SelectableBlock>
        </div>
      </div>

      {editContentMode ? (
        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-[var(--ink)]">Inline Tab Content Editor</h2>
            <span className="sharp-badge">Edit mode active</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Field label="Tab Title">
              <Input value={pageTitleText} onChange={(e) => setPageTitleText(e.target.value)} />
            </Field>
            <Field label="Tab Subtitle">
              <Input value={pageHintText} onChange={(e) => setPageHintText(e.target.value)} />
            </Field>
            <Field label="Revenue KPI (₹)">
              <Input type="number" value={kpiRevenue} onChange={(e) => setKpiRevenue(Number(e.target.value) || 0)} />
            </Field>
            <Field label="Cost KPI (₹)">
              <Input type="number" value={kpiCost} onChange={(e) => setKpiCost(Number(e.target.value) || 0)} />
            </Field>
          </div>
        </section>
      ) : null}

      {/* Elements Playground */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs text-[var(--ink-soft)]">
            {pickerArmed
              ? "Click any element card below (e.g. Monthly Revenue, Bar Graph, Table, Badges) to edit it in the movable palette window."
              : "Hover any element card and click its palette chip — or turn on Selector in the movable window header."}
          </p>
          <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
            <span
              className={cn(
                "inline-block size-2 rounded-full",
                livePlantSync ? "bg-[#27a644]" : "bg-[var(--ink-soft)]",
              )}
            />
            {livePlantSync ? "Plant Live" : "Paused"}
          </div>
        </div>

        {/* KPI Stat Cards & Money Plate */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectableBlock
            id="stat-card"
            label="Stat Card"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["stat-card"]}
            onSelect={handleSelectElement}
          >
            <StatCard
              money={showMoneyFigures}
              label="Monthly Revenue"
              value={showMoneyFigures ? formatInr(kpiRevenue) : "Hidden"}
              hint="Cleared invoices"
              icon={DollarSign}
              trend={{ text: "+12.4%", positive: true }}
            />
          </SelectableBlock>

          <SelectableBlock
            id="stat-card"
            label="Stat Card"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["stat-card"]}
            onSelect={handleSelectElement}
          >
            <StatCard
              money={showMoneyFigures}
              label="Production Cost"
              value={showMoneyFigures ? formatInr(kpiCost) : "Hidden"}
              hint="Raw materials + power"
              icon={TrendingUp}
              trend={{ text: "-3.1%", positive: false }}
            />
          </SelectableBlock>

          <SelectableBlock
            id="stat-card"
            label="Stat Card"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={elementOverrides["stat-card"]}
            onSelect={handleSelectElement}
          >
            <StatCard
              label="Filtered Orders"
              value={filteredRows.length}
              hint={`Sorted by ${sortField} (${sortDir})`}
              icon={Factory}
            />
          </SelectableBlock>

          <SelectableBlock
            id="money-figure"
            label="Money Figure"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={moneyEl}
            onSelect={handleSelectElement}
          >
            <div
              className="flex h-full flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6"
              style={{
                borderColor: moneyEl?.border || undefined,
              }}
            >
              <p className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)] uppercase">
                Net Margin Plate
              </p>
              <div className="mt-3">
                <span
                  className="money-figure text-2xl"
                  style={{
                    backgroundColor: moneyEl?.bg || undefined,
                    color: moneyEl?.text || undefined,
                    border: moneyEl?.border ? `1px solid ${moneyEl.border}` : undefined,
                  }}
                >
                  {showMoneyFigures ? formatInr(netProfit) : "—"}
                </span>
              </div>
              <p
                className={cn("mt-3 text-xs font-medium", netProfit >= 0 ? "money-up" : "money-down")}
                style={{ color: moneyEl?.accent || undefined }}
              >
                {netProfit >= 0 ? "▲ Profitable period" : "▼ Negative margin"}
              </p>
            </div>
          </SelectableBlock>
        </div>

        {/* Toggles, Switches, Checkboxes & Segmented Controls */}
        <SelectableBlock
          id="toggle-switch"
          label="Toggles & Switches"
          pickerArmed={pickerArmed}
          selectedId={selectedElement}
          override={elementOverrides["toggle-switch"]}
          onSelect={handleSelectElement}
        >
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-[var(--scheme)]" />
                <span className="text-sm font-medium text-[var(--ink)]">Toggles, Switches & Segmented Views</span>
              </div>

              <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-1">
                {(["all", "active", "closed"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSegmentTab(tab)}
                    className={cn(
                      "h-8 rounded-md px-3 text-xs font-medium capitalize transition-colors",
                      segmentTab === tab
                        ? "bg-[var(--scheme)] text-[var(--scheme-fg)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]",
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Show rupee figures",
                  hint: "Toggle money plates",
                  checked: showMoneyFigures,
                  onToggle: () => setShowMoneyFigures((v) => !v),
                },
                {
                  label: "Show chart grid",
                  hint: "Cartesian lines on graphs",
                  checked: showChartGrid,
                  onToggle: () => setShowChartGrid((v) => !v),
                },
                {
                  label: "Compact table rows",
                  hint: "Denser vertical padding",
                  checked: compactTable,
                  onToggle: () => setCompactTable((v) => !v),
                },
                {
                  label: "Live plant sync",
                  hint: "Status indicator toggle",
                  checked: livePlantSync,
                  onToggle: () => setLivePlantSync((v) => !v),
                },
              ].map((sw) => (
                <label
                  key={sw.label}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ink)]">{sw.label}</p>
                    <p className="truncate text-[11px] text-[var(--ink-soft)]">{sw.hint}</p>
                  </div>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={sw.checked}
                      onChange={sw.onToggle}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        "h-6 w-11 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--scheme)]",
                        sw.checked ? "bg-[var(--scheme)]" : "bg-[var(--line-strong)]",
                      )}
                    />
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform",
                        sw.checked && "translate-x-5",
                      )}
                    />
                  </span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--ink-soft)]">Graph Series Checkboxes:</span>
              {[
                { label: "Pending", checked: showPendingBar, toggle: () => setShowPendingBar((v) => !v) },
                { label: "Running", checked: showRunningBar, toggle: () => setShowRunningBar((v) => !v) },
                { label: "Done", checked: showDoneBar, toggle: () => setShowDoneBar((v) => !v) },
                { label: "Revenue", checked: showRevenueArea, toggle: () => setShowRevenueArea((v) => !v) },
                { label: "Cost", checked: showCostArea, toggle: () => setShowCostArea((v) => !v) },
              ].map((series) => (
                <label key={series.label} className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={series.checked}
                    onChange={series.toggle}
                    className="size-4 rounded border border-[var(--line-strong)] accent-[var(--scheme)]"
                  />
                  <span>{series.label}</span>
                </label>
              ))}
            </div>
          </div>
        </SelectableBlock>

        {/* Graphs (Recharts BarChart + AreaChart) */}
        <div className="grid gap-6 lg:grid-cols-2">
          <SelectableBlock
            id="bar-chart"
            label="Bar Graph"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={barChartEl}
            onSelect={handleSelectElement}
          >
            <div
              className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
              style={{
                backgroundColor: barChartEl?.bg || undefined,
                borderColor: barChartEl?.border || undefined,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-[var(--ink)]" style={{ color: barChartEl?.text || undefined }}>
                    Production Throughput (Bar Graph)
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">Uses --chart-1, --chart-2, --chart-4 or element overrides</p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-xs" style={{ backgroundColor: chartPendingColor }} />
                    Pending
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-xs" style={{ backgroundColor: chartRunningColor }} />
                    Running
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-xs" style={{ backgroundColor: chartDoneColor }} />
                    Done
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    {showChartGrid ? <CartesianGrid stroke={tokens["--line"]} strokeDasharray="3 3" vertical={false} /> : null}
                    <XAxis dataKey="name" stroke={barAxisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke={barAxisColor} fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tokens["--surface-3"],
                        color: tokens["--ink"],
                        borderRadius: "8px",
                        border: `1px solid ${tokens["--line-strong"]}`,
                        fontSize: "12px",
                      }}
                    />
                    <ReferenceLine y={30} stroke={tokens["--line-strong"]} strokeDasharray="4 4" />
                    {showPendingBar ? (
                      <Bar dataKey="pending" name="Pending" fill={chartPendingColor} radius={[4, 4, 0, 0]} />
                    ) : null}
                    {showRunningBar ? (
                      <Bar dataKey="running" name="Running" fill={chartRunningColor} radius={[4, 4, 0, 0]} />
                    ) : null}
                    {showDoneBar ? (
                      <Bar dataKey="done" name="Done" radius={[4, 4, 0, 0]}>
                        {chartData.map((pt) => (
                          <Cell key={pt.name} fill={chartDoneColor} />
                        ))}
                      </Bar>
                    ) : null}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </SelectableBlock>

          <SelectableBlock
            id="area-chart"
            label="Trend Graph"
            pickerArmed={pickerArmed}
            selectedId={selectedElement}
            override={areaChartEl}
            onSelect={handleSelectElement}
          >
            <div
              className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
              style={{
                backgroundColor: areaChartEl?.bg || undefined,
                borderColor: areaChartEl?.border || undefined,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-[var(--ink)]" style={{ color: areaChartEl?.text || undefined }}>
                    Revenue vs Cost Trend (Area Graph)
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">Uses --chart-4 (up) and --chart-5 (down)</p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-xs" style={{ backgroundColor: trendRevenueColor }} />
                    Revenue
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-xs" style={{ backgroundColor: trendCostColor }} />
                    Cost
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    {showChartGrid ? <CartesianGrid stroke={tokens["--line"]} strokeDasharray="3 3" vertical={false} /> : null}
                    <XAxis dataKey="name" stroke={areaAxisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke={areaAxisColor}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val: number) => `${Math.round(val / 1000)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tokens["--surface-3"],
                        color: tokens["--ink"],
                        borderRadius: "8px",
                        border: `1px solid ${tokens["--line-strong"]}`,
                        fontSize: "12px",
                      }}
                    />
                    {showRevenueArea ? (
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke={trendRevenueColor}
                        fill={trendRevenueColor}
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    ) : null}
                    {showCostArea ? (
                      <Area
                        type="monotone"
                        dataKey="cost"
                        name="Cost"
                        stroke={trendCostColor}
                        fill={trendCostColor}
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    ) : null}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </SelectableBlock>
        </div>

        {editContentMode ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
            <p className="text-xs font-medium text-[var(--ink)]">Edit Graph Series Numbers Live</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              {chartData.map((point, index) => (
                <div key={point.name} className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-3">
                  <p className="text-xs font-semibold text-[var(--scheme)]">{point.name}</p>
                  <label className="block text-[11px] text-[var(--ink-soft)]">
                    Done
                    <Input
                      type="number"
                      value={point.done}
                      onChange={(e) => updateChartPoint(index, "done", e.target.value)}
                      className="mt-1 h-8 text-xs"
                    />
                  </label>
                  <label className="block text-[11px] text-[var(--ink-soft)]">
                    Revenue
                    <Input
                      type="number"
                      value={point.revenue}
                      onChange={(e) => updateChartPoint(index, "revenue", e.target.value)}
                      className="mt-1 h-8 text-xs"
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Sortable & Filterable Data Table */}
        <SelectableBlock
          id="data-table"
          label="Data Table"
          pickerArmed={pickerArmed}
          selectedId={selectedElement}
          override={elementOverrides["data-table"]}
          onSelect={handleSelectElement}
        >
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[var(--ink)]">Sortable Orders Table</h3>
              <span className="text-xs text-[var(--ink-soft)]">
                Click column headers to sort · {filteredRows.length} shown
              </span>
            </div>

            {filteredRows.length === 0 ? (
              <EmptyState
                title="No matching orders"
                description="Try clearing the search query or switching department/status filters."
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery("")
                      setDeptFilter("all")
                      setStatusFilter("all")
                      setSegmentTab("all")
                    }}
                  >
                    <RotateCcw className="size-4" />
                    Reset Table Filters
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <button type="button" onClick={() => toggleSortColumn("orderNo")} className="inline-flex items-center gap-1">
                        Order <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>
                      <button type="button" onClick={() => toggleSortColumn("units")} className="inline-flex items-center gap-1">
                        Units <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button type="button" onClick={() => toggleSortColumn("amount")} className="inline-flex items-center gap-1">
                        Amount <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button type="button" onClick={() => toggleSortColumn("date")} className="inline-flex items-center gap-1">
                        Date <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row) => {
                    const padClass = compactTable ? "py-1.5" : "py-3"
                    return (
                      <TableRow key={row.id}>
                        <TableCell className={cn("font-mono font-medium", padClass)}>{row.orderNo}</TableCell>
                        <TableCell className={padClass}>
                          {editContentMode ? (
                            <Input
                              value={row.customer}
                              onChange={(e) => updateTableRow(row.id, { customer: e.target.value })}
                              className="h-8 text-xs"
                            />
                          ) : (
                            row.customer
                          )}
                        </TableCell>
                        <TableCell className={padClass}>{row.department}</TableCell>
                        <TableCell className={padClass}>
                          <span data-status-badge={row.status} className="inline-block">
                            <StatusBadge status={row.status} />
                          </span>
                        </TableCell>
                        <TableCell className={cn("font-mono", padClass)}>
                          {editContentMode ? (
                            <Input
                              type="number"
                              value={row.units}
                              onChange={(e) => updateTableRow(row.id, { units: Number(e.target.value) || 0 })}
                              className="h-8 w-24 text-xs"
                            />
                          ) : (
                            row.units
                          )}
                        </TableCell>
                        <TableCell className={padClass}>
                          {showMoneyFigures ? (
                            <span className="money-figure text-xs">{formatInr(row.amount)}</span>
                          ) : (
                            <span className="text-[var(--ink-soft)]">—</span>
                          )}
                        </TableCell>
                        <TableCell className={cn("font-mono text-xs text-[var(--ink-soft)]", padClass)}>{row.date}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </SelectableBlock>

        {/* Buttons, Inputs, Badges, Notices & Modal Dialog */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <h3 className="text-sm font-medium text-[var(--ink)]">Buttons, Inputs & Dialog</h3>

            <div className="flex flex-wrap items-center gap-3">
              <SelectableBlock
                id="primary-btn"
                label="Primary Button"
                pickerArmed={pickerArmed}
                selectedId={selectedElement}
                override={primaryBtnEl}
                onSelect={handleSelectElement}
              >
                <Button
                  type="button"
                  style={{
                    backgroundColor: primaryBtnEl?.bg || undefined,
                    color: primaryBtnEl?.text || undefined,
                    borderColor: primaryBtnEl?.border || undefined,
                  }}
                  className="h-10 rounded-md bg-[var(--scheme)] px-4 text-sm font-medium text-white hover:bg-[var(--scheme-hover)]"
                >
                  {primaryBtnLabel}
                </Button>
              </SelectableBlock>

              <SelectableBlock
                id="secondary-btn"
                label="Secondary Buttons"
                pickerArmed={pickerArmed}
                selectedId={selectedElement}
                override={secondaryBtnEl}
                onSelect={handleSelectElement}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    style={{
                      backgroundColor: secondaryBtnEl?.bg || undefined,
                      color: secondaryBtnEl?.text || undefined,
                      borderColor: secondaryBtnEl?.border || undefined,
                    }}
                    className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
                  >
                    {secondaryBtnLabel}
                  </Button>
                  <Button type="button" variant="ghost" className="h-10 rounded-md px-3 text-sm">
                    Ghost
                  </Button>
                  <Button type="button" variant="destructive" className="h-10 rounded-md px-3 text-sm">
                    Cancel Job
                  </Button>
                </div>
              </SelectableBlock>

              <SelectableBlock
                id="dialog-card"
                label="Dialog Trigger"
                pickerArmed={pickerArmed}
                selectedId={selectedElement}
                override={dialogEl}
                onSelect={handleSelectElement}
              >
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
                    >
                      <Layers className="size-4" />
                      Open Dialog
                    </Button>
                  </DialogTrigger>
                  <DialogContent
                    data-paletter-root
                    data-paletter-mode={activeMode}
                    style={{
                      ...(resolvedVars as CSSProperties),
                      backgroundColor: dialogEl?.bg || "var(--surface)",
                      color: dialogEl?.text || "var(--ink)",
                      borderColor: dialogEl?.border || "var(--line)",
                    }}
                  >
                    <DialogHeader>
                      <DialogTitle>Confirm Batch Dispatch</DialogTitle>
                      <DialogDescription>
                        Previewing modal surfaces, typography, inputs, and actions with your active profile ({activeProfile.name}).
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                      <Field label="Batch Reference" required>
                        <Input value={sampleInput} onChange={(e) => setSampleInput(e.target.value)} />
                      </Field>
                      <Notice variant="info">{noticeText}</Notice>
                    </div>
                    <DialogFooter showCloseButton>
                      <Button
                        type="button"
                        onClick={() => setDialogOpen(false)}
                        style={{ backgroundColor: dialogEl?.accent || undefined }}
                        className="h-10 rounded-md bg-[var(--scheme)] px-4 text-sm font-medium text-white hover:bg-[var(--scheme-hover)]"
                      >
                        Confirm
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </SelectableBlock>
            </div>

            {editContentMode ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Primary Button Text">
                  <Input value={primaryBtnLabel} onChange={(e) => setPrimaryBtnLabel(e.target.value)} />
                </Field>
                <Field label="Secondary Button Text">
                  <Input value={secondaryBtnLabel} onChange={(e) => setSecondaryBtnLabel(e.target.value)} />
                </Field>
              </div>
            ) : null}

            <SelectableBlock
              id="input-field"
              label="Inputs & Fields"
              pickerArmed={pickerArmed}
              selectedId={selectedElement}
              override={elementOverrides["input-field"]}
              onSelect={handleSelectElement}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Order Reference" hint="Editable">
                  <Input
                    aria-label="Sample token input"
                    value={sampleInput}
                    onChange={(event) => setSampleInput(event.target.value)}
                    className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] text-sm text-[var(--ink)] focus-visible:ring-2 focus-visible:ring-[var(--scheme)]"
                  />
                </Field>
                <Field label="Floor Notes">
                  <textarea
                    rows={2}
                    value={sampleNotes}
                    onChange={(event) => setSampleNotes(event.target.value)}
                    className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--scheme)]"
                  />
                </Field>
              </div>
            </SelectableBlock>
          </div>

          <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5">
            <SelectableBlock
              id="status-badges"
              label="Status & Tone Badges"
              pickerArmed={pickerArmed}
              selectedId={selectedElement}
              override={elementOverrides["status-badges"]}
              onSelect={handleSelectElement}
            >
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-[var(--ink)]">Badges, Tags & Semantic Tones</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="sharp-badge">sharp-badge</span>
                  {STATUS_BADGE_SPECS.map((badgeSpec) => (
                    <span key={badgeSpec.id} data-status-badge={badgeSpec.id} className="inline-block">
                      <StatusBadge status={badgeSpec.id} />
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {TONE_SPECS.map((tone) => (
                    <span
                      key={tone.id}
                      className={`tone ${tone.className} rounded-full px-2.5 py-0.5 text-[11px] font-medium`}
                    >
                      {tone.label} ({toneColors[tone.id] ?? tone.defaultHex})
                    </span>
                  ))}
                </div>
              </div>
            </SelectableBlock>

            <SelectableBlock
              id="notice-banner"
              label="Notices & Alerts"
              pickerArmed={pickerArmed}
              selectedId={selectedElement}
              override={noticeEl}
              onSelect={handleSelectElement}
            >
              <div
                className="space-y-2 rounded-lg p-1"
                style={{
                  backgroundColor: noticeEl?.bg || undefined,
                  color: noticeEl?.text || undefined,
                  border: noticeEl?.border ? `1px solid ${noticeEl.border}` : undefined,
                }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-[var(--ink)]">Notices</h3>
                  {editContentMode ? (
                    <Input
                      value={noticeText}
                      onChange={(e) => setNoticeText(e.target.value)}
                      className="h-8 w-64 text-xs"
                    />
                  ) : null}
                </div>
                <Notice variant="info">{noticeText}</Notice>
                <Notice variant="success">Dispatch #ORD-2040 marked verified.</Notice>
                <Notice variant="warning">Raw material stock below minimum threshold.</Notice>
                <Notice variant="error">Payment slip rejected — upload a clearer copy.</Notice>
              </div>
            </SelectableBlock>
          </div>
        </div>
      </div>

      {/* Draggable Viewport-Stationary Floating Colour Palette Window */}
      <FloatingPaletteWindow
        open={drawerOpen && isOnPaletterRoute}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        pickerArmed={pickerArmed}
        onTogglePicker={() => setPickerArmed((armed) => !armed)}
        selectedElement={selectedElement}
        onSelectElement={setSelectedElement}
        elementOverride={elementOverrides[selectedElement] ?? {}}
        onUpdateElementColor={handleUpdateElementColor}
        onResetElement={handleResetElement}
        onResetAllElements={() => setElementOverrides({})}
        hasAnyElementOverride={Object.keys(elementOverrides).length > 0}
        tokens={tokens}
        resolvedVars={resolvedVars}
        activeMode={activeMode}
        copiedKey={copiedKey}
        onTokenChange={handleTokenChange}
        onTokenReset={handleTokenReset}
        onCopy={handleCopy}
        toneColors={toneColors}
        toneTextColors={toneTextColors}
        onToneChange={(id, next) => setToneColors((prev) => ({ ...prev, [id]: next }))}
        onToneTextChange={(id, next) => setToneTextColors((prev) => ({ ...prev, [id]: next }))}
        onToneReset={(id) => {
          const spec = TONE_SPECS.find((t) => t.id === id)
          if (!spec) return
          setToneColors((prev) => ({ ...prev, [id]: spec.defaultHex }))
          setToneTextColors((prev) => ({
            ...prev,
            [id]: activeMode === "light" ? spec.defaultLightText : spec.defaultDarkText,
          }))
        }}
        statusBadges={statusBadges}
        onStatusBadgeChange={(id, channel, next) =>
          setStatusBadges((prev) => {
            const spec = STATUS_BADGE_SPECS.find((item) => item.id === id)
            const fallbackText = spec
              ? activeMode === "light"
                ? spec.defaultLightText
                : spec.defaultDarkText
              : "#ffffff"
            const current = prev[id] ?? { color: spec?.defaultColor ?? "#5e6ad2", text: fallbackText }
            return { ...prev, [id]: { ...current, [channel]: next } }
          })
        }
        onStatusBadgeReset={(id) => {
          const spec = STATUS_BADGE_SPECS.find((item) => item.id === id)
          if (!spec) return
          setStatusBadges((prev) => ({
            ...prev,
            [id]: {
              color: spec.defaultColor,
              text: activeMode === "light" ? spec.defaultLightText : spec.defaultDarkText,
            },
          }))
        }}
        sharpBadge={sharpBadge}
        onSharpBadgeChange={(channel, next) => setSharpBadge((prev) => ({ ...prev, [channel]: next }))}
        onSharpBadgeReset={() => setSharpBadge({ ...DEFAULT_SHARP_BADGE })}
        copiedSpec={copiedSpec}
        onCopySpec={handleCopySpec}
        onDownloadSpec={handleDownloadSpec}
        onResetAll={handleResetAll}
      />
    </div>
  )
}
