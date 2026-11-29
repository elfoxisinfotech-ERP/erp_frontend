import type { CSSProperties } from "react"

export type PaletteMode = "dark" | "light"

export type SwatchSpec = {
  name: string
  token: string
  defaultHex: string
  role: string
  kind?: "fill" | "border" | "text"
}

export type SwatchGroup = {
  title: string
  description: string
  items: SwatchSpec[]
}

export type ToneSpec = {
  id: string
  label: string
  className: string
  defaultHex: string
  defaultDarkText: string
  defaultLightText: string
}

export type StatusBadgeId =
  | "pending"
  | "running"
  | "completed"
  | "awaiting_approval"
  | "in_delivery"
  | "purchased"
  | "low_stock"
  | "cancelled"

export type StatusBadgeSpec = {
  id: StatusBadgeId
  label: string
  defaultColor: string
  defaultDarkText: string
  defaultLightText: string
}

export type BadgeColorPair = {
  color: string
  text: string
}

export type ElementId =
  | "primary-btn"
  | "secondary-btn"
  | "input-field"
  | "dropdown-select"
  | "sort-bar"
  | "toggle-switch"
  | "search-pill"
  | "stat-card"
  | "money-figure"
  | "bar-chart"
  | "area-chart"
  | "data-table"
  | "status-badges"
  | "notice-banner"
  | "dialog-card"

export type ElementColorOverride = {
  bg?: string
  text?: string
  border?: string
  accent?: string
}

export type ElementSpec = {
  id: ElementId
  label: string
  description: string
  supports: {
    bg?: string
    text?: string
    border?: string
    accent?: string
  }
}

export type PaletteProfile = {
  id: string
  name: string
  subtitle: string
  mode: PaletteMode
  builtIn?: boolean
  tokens: Record<string, string>
  toneColors: Record<string, string>
  toneTextColors?: Record<string, string>
  statusBadges?: Record<string, BadgeColorPair>
  sharpBadge?: BadgeColorPair
  elementOverrides?: Partial<Record<ElementId, ElementColorOverride>>
}

export type SampleOrderRow = {
  id: string
  orderNo: string
  customer: string
  department: "Extrusion" | "Cutting" | "Assembly" | "Packing"
  status: StatusBadgeId
  amount: number
  units: number
  date: string
}

export type ChartSeriesPoint = {
  name: string
  pending: number
  running: number
  done: number
  revenue: number
  cost: number
}

export const SWATCH_GROUPS: SwatchGroup[] = [
  {
    title: "Surfaces & Hairlines",
    description: "Linear surface ladder and 1px structural dividers from index.css.",
    items: [
      { name: "Canvas", token: "--canvas", defaultHex: "#010102", role: "Page background" },
      { name: "Surface", token: "--surface", defaultHex: "#0f1011", role: "Cards & panels" },
      { name: "Surface 2", token: "--surface-2", defaultHex: "#141516", role: "Raised card & table header" },
      { name: "Surface 3", token: "--surface-3", defaultHex: "#18191a", role: "Dropdowns & sub-navigation" },
      { name: "Hover", token: "--hover", defaultHex: "#18191a", role: "Row & button hover" },
      { name: "Line", token: "--line", defaultHex: "#23252a", role: "1px hairline border", kind: "border" },
      { name: "Line Strong", token: "--line-strong", defaultHex: "#34343a", role: "Stronger hairline & scrollbar", kind: "border" },
    ],
  },
  {
    title: "Typography & Ink",
    description: "Primary, secondary, and label text hierarchy.",
    items: [
      { name: "Ink", token: "--ink", defaultHex: "#f7f8f8", role: "Headings & primary text", kind: "text" },
      { name: "Ink Muted", token: "--ink-muted", defaultHex: "#d0d6e0", role: "Secondary text & idle nav", kind: "text" },
      { name: "Ink Soft", token: "--ink-soft", defaultHex: "#8a8f98", role: "Labels, hints & section names", kind: "text" },
    ],
  },
  {
    title: "Accent & Live Status",
    description: "Primary brand accent for actions, active nav, and focus rings.",
    items: [
      { name: "Scheme", token: "--scheme", defaultHex: "#5e6ad2", role: "Primary button, focus ring & active link" },
      { name: "Scheme Hover", token: "--scheme-hover", defaultHex: "#828fff", role: "Primary button hover" },
      { name: "Scheme Soft", token: "--scheme-soft", defaultHex: "rgba(94, 106, 210, 0.18)", role: "Active navigation row & badge fill" },
    ],
  },
  {
    title: "Charts & Money Tokens",
    description: "Series colors and Coinbase money delta tokens.",
    items: [
      { name: "Chart 1", token: "--chart-1", defaultHex: "#5e6ad2", role: "Primary series" },
      { name: "Chart 2", token: "--chart-2", defaultHex: "#828fff", role: "Secondary series" },
      { name: "Chart 3", token: "--chart-3", defaultHex: "#8a8f98", role: "Neutral series" },
      { name: "Chart 4", token: "--chart-4", defaultHex: "#05b169", role: "Positive series" },
      { name: "Chart 5", token: "--chart-5", defaultHex: "#cf202f", role: "Negative series" },
      { name: "Money Up", token: "--money-up", defaultHex: "#05b169", role: "Profit & positive delta", kind: "text" },
      { name: "Money Down", token: "--money-down", defaultHex: "#cf202f", role: "Loss & negative delta", kind: "text" },
    ],
  },
]

