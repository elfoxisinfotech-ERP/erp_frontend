import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Check, Copy, Crosshair, Download, GripHorizontal, Palette, RotateCcw, SlidersHorizontal, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import {
  buildElementScopeStyle,
  ELEMENT_SPECS,
  STATUS_BADGE_SPECS,
  SWATCH_GROUPS,
  TONE_SPECS,
  toHexInputColor,
  type BadgeColorPair,
  type ElementColorOverride,
  type ElementId,
  type PaletteMode,
  type SwatchSpec,
} from "./paletterTokens"

export type PaletteDrawerTab = "element" | "surfaces" | "text" | "charts" | "badges"

const DRAWER_TABS: { id: PaletteDrawerTab; label: string }[] = [
  { id: "element", label: "Element" },
  { id: "surfaces", label: "Surfaces" },
  { id: "text", label: "Text & Accent" },
  { id: "charts", label: "Charts" },
  { id: "badges", label: "Badges & Tags" },
]

export function ColorPickerField({
  label,
  value,
  fallbackHex,
  onChange,
  onReset,
  placeholder,
  ariaLabel,
  compact = false,
}: {
  label: string
  value: string
  fallbackHex: string
  onChange: (next: string) => void
  onReset?: () => void
  placeholder?: string
  ariaLabel?: string
  compact?: boolean
}) {
  const effective = value || fallbackHex
  const hexValue = toHexInputColor(effective, fallbackHex)

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">{label}</span>
        {onReset && value ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
            title={`Reset ${label}`}
          >
            <RotateCcw className="size-3" />
            Reset
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <label
          className={cn(
            "relative grid shrink-0 cursor-pointer place-items-center overflow-hidden rounded-md border border-[var(--line-strong)]",
            compact ? "size-9" : "size-10",
          )}
          style={{ backgroundColor: effective }}
          title={`Pick ${label} color`}
        >
          <input
            type="color"
            aria-label={ariaLabel ? `${ariaLabel} picker` : `${label} color picker`}
            value={hexValue}
            onChange={(event) => onChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <Input
          aria-label={ariaLabel ?? label}
          value={value}
          placeholder={placeholder ?? fallbackHex}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            "rounded-md border-[var(--line)] bg-[var(--surface-2)] font-mono text-xs text-[var(--ink)]",
            compact ? "h-9" : "h-10",
          )}
        />
      </div>
    </div>
  )
}