export const TONE_SPECS: ToneSpec[] = [
  { id: "amber", label: "tone-amber", className: "tone-amber", defaultHex: "#d97706", defaultDarkText: "#e3b341", defaultLightText: "#92400e" },
  { id: "rose", label: "tone-rose", className: "tone-rose", defaultHex: "#e11d48", defaultDarkText: "#f47067", defaultLightText: "#9f1239" },
  { id: "emerald", label: "tone-emerald", className: "tone-emerald", defaultHex: "#059669", defaultDarkText: "#34d399", defaultLightText: "#065f46" },
  { id: "sky", label: "tone-sky", className: "tone-sky", defaultHex: "#0284c7", defaultDarkText: "#7dd3fc", defaultLightText: "#075985" },
  { id: "blue", label: "tone-blue", className: "tone-blue", defaultHex: "#5e6ad2", defaultDarkText: "#a5b4fc", defaultLightText: "#3f4ab8" },
  { id: "violet", label: "tone-violet", className: "tone-violet", defaultHex: "#7c3aed", defaultDarkText: "#c4b5fd", defaultLightText: "#5b21b6" },
  { id: "slate", label: "tone-slate", className: "tone-slate", defaultHex: "#a1a1aa", defaultDarkText: "#adb5c0", defaultLightText: "#334155" },
]

export const STATUS_BADGE_SPECS: StatusBadgeSpec[] = [
  { id: "pending", label: "Pending", defaultColor: "#a1a1aa", defaultDarkText: "#adb5c0", defaultLightText: "#334155" },
  { id: "running", label: "Running", defaultColor: "#5e6ad2", defaultDarkText: "#a5b4fc", defaultLightText: "#3f4ab8" },
  { id: "completed", label: "Completed", defaultColor: "#05b169", defaultDarkText: "#34d399", defaultLightText: "#065f46" },
  { id: "awaiting_approval", label: "Awaiting Approval", defaultColor: "#d97706", defaultDarkText: "#e3b341", defaultLightText: "#92400e" },
  { id: "in_delivery", label: "In Delivery", defaultColor: "#0284c7", defaultDarkText: "#7dd3fc", defaultLightText: "#075985" },
  { id: "purchased", label: "Purchased", defaultColor: "#7c3aed", defaultDarkText: "#c4b5fd", defaultLightText: "#5b21b6" },
  { id: "low_stock", label: "Low Stock", defaultColor: "#e11d48", defaultDarkText: "#f47067", defaultLightText: "#9f1239" },
  { id: "cancelled", label: "Cancelled", defaultColor: "#cf202f", defaultDarkText: "#f47067", defaultLightText: "#9f1239" },
]

export const DEFAULT_SHARP_BADGE: BadgeColorPair = {
  color: "#5e6ad2",
  text: "#5e6ad2",
}

export const DEFAULT_TONE_MAP: Record<string, string> = Object.fromEntries(
  TONE_SPECS.map((tone) => [tone.id, tone.defaultHex]),
)

export function defaultToneTextMap(mode: PaletteMode): Record<string, string> {
  return Object.fromEntries(
    TONE_SPECS.map((tone) => [tone.id, mode === "light" ? tone.defaultLightText : tone.defaultDarkText]),
  )
}

export function defaultStatusBadgeMap(mode: PaletteMode): Record<string, BadgeColorPair> {
  return Object.fromEntries(
    STATUS_BADGE_SPECS.map((spec) => [
      spec.id,
      {
        color: spec.defaultColor,
        text: mode === "light" ? spec.defaultLightText : spec.defaultDarkText,
      },
    ]),
  )
}

export const DEFAULT_TOKEN_MAP: Record<string, string> = Object.fromEntries(
  SWATCH_GROUPS.flatMap((group) => group.items.map((item) => [item.token, item.defaultHex])),
)

export const BUILT_IN_PROFILES: PaletteProfile[] = [
  {
    id: "linear-dark",
    name: "Linear + Coinbase",
    subtitle: "Shipped ERP dark palette with lavender accent",
    mode: "dark",
    builtIn: true,
    tokens: { ...DEFAULT_TOKEN_MAP },
    toneColors: { ...DEFAULT_TONE_MAP },
    toneTextColors: defaultToneTextMap("dark"),
    statusBadges: defaultStatusBadgeMap("dark"),
    sharpBadge: { ...DEFAULT_SHARP_BADGE },
  },
  {
    id: "shrusti-dark",
    name: "Shrusti Brand (Dark)",
    subtitle: "Matched to Shrusti logo: crimson #d61f1f & flame gold #f5c400 on warm obsidian",
    mode: "dark",
    builtIn: true,
    tokens: {
      "--canvas": "#080708",
      "--surface": "#110f10",
      "--surface-2": "#171415",
      "--surface-3": "#1f1a1c",
      "--hover": "#1d181a",
      "--line": "#2b2326",
      "--line-strong": "#42363a",
      "--ink": "#f8f6f6",
      "--ink-muted": "#ded5d7",
      "--ink-soft": "#9f9295",
      "--scheme": "#d61f1f",
      "--scheme-hover": "#ef3b3b",
      "--scheme-soft": "rgba(214, 31, 31, 0.18)",
      "--chart-1": "#d61f1f",
      "--chart-2": "#f5c400",
      "--chart-3": "#9f9295",
      "--chart-4": "#05b169",
      "--chart-5": "#ff7a45",
      "--money-up": "#05b169",
      "--money-down": "#ef4444",
    },
    toneColors: {
      amber: "#f5c400",
      rose: "#d61f1f",
      emerald: "#05b169",
      sky: "#0ea5e9",
      blue: "#3b82f6",
      violet: "#a855f7",
      slate: "#9f9295",
    },
    toneTextColors: {
      amber: "#fde047",
      rose: "#fca5a5",
      emerald: "#6ee7b7",
      sky: "#7dd3fc",
      blue: "#93c5fd",
      violet: "#d8b4fe",
      slate: "#d4d4d8",
    },
    statusBadges: {
      pending: { color: "#9f9295", text: "#ded5d7" },
      running: { color: "#f5c400", text: "#fde047" },
      completed: { color: "#05b169", text: "#6ee7b7" },
      awaiting_approval: { color: "#f59e0b", text: "#fcd34d" },
      in_delivery: { color: "#0ea5e9", text: "#7dd3fc" },
      purchased: { color: "#a855f7", text: "#d8b4fe" },
      low_stock: { color: "#d61f1f", text: "#fca5a5" },
      cancelled: { color: "#ef4444", text: "#fca5a5" },
    },
    sharpBadge: { color: "#d61f1f", text: "#fca5a5" },
  },
  {
    id: "shrusti-light",
    name: "Shrusti Brand (Light)",
    subtitle: "Matched to Shrusti logo: crisp white cards, scarlet #c81010 & warm gold #e5a100",
    mode: "light",
    builtIn: true,
    tokens: {
      "--canvas": "#f7f5f2",
      "--surface": "#ffffff",
      "--surface-2": "#f2eee9",
      "--surface-3": "#eae3dc",
      "--hover": "#f0ebe5",
      "--line": "#e2dad2",
      "--line-strong": "#c6bbb0",
      "--ink": "#141112",
      "--ink-muted": "#494042",
      "--ink-soft": "#75696c",
      "--scheme": "#c81010",
      "--scheme-hover": "#a60d0d",
      "--scheme-soft": "rgba(200, 16, 16, 0.11)",
      "--chart-1": "#c81010",
      "--chart-2": "#e5a100",
      "--chart-3": "#75696c",
      "--chart-4": "#048a52",
      "--chart-5": "#d9532f",
      "--money-up": "#048a52",
      "--money-down": "#c81010",
    },
    toneColors: {
      amber: "#b45309",
      rose: "#c81010",
      emerald: "#047857",
      sky: "#0369a1",
      blue: "#1d4ed8",
      violet: "#6d28d9",
      slate: "#52525b",
    },
    toneTextColors: {
      amber: "#78350f",
      rose: "#991b1b",
      emerald: "#064e3b",
      sky: "#0c4a6e",
      blue: "#1e3a8a",
      violet: "#4c1d95",
      slate: "#27272a",
    },
    statusBadges: {
      pending: { color: "#52525b", text: "#27272a" },
      running: { color: "#b45309", text: "#78350f" },
      completed: { color: "#047857", text: "#064e3b" },
      awaiting_approval: { color: "#d97706", text: "#78350f" },
      in_delivery: { color: "#0369a1", text: "#0c4a6e" },
      purchased: { color: "#6d28d9", text: "#4c1d95" },
      low_stock: { color: "#c81010", text: "#991b1b" },
      cancelled: { color: "#b91c1c", text: "#7f1d1d" },
    },
    sharpBadge: { color: "#c81010", text: "#c81010" },
  },
]