function DrawerTokenRow({
  item,
  value,
  copiedKey,
  onChange,
  onReset,
  onCopy,
}: {
  item: SwatchSpec
  value: string
  copiedKey: string | null
  onChange: (token: string, nextValue: string) => void
  onReset: (token: string) => void
  onCopy: (key: string, value: string) => void
}) {
  const isModified = value.trim().toLowerCase() !== item.defaultHex.trim().toLowerCase()
  const isCopied = copiedKey === item.token
  const hexPickerValue = toHexInputColor(value, item.defaultHex)

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2.5">
      <label
        className="relative grid size-9 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-md border border-[var(--line-strong)]"
        style={{
          backgroundColor: item.kind === "text" || item.kind === "border" ? "var(--canvas)" : value,
          borderColor: item.kind === "border" ? value : undefined,
          borderWidth: item.kind === "border" ? "2px" : undefined,
        }}
        title={`Pick ${item.name} (${item.token})`}
      >
        <input
          type="color"
          aria-label={`Color picker for ${item.name}`}
          value={hexPickerValue}
          onChange={(event) => onChange(item.token, event.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
        {item.kind === "text" ? (
          <span className="pointer-events-none text-xs font-semibold" style={{ color: value }}>
            Aa
          </span>
        ) : null}
      </label>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-xs font-medium text-[var(--ink)]">{item.name}</span>
          <span className="truncate font-mono text-[10px] text-[var(--ink-soft)]">{item.token}</span>
        </div>
        <Input
          aria-label={`Hex or CSS value for ${item.name}`}
          value={value}
          onChange={(event) => onChange(item.token, event.target.value)}
          className="mt-1 h-8 rounded-md border-[var(--line)] bg-[var(--surface)] font-mono text-[11px] text-[var(--ink)]"
        />
      </div>

      <div className="flex shrink-0 flex-col gap-1">
        <button
          type="button"
          onClick={() => onCopy(item.token, `var(${item.token})`)}
          className="grid size-7 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          title={`Copy var(${item.token})`}
          aria-label={`Copy ${item.token}`}
        >
          {isCopied ? <Check className="size-3 text-[var(--scheme)]" /> : <Copy className="size-3" />}
        </button>
        {isModified ? (
          <button
            type="button"
            onClick={() => onReset(item.token)}
            className="grid size-7 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
            title={`Reset ${item.token}`}
            aria-label={`Reset ${item.name}`}
          >
            <RotateCcw className="size-3" />
          </button>
        ) : null}
      </div>
    </div>
  )
}

function BadgePairEditorRow({
  label,
  color,
  text,
  defaultColor,
  defaultText,
  onChangeColor,
  onChangeText,
  onReset,
}: {
  label: string
  color: string
  text: string
  defaultColor: string
  defaultText: string
  onChangeColor: (next: string) => void
  onChangeText: (next: string) => void
  onReset: () => void
}) {
  const modified =
    color.trim().toLowerCase() !== defaultColor.trim().toLowerCase() ||
    text.trim().toLowerCase() !== defaultText.trim().toLowerCase()

  return (
    <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
            borderColor: color,
            color,
          }}
        >
          <span style={{ color: text }}>{label}</span>
        </span>
        {modified ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <RotateCcw className="size-3" />
            Reset
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <ColorPickerField
          compact
          label="Fill / Border"
          value={color}
          fallbackHex={defaultColor}
          ariaLabel={`${label} fill and border`}
          onChange={onChangeColor}
        />
        <ColorPickerField
          compact
          label="Text Colour"
          value={text}
          fallbackHex={defaultText}
          ariaLabel={`${label} text colour`}
          onChange={onChangeText}
        />
      </div>
    </div>
  )
}

export function PaletterActionStrip({
  pickerArmed,
  onTogglePicker,
  drawerOpen,
  onToggleDrawer,
  selectedElement,
  editContentMode,
  onToggleEditContentMode,
  copiedSpec,
  onCopySpec,
  onDownloadSpec,
  onResetAll,
}: {
  pickerArmed: boolean
  onTogglePicker: () => void
  drawerOpen: boolean
  onToggleDrawer: () => void
  selectedElement: ElementId
  editContentMode: boolean
  onToggleEditContentMode: () => void
  copiedSpec: boolean
  onCopySpec: () => void
  onDownloadSpec: () => void
  onResetAll: () => void
}) {
  const activeSpec = ELEMENT_SPECS.find((item) => item.id === selectedElement) ?? ELEMENT_SPECS[0]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={onTogglePicker}
          className={cn(
            "h-10 rounded-md px-4 text-sm font-medium",
            pickerArmed
              ? "bg-[var(--scheme)] text-[var(--scheme-fg)] hover:bg-[var(--scheme-hover)]"
              : "border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--hover)]",
          )}
        >
          <Crosshair className="size-4" />
          {pickerArmed ? "Element Selector Active" : "Dynamic Element Selector"}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={onToggleDrawer}
          className="h-10 rounded-md border-[var(--line)] bg-[var(--surface-2)] px-3.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
        >
          <Palette className="size-4 text-[var(--scheme)]" />
          {drawerOpen ? "Hide Palette Window" : `Palette Window (${activeSpec.label})`}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
          <SlidersHorizontal className="size-3.5 text-[var(--ink-soft)]" />
          <span className="text-xs font-medium text-[var(--ink)]">Edit Labels & Data</span>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              role="switch"
              aria-label="Edit Labels and Data"
              checked={editContentMode}
              onChange={onToggleEditContentMode}
              className="peer sr-only"
            />
            <span
              className={cn(
                "h-5 w-9 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--scheme)]",
                editContentMode ? "bg-[var(--scheme)]" : "bg-[var(--line-strong)]",
              )}
            />
            <span
              className={cn(
                "absolute left-0.5 top-0.5 size-4 rounded-full bg-white transition-transform",
                editContentMode && "translate-x-4",
              )}
            />
          </span>
        </label>

        <Button
          type="button"
          variant="outline"
          onClick={onDownloadSpec}
          className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
        >
          <Download className="size-3.5 text-[var(--scheme)]" />
          Download AI Palette File
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={onCopySpec}
          className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
        >
          {copiedSpec ? <Check className="size-3.5 text-[var(--scheme)]" /> : <Copy className="size-3.5" />}
          {copiedSpec ? "Copied AI Spec" : "Copy AI Spec"}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={onResetAll}
          className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--hover)]"
        >
          <RotateCcw className="size-3.5" />
          Reset All
        </Button>
      </div>
    </div>
  )
}