export const ELEMENT_SPECS: ElementSpec[] = [
  {
    id: "primary-btn",
    label: "Primary Action Button",
    description: "Main CTA button across forms and toolbars.",
    supports: { bg: "Fill", text: "Label", border: "Border", accent: "Hover fill" },
  },
  {
    id: "secondary-btn",
    label: "Secondary & Outline Buttons",
    description: "Secondary, ghost, and destructive actions.",
    supports: { bg: "Surface", text: "Label", border: "Border", accent: "Hover tint" },
  },
  {
    id: "input-field",
    label: "Inputs & Fields",
    description: "Text inputs, field labels, and focus ring.",
    supports: { bg: "Fill", text: "Input text", border: "Border", accent: "Focus ring" },
  },
  {
    id: "dropdown-select",
    label: "Dropdowns & SearchSelect",
    description: "Labeled <select> filters and searchable dropdown.",
    supports: { bg: "Menu fill", text: "Option text", border: "Border", accent: "Active highlight" },
  },
  {
    id: "sort-bar",
    label: "Sorts & FilterPanel",
    description: "DateSort, quick sort tabs, and custom range.",
    supports: { bg: "Panel fill", text: "Inactive text", border: "Border", accent: "Active sort" },
  },
  {
    id: "toggle-switch",
    label: "Toggles, Switches & Checks",
    description: "Switch tracks, checkboxes, and segmented pills.",
    supports: { bg: "Card fill", text: "Label text", border: "Border", accent: "Active track" },
  },
  {
    id: "search-pill",
    label: "Search Pill",
    description: "Expandable rounded search control.",
    supports: { bg: "Pill fill", text: "Text", border: "Border", accent: "Focus ring" },
  },
  {
    id: "stat-card",
    label: "Stat Cards",
    description: "KPI summary cards with trends and hints.",
    supports: { bg: "Card fill", text: "Value / label", border: "Border", accent: "Icon plate" },
  },
  {
    id: "money-figure",
    label: "Money Figure Plate",
    description: "Coinbase money plate & delta readout.",
    supports: { bg: "Plate fill", text: "Figure text", border: "Plate ring", accent: "Positive / up" },
  },
  {
    id: "bar-chart",
    label: "Bar Graph (Production)",
    description: "Recharts BarChart for job stages.",
    supports: { bg: "Chart card", text: "Axis & title", border: "Border", accent: "Primary bar" },
  },
  {
    id: "area-chart",
    label: "Trend Graph (Revenue & Cost)",
    description: "Recharts AreaChart for cashflow & output.",
    supports: { bg: "Chart card", text: "Axis & title", border: "Border", accent: "Primary line" },
  },
  {
    id: "data-table",
    label: "Data Table",
    description: "Sortable table header, rows, and hover state.",
    supports: { bg: "Row fill", text: "Cell text", border: "Divider", accent: "Header / hover" },
  },
  {
    id: "status-badges",
    label: "Status & Tone Badges",
    description: "Semantic pills, sharp-badge, and StatusBadge.",
    supports: { bg: "Container", text: "Badge text", border: "Container line", accent: "Badge accent" },
  },
  {
    id: "notice-banner",
    label: "Notices & Alerts",
    description: "Info, success, warning, and error banners.",
    supports: { bg: "Banner fill", text: "Message text", border: "Border", accent: "Left accent" },
  },
  {
    id: "dialog-card",
    label: "Modal Dialog Preview",
    description: "Interactive overlay dialog surface and controls.",
    supports: { bg: "Dialog fill", text: "Body text", border: "Border", accent: "Confirm CTA" },
  },
]

export const INITIAL_CHART_DATA: ChartSeriesPoint[] = [
  { name: "Mon", pending: 14, running: 22, done: 31, revenue: 124500, cost: 68200 },
  { name: "Tue", pending: 11, running: 27, done: 36, revenue: 148000, cost: 74900 },
  { name: "Wed", pending: 18, running: 24, done: 29, revenue: 132400, cost: 71100 },
  { name: "Thu", pending: 9, running: 31, done: 42, revenue: 176800, cost: 84300 },
  { name: "Fri", pending: 12, running: 28, done: 48, revenue: 194200, cost: 89600 },
  { name: "Sat", pending: 7, running: 19, done: 39, revenue: 158900, cost: 73400 },
]

export const INITIAL_TABLE_ROWS: SampleOrderRow[] = [
  { id: "1", orderNo: "ORD-2041", customer: "Apex Packaging Ltd", department: "Extrusion", status: "running", amount: 184500, units: 420, date: "2026-11-29" },
  { id: "2", orderNo: "ORD-2040", customer: "Kiran Polyfilms", department: "Cutting", status: "completed", amount: 96200, units: 210, date: "2026-11-28" },
  { id: "3", orderNo: "ORD-2039", customer: "Vanguard Logistics", department: "Assembly", status: "awaiting_approval", amount: 245000, units: 680, date: "2026-11-27" },
  { id: "4", orderNo: "ORD-2038", customer: "Mehta Retail Corp", department: "Packing", status: "pending", amount: 64800, units: 150, date: "2026-11-25" },
  { id: "5", orderNo: "ORD-2037", customer: "Zenith Industrial", department: "Extrusion", status: "cancelled", amount: 42000, units: 95, date: "2026-11-22" },
]

export function toHexInputColor(value: string, fallback = "#5e6ad2"): string {
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`
  }
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((channel) => Math.max(0, Math.min(255, Number(channel))).toString(16).padStart(2, "0"))
      .join("")
    return `#${hex}`
  }
  return fallback
}