function clampPosition(x: number, y: number, width: number, height: number) {
  if (typeof window === "undefined") return { x, y }
  const maxX = Math.max(8, window.innerWidth - width - 8)
  const maxY = Math.max(72, window.innerHeight - Math.min(height, 180) - 8)
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(72, Math.min(maxY, y)),
  }
}

export function FloatingPaletteWindow({
  open,
  activeTab,
  onTabChange,
  onClose,
  pickerArmed,
  onTogglePicker,
  selectedElement,
  onSelectElement,
  elementOverride,
  onUpdateElementColor,
  onResetElement,
  onResetAllElements,
  hasAnyElementOverride,
  tokens,
  resolvedVars,
  activeMode,
  copiedKey,
  onTokenChange,
  onTokenReset,
  onCopy,
  toneColors,
  toneTextColors,
  onToneChange,
  onToneTextChange,
  onToneReset,
  statusBadges,
  onStatusBadgeChange,
  onStatusBadgeReset,
  sharpBadge,
  onSharpBadgeChange,
  onSharpBadgeReset,
  copiedSpec,
  onCopySpec,
  onDownloadSpec,
  onResetAll,
}: {
  open: boolean
  activeTab: PaletteDrawerTab
  onTabChange: (tab: PaletteDrawerTab) => void
  onClose: () => void
  pickerArmed: boolean
  onTogglePicker: () => void
  selectedElement: ElementId
  onSelectElement: (id: ElementId) => void
  elementOverride: ElementColorOverride
  onUpdateElementColor: (id: ElementId, channel: keyof ElementColorOverride, value: string) => void
  onResetElement: (id: ElementId) => void
  onResetAllElements: () => void
  hasAnyElementOverride: boolean
  tokens: Record<string, string>
  resolvedVars: Record<string, string>
  activeMode: PaletteMode
  copiedKey: string | null
  onTokenChange: (token: string, nextValue: string) => void
  onTokenReset: (token: string) => void
  onCopy: (key: string, value: string) => void
  toneColors: Record<string, string>
  toneTextColors: Record<string, string>
  onToneChange: (id: string, next: string) => void
  onToneTextChange: (id: string, next: string) => void
  onToneReset: (id: string) => void
  statusBadges: Record<string, BadgeColorPair>
  onStatusBadgeChange: (id: string, channel: keyof BadgeColorPair, next: string) => void
  onStatusBadgeReset: (id: string) => void
  sharpBadge: BadgeColorPair
  onSharpBadgeChange: (channel: keyof BadgeColorPair, next: string) => void
  onSharpBadgeReset: () => void
  copiedSpec: boolean
  onCopySpec: () => void
  onDownloadSpec: () => void
  onResetAll: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 24, y: 84 }
    const width = Math.min(448, window.innerWidth - 32)
    return { x: Math.max(16, window.innerWidth - width - 20), y: 84 }
  })
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!open) return
    const handleResize = () => {
      const el = panelRef.current
      const width = el?.offsetWidth ?? Math.min(448, window.innerWidth - 32)
      const height = el?.offsetHeight ?? 520
      setPos((current) => clampPosition(current.x, current.y, width, height))
    }
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [open])

  if (!open || typeof document === "undefined") return null

  const spec = ELEMENT_SPECS.find((item) => item.id === selectedElement) ?? ELEMENT_SPECS[0]
  const hasOverride = Boolean(
    elementOverride.bg || elementOverride.text || elementOverride.border || elementOverride.accent,
  )

  const surfacesGroup = SWATCH_GROUPS[0]
  const textGroup = SWATCH_GROUPS[1]
  const accentGroup = SWATCH_GROUPS[2]
  const chartsGroup = SWATCH_GROUPS[3]

  const previewBg = elementOverride.bg || tokens["--surface"]
  const previewText = elementOverride.text || tokens["--ink"]
  const previewBorder = elementOverride.border || tokens["--line"]
  const previewAccent = elementOverride.accent || tokens["--scheme"]

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return
    const target = event.target as HTMLElement | null
    if (target?.closest("button, input, select, a")) return
    event.preventDefault()

    const startMouseX = event.clientX
    const startMouseY = event.clientY
    const startX = pos.x
    const startY = pos.y
    const width = panelRef.current?.offsetWidth ?? 448
    const height = panelRef.current?.offsetHeight ?? 520
    setDragging(true)

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startMouseX
      const dy = moveEvent.clientY - startMouseY
      setPos(clampPosition(startX + dx, startY + dy, width, height))
    }

    const onUp = () => {
      setDragging(false)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  return createPortal(
    <aside
      ref={panelRef}
      data-paletter-root
      data-paletter-mode={activeMode}
      aria-label="Floating Colour Palette Editor"
      style={{
        ...(resolvedVars as CSSProperties),
        position: "fixed",
        left: pos.x,
        top: pos.y,
        zIndex: 55,
      }}
      className={cn(
        "flex max-h-[calc(100vh-6rem)] w-[min(28rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)]",
        dragging && "select-none",
      )}
    >
      {/* Draggable Header with Element Selector button */}
      <div
        onPointerDown={startDrag}
        className={cn(
          "flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 select-none",
          dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <GripHorizontal className="size-4 shrink-0 text-[var(--ink-soft)]" />
            <Palette className="size-4 shrink-0 text-[var(--scheme)]" />
            <span className="truncate text-sm font-medium text-[var(--ink)]">{spec.label}</span>
          </div>
          <p className="mt-0.5 truncate text-[10px] text-[var(--ink-soft)]">
            Drag to move · edits all {spec.label.toLowerCase()} on this tab
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onTogglePicker}
            title="Toggle Element Selector"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
              pickerArmed
                ? "border-[var(--scheme)] bg-[var(--scheme)] text-[var(--scheme-fg)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]",
            )}
          >
            <Crosshair className="size-3.5" />
            {pickerArmed ? "Picking" : "Selector"}
          </button>

          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onClose}
            aria-label="Close floating palette window"
            className="grid size-8 shrink-0 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Live Palette & Selected Element Preview Strip */}
      <div className="space-y-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">
            Live Palette Preview
          </span>
          <div className="flex items-center gap-1">
            {[
              { label: "Canvas", color: tokens["--canvas"] },
              { label: "Surface", color: tokens["--surface"] },
              { label: "Scheme", color: tokens["--scheme"] },
              { label: "Chart 2", color: tokens["--chart-2"] },
              { label: "Up", color: tokens["--money-up"] },
              { label: "Down", color: tokens["--money-down"] },
            ].map((dot) => (
              <span
                key={dot.label}
                title={`${dot.label}: ${dot.color}`}
                className="size-4 rounded-sm border border-[var(--line-strong)]"
                style={{ backgroundColor: dot.color }}
              />
            ))}
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
          style={{
            backgroundColor: previewBg,
            color: previewText,
            borderColor: previewBorder,
          }}
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-medium" style={{ color: previewText }}>
              {spec.label} Preview
            </p>
            <p className="truncate font-mono text-[10px] opacity-75" style={{ color: previewText }}>
              bg {previewBg} · accent {previewAccent}
            </p>
          </div>
          <span
            className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium text-white"
            style={{ backgroundColor: previewAccent }}
          >
            Sample
          </span>
        </div>

        {/* Drawer Section Tabs */}
        <div className="flex flex-wrap gap-1 pt-0.5">
          {DRAWER_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={cn(
                "h-7 rounded-md px-2.5 text-xs font-medium transition-colors",
                activeTab === item.id
                  ? "bg-[var(--scheme)] text-[var(--scheme-fg)]"
                  : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="custom-scroll flex-1 space-y-3 overflow-y-auto p-4">
        {activeTab === "element" ? (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Target Element Type</span>
              <select
                aria-label="Target element to colorize"
                value={selectedElement}
                onChange={(event) => onSelectElement(event.target.value as ElementId)}
                className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--ink)] focus:outline-2 focus:outline-[var(--scheme)]"
              >
                {ELEMENT_SPECS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {spec.supports.bg ? (
                <ColorPickerField
                  compact
                  label={spec.supports.bg}
                  value={elementOverride.bg ?? ""}
                  fallbackHex={tokens["--surface"]}
                  placeholder="Inherit"
                  ariaLabel={`${spec.label} ${spec.supports.bg}`}
                  onChange={(next) => onUpdateElementColor(spec.id, "bg", next)}
                  onReset={() => onUpdateElementColor(spec.id, "bg", "")}
                />
              ) : null}
              {spec.supports.text ? (
                <ColorPickerField
                  compact
                  label={spec.supports.text}
                  value={elementOverride.text ?? ""}
                  fallbackHex={tokens["--ink"]}
                  placeholder="Inherit"
                  ariaLabel={`${spec.label} ${spec.supports.text}`}
                  onChange={(next) => onUpdateElementColor(spec.id, "text", next)}
                  onReset={() => onUpdateElementColor(spec.id, "text", "")}
                />
              ) : null}
              {spec.supports.border ? (
                <ColorPickerField
                  compact
                  label={spec.supports.border}
                  value={elementOverride.border ?? ""}
                  fallbackHex={tokens["--line"]}
                  placeholder="Inherit"
                  ariaLabel={`${spec.label} ${spec.supports.border}`}
                  onChange={(next) => onUpdateElementColor(spec.id, "border", next)}
                  onReset={() => onUpdateElementColor(spec.id, "border", "")}
                />
              ) : null}
              {spec.supports.accent ? (
                <ColorPickerField
                  compact
                  label={spec.supports.accent}
                  value={elementOverride.accent ?? ""}
                  fallbackHex={tokens["--scheme"]}
                  placeholder="Inherit"
                  ariaLabel={`${spec.label} ${spec.supports.accent}`}
                  onChange={(next) => onUpdateElementColor(spec.id, "accent", next)}
                  onReset={() => onUpdateElementColor(spec.id, "accent", "")}
                />
              ) : null}
            </div>

            {hasOverride || hasAnyElementOverride ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                {hasOverride ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onResetElement(spec.id)}
                    className="h-8 rounded-md border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    <RotateCcw className="size-3" />
                    Reset {spec.label}
                  </Button>
                ) : null}
                {hasAnyElementOverride ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onResetAllElements}
                    className="h-8 rounded-md border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--ink)]"
                  >
                    Clear All Element Overrides
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab === "surfaces" ? (
          <div className="space-y-2">
            {surfacesGroup.items.map((item) => (
              <DrawerTokenRow
                key={item.token}
                item={item}
                value={tokens[item.token] ?? item.defaultHex}
                copiedKey={copiedKey}
                onChange={onTokenChange}
                onReset={onTokenReset}
                onCopy={onCopy}
              />
            ))}
          </div>
        ) : null}

        {activeTab === "text" ? (
          <div className="space-y-2">
            {[...textGroup.items, ...accentGroup.items].map((item) => (
              <DrawerTokenRow
                key={item.token}
                item={item}
                value={tokens[item.token] ?? item.defaultHex}
                copiedKey={copiedKey}
                onChange={onTokenChange}
                onReset={onTokenReset}
                onCopy={onCopy}
              />
            ))}
          </div>
        ) : null}

        {activeTab === "charts" ? (
          <div className="space-y-2">
            {chartsGroup.items.map((item) => (
              <DrawerTokenRow
                key={item.token}
                item={item}
                value={tokens[item.token] ?? item.defaultHex}
                copiedKey={copiedKey}
                onChange={onTokenChange}
                onReset={onTokenReset}
                onCopy={onCopy}
              />
            ))}
          </div>
        ) : null}

        {activeTab === "badges" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">
                Operational Status Badges
              </p>
              {STATUS_BADGE_SPECS.map((badgeSpec) => {
                const defaultText = activeMode === "light" ? badgeSpec.defaultLightText : badgeSpec.defaultDarkText
                const pair = statusBadges[badgeSpec.id] ?? { color: badgeSpec.defaultColor, text: defaultText }
                return (
                  <BadgePairEditorRow
                    key={badgeSpec.id}
                    label={badgeSpec.label}
                    color={pair.color}
                    text={pair.text}
                    defaultColor={badgeSpec.defaultColor}
                    defaultText={defaultText}
                    onChangeColor={(next) => onStatusBadgeChange(badgeSpec.id, "color", next)}
                    onChangeText={(next) => onStatusBadgeChange(badgeSpec.id, "text", next)}
                    onReset={() => onStatusBadgeReset(badgeSpec.id)}
                  />
                )
              })}
            </div>

            <div className="space-y-2 border-t border-[var(--line)] pt-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">
                Tags & Semantic Tones
              </p>
              <BadgePairEditorRow
                label="sharp-badge"
                color={sharpBadge.color}
                text={sharpBadge.text}
                defaultColor="#5e6ad2"
                defaultText="#5e6ad2"
                onChangeColor={(next) => onSharpBadgeChange("color", next)}
                onChangeText={(next) => onSharpBadgeChange("text", next)}
                onReset={onSharpBadgeReset}
              />

              {TONE_SPECS.map((tone) => {
                const defaultText = activeMode === "light" ? tone.defaultLightText : tone.defaultDarkText
                const color = toneColors[tone.id] ?? tone.defaultHex
                const text = toneTextColors[tone.id] ?? defaultText
                return (
                  <BadgePairEditorRow
                    key={tone.id}
                    label={tone.label}
                    color={color}
                    text={text}
                    defaultColor={tone.defaultHex}
                    defaultText={defaultText}
                    onChangeColor={(next) => onToneChange(tone.id, next)}
                    onChangeText={(next) => onToneTextChange(tone.id, next)}
                    onReset={() => onToneReset(tone.id)}
                  />
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDownloadSpec}
            className="h-8 rounded-md border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] hover:bg-[var(--hover)]"
          >
            <Download className="size-3 text-[var(--scheme)]" />
            Download Spec
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCopySpec}
            className="h-8 rounded-md border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] hover:bg-[var(--hover)]"
          >
            {copiedSpec ? <Check className="size-3 text-[var(--scheme)]" /> : <Copy className="size-3" />}
            {copiedSpec ? "Copied" : "Copy"}
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onResetAll}
          className="h-8 rounded-md border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] hover:bg-[var(--hover)]"
        >
          <RotateCcw className="size-3" />
          Reset
        </Button>
      </div>
    </aside>,
    document.body,
  )
}

export function SelectableBlock({
  id,
  label,
  pickerArmed,
  selectedId,
  override,
  onSelect,
  className,
  children,
}: {
  id: ElementId
  label: string
  pickerArmed: boolean
  selectedId: ElementId
  override?: ElementColorOverride
  onSelect: (id: ElementId) => void
  className?: string
  children: ReactNode
}) {
  const isSelected = selectedId === id
  const scopeStyle = buildElementScopeStyle(override)

  return (
    <div
      data-element-id={id}
      style={scopeStyle}
      onClickCapture={(event) => {
        if (!pickerArmed) return
        event.preventDefault()
        event.stopPropagation()
        onSelect(id)
      }}
      className={cn(
        "group/sel relative rounded-xl transition-all",
        pickerArmed &&
          "cursor-crosshair hover:outline-2 hover:outline-dashed hover:outline-[var(--scheme)] hover:outline-offset-2",
        isSelected && "outline-2 outline-solid outline-[var(--scheme)] outline-offset-2",
        className,
      )}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onSelect(id)
        }}
        title={`Edit ${label} colours`}
        className={cn(
          "absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-opacity",
          isSelected
            ? "bg-[var(--scheme)] text-[var(--scheme-fg)] opacity-100"
            : pickerArmed
              ? "border border-[var(--line)] bg-[var(--surface-3)] text-[var(--ink)] opacity-100"
              : "border border-[var(--line)] bg-[var(--surface-3)] text-[var(--ink-muted)] opacity-0 group-hover/sel:opacity-100 hover:text-[var(--ink)]",
        )}
      >
        <Palette className="size-2.5" />
        {label}
      </button>
      {children}
    </div>
  )
}