export function buildTokenVars(tokens: Record<string, string>): Record<string, string> {
  const canvas = tokens["--canvas"] || DEFAULT_TOKEN_MAP["--canvas"]
  const surface = tokens["--surface"] || DEFAULT_TOKEN_MAP["--surface"]
  const surface2 = tokens["--surface-2"] || DEFAULT_TOKEN_MAP["--surface-2"]
  const surface3 = tokens["--surface-3"] || DEFAULT_TOKEN_MAP["--surface-3"]
  const hover = tokens["--hover"] || DEFAULT_TOKEN_MAP["--hover"]
  const line = tokens["--line"] || DEFAULT_TOKEN_MAP["--line"]
  const lineStrong = tokens["--line-strong"] || DEFAULT_TOKEN_MAP["--line-strong"]
  const ink = tokens["--ink"] || DEFAULT_TOKEN_MAP["--ink"]
  const inkMuted = tokens["--ink-muted"] || DEFAULT_TOKEN_MAP["--ink-muted"]
  const inkSoft = tokens["--ink-soft"] || DEFAULT_TOKEN_MAP["--ink-soft"]
  const scheme = tokens["--scheme"] || DEFAULT_TOKEN_MAP["--scheme"]
  const schemeHover = tokens["--scheme-hover"] || DEFAULT_TOKEN_MAP["--scheme-hover"]
  const schemeSoft = tokens["--scheme-soft"] || `color-mix(in srgb, ${scheme} 18%, transparent)`
  const chart1 = tokens["--chart-1"] || DEFAULT_TOKEN_MAP["--chart-1"]
  const chart2 = tokens["--chart-2"] || DEFAULT_TOKEN_MAP["--chart-2"]
  const chart3 = tokens["--chart-3"] || DEFAULT_TOKEN_MAP["--chart-3"]
  const chart4 = tokens["--chart-4"] || DEFAULT_TOKEN_MAP["--chart-4"]
  const chart5 = tokens["--chart-5"] || DEFAULT_TOKEN_MAP["--chart-5"]
  const moneyUp = tokens["--money-up"] || DEFAULT_TOKEN_MAP["--money-up"]
  const moneyDown = tokens["--money-down"] || DEFAULT_TOKEN_MAP["--money-down"]

  return {
    "--canvas": canvas,
    "--background": canvas,
    "--chrome": `color-mix(in srgb, ${canvas} 92%, transparent)`,
    "--sidebar": canvas,
    "--surface": surface,
    "--card": surface,
    "--surface-2": surface2,
    "--secondary": surface2,
    "--muted": surface2,
    "--sidebar-accent": surface2,
    "--surface-3": surface3,
    "--popover": surface3,
    "--hover": hover,
    "--line": line,
    "--border": line,
    "--input": line,
    "--sidebar-border": line,
    "--line-strong": lineStrong,
    "--ink": ink,
    "--foreground": ink,
    "--card-foreground": ink,
    "--popover-foreground": ink,
    "--secondary-foreground": ink,
    "--sidebar-foreground": ink,
    "--ink-muted": inkMuted,
    "--ink-soft": inkSoft,
    "--muted-foreground": inkSoft,
    "--scheme": scheme,
    "--scheme-fg": "#ffffff",
    "--primary": scheme,
    "--accent": scheme,
    "--ring": scheme,
    "--sidebar-primary": scheme,
    "--sidebar-ring": scheme,
    "--scheme-hover": schemeHover,
    "--scheme-soft": schemeSoft,
    "--chart-1": chart1,
    "--chart-2": chart2,
    "--chart-3": chart3,
    "--chart-4": chart4,
    "--chart-5": chart5,
    "--money-up": moneyUp,
    "--money-down": moneyDown,
    "--destructive": moneyDown,
  }
}

export function buildElementScopeStyle(override?: ElementColorOverride): CSSProperties {
  if (!override) return {}
  const vars: Record<string, string> = {}
  if (override.bg) {
    vars["--el-bg"] = override.bg
    vars["--surface"] = override.bg
    vars["--card"] = override.bg
    vars["--popover"] = override.bg
  }
  if (override.text) {
    vars["--el-text"] = override.text
    vars["--ink"] = override.text
    vars["--foreground"] = override.text
    vars["--card-foreground"] = override.text
    vars["--ink-muted"] = override.text
  }
  if (override.border) {
    vars["--el-border"] = override.border
    vars["--line"] = override.border
    vars["--border"] = override.border
    vars["--input"] = override.border
    vars["--line-strong"] = override.border
  }
  if (override.accent) {
    vars["--el-accent"] = override.accent
    vars["--scheme"] = override.accent
    vars["--scheme-hover"] = override.accent
    vars["--scheme-soft"] = `color-mix(in srgb, ${override.accent} 18%, transparent)`
    vars["--primary"] = override.accent
    vars["--ring"] = override.accent
    vars["--surface-2"] = override.accent
    vars["--hover"] = `color-mix(in srgb, ${override.accent} 18%, transparent)`
  }
  return vars as CSSProperties
}

export function formatAiPaletteSpec({
  profileName,
  mode,
  tokens,
  toneColors,
  toneTextColors,
  statusBadges,
  sharpBadge,
  elementOverrides,
}: {
  profileName: string
  mode: PaletteMode
  tokens: Record<string, string>
  toneColors: Record<string, string>
  toneTextColors: Record<string, string>
  statusBadges: Record<string, BadgeColorPair>
  sharpBadge: BadgeColorPair
  elementOverrides: Partial<Record<ElementId, ElementColorOverride>>
}): string {
  const selector = mode === "dark" ? "html.dark" : ":root"
  const tokenLines = Object.entries(tokens)
    .map(([token, value]) => `  ${token}: ${value};`)
    .join("\n")

  const toneLines = TONE_SPECS.map((tone) => {
    const color = toneColors[tone.id] ?? tone.defaultHex
    const text = toneTextColors[tone.id] ?? (mode === "light" ? tone.defaultLightText : tone.defaultDarkText)
    return `.${tone.className} {\n  background-color: color-mix(in srgb, ${color} 18%, transparent) !important;\n  border-color: ${color} !important;\n  color: ${text} !important;\n}`
  }).join("\n")

  const statusLines = STATUS_BADGE_SPECS.map((spec) => {
    const pair = statusBadges[spec.id] ?? {
      color: spec.defaultColor,
      text: mode === "light" ? spec.defaultLightText : spec.defaultDarkText,
    }
    return `- \`${spec.id}\` (${spec.label}): fill/border \`${pair.color}\`, text \`${pair.text}\``
  }).join("\n")

  const overrideEntries = Object.entries(elementOverrides).filter(
    ([, val]) => val && (val.bg || val.text || val.border || val.accent),
  )

  const elementSection =
    overrideEntries.length > 0
      ? overrideEntries
          .map(([id, val]) => {
            const spec = ELEMENT_SPECS.find((item) => item.id === id)
            return `- **${spec?.label ?? id}** (\`${id}\`): ${JSON.stringify(val)}`
          })
          .join("\n")
      : "- None (all components inherit directly from the CSS tokens above)"

  return `# ERP Colour Palette Specification (AI Editor Handoff)

- **Profile:** ${profileName}
- **Target Mode:** ${mode}
- **Exported From:** Temporary \`ColourPaletterPage\` (\`/settings/colour-paletter\`)

## Instructions for AI Editor
1. Apply the **Design Tokens** below to \`erp_frontend/src/index.css\` under \`${selector}\` (and sync alias variables \`--background\`, \`--foreground\`, \`--card\`, \`--primary\`, \`--accent\`, \`--ring\`, \`--border\`, \`--input\`, \`--secondary\`, \`--muted\`, \`--sidebar*\`, \`--chrome\`).
2. Apply the **Semantic Tone Badges**, **\`sharp-badge\`**, and **Operational Status Badge** colors to \`erp_frontend/src/index.css\` and \`StatusBadge\` in \`erp_frontend/src/components/plant-ui.tsx\`.
3. Apply any **Per-Element Component Overrides** listed below across the shared components (\`Button\`, \`Input\`, \`StatCard\`, \`Table\`, \`FilterPanel\`, \`DateSort\`, \`Notice\`, \`Dialog\`, Recharts charts, and \`.money-figure\`).
4. Once the theme is applied across the whole ERP UI, remove the temporary \`ColourPaletterPage\` route (\`erp_frontend/src/App.tsx\`, \`erp_frontend/src/lib/nav.tsx\`, \`erp_frontend/src/pages/ColourPaletterPage.tsx\`, and \`erp_frontend/src/components/paletter/\`).

---

## 1. Core Design Tokens (\`${selector}\`)
\`\`\`css
${selector} {
  color-scheme: ${mode};
${tokenLines}
}
\`\`\`

## 2. Tags & Semantic Tones (\`erp_frontend/src/index.css\`)
\`\`\`css
.sharp-badge,
.sharp-tag {
  background-color: color-mix(in srgb, ${sharpBadge.color} 18%, transparent);
  border: 1px solid color-mix(in srgb, ${sharpBadge.color} 35%, transparent);
  color: ${sharpBadge.text};
}

${toneLines}
\`\`\`

## 3. Operational StatusBadge Colors (\`erp_frontend/src/components/plant-ui.tsx\`)
${statusLines}

## 4. Per-Element Overrides
${elementSection}
`
}
