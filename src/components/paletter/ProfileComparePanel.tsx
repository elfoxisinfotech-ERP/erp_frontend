import { useState, type CSSProperties } from "react"
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from "recharts"
import { ArrowLeftRight, Check, Moon, Plus, Sun, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import {
  buildTokenVars,
  DEFAULT_TONE_MAP,
  type ChartSeriesPoint,
  type PaletteMode,
  type PaletteProfile,
} from "./paletterTokens"

const PREVIEW_BAR_DATA = [
  { name: "Pending", value: 14, key: "--chart-1" },
  { name: "Running", value: 28, key: "--chart-2" },
  { name: "Done", value: 42, key: "--chart-4" },
  { name: "Cost", value: 19, key: "--chart-5" },
]

function ProfilePreviewCard({
  slotLabel,
  profile,
  chartData,
  isActive,
  onApply,
}: {
  slotLabel: string
  profile: PaletteProfile
  chartData: ChartSeriesPoint[]
  isActive: boolean
  onApply: (profile: PaletteProfile) => void
}) {
  const vars = buildTokenVars(profile.tokens)
  const isLight = profile.mode === "light"
  const toneColors = { ...DEFAULT_TONE_MAP, ...profile.toneColors }
  const latest = chartData[chartData.length - 1]
  const barSeries = latest
    ? [
        { name: "Pending", value: latest.pending, fill: profile.tokens["--chart-1"] || "#5e6ad2" },
        { name: "Running", value: latest.running, fill: profile.tokens["--chart-2"] || "#828fff" },
        { name: "Done", value: latest.done, fill: profile.tokens["--chart-4"] || "#05b169" },
      ]
    : PREVIEW_BAR_DATA.map((d) => ({ name: d.name, value: d.value, fill: profile.tokens[d.key] || "#5e6ad2" }))

  const toneText = (hex: string) => (isLight ? hex : "#ffffff")

  return (
    <div
      data-paletter-mode={profile.mode}
      style={{
        ...(vars as CSSProperties),
        backgroundColor: "var(--canvas)",
        color: "var(--ink)",
        borderColor: "var(--line)",
      }}
      className="rounded-xl border p-4 space-y-4 transition-colors"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--line)" }}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
              style={{ backgroundColor: "var(--scheme-soft)", color: "var(--scheme)" }}
            >
              {slotLabel}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium"
              style={{ borderColor: "var(--line)", backgroundColor: "var(--surface)", color: "var(--ink-muted)" }}
            >
              {isLight ? <Sun className="size-3" /> : <Moon className="size-3" />}
              {isLight ? "Light" : "Dark"}
            </span>
          </div>
          <h3 className="mt-1.5 truncate text-sm font-medium" style={{ color: "var(--ink)" }}>
            {profile.name}
          </h3>
          <p className="truncate text-xs" style={{ color: "var(--ink-soft)" }}>
            {profile.subtitle}
          </p>
        </div>

        <Button
          type="button"
          onClick={() => onApply(profile)}
          style={{
            backgroundColor: isActive ? "var(--surface-2)" : "var(--scheme)",
            color: isActive ? "var(--ink)" : "#ffffff",
            borderColor: "var(--line)",
          }}
          className="h-9 rounded-md border px-3 text-xs font-medium"
        >
          {isActive ? (
            <>
              <Check className="size-3.5" style={{ color: "var(--scheme)" }} />
              Active in Editor
            </>
          ) : (
            "Load into Editor"
          )}
        </Button>
      </div>

      {/* Swatches strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { label: "Canvas", hex: profile.tokens["--canvas"] },
          { label: "Surface", hex: profile.tokens["--surface"] },
          { label: "Scheme", hex: profile.tokens["--scheme"] },
          { label: "Chart 2", hex: profile.tokens["--chart-2"] },
          { label: "Up", hex: profile.tokens["--money-up"] },
          { label: "Ink", hex: profile.tokens["--ink"] },
        ].map((dot) => (
          <span
            key={dot.label}
            className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-mono"
            style={{ borderColor: "var(--line)", backgroundColor: "var(--surface)", color: "var(--ink-muted)" }}
          >
            <span
              className="size-3 rounded-xs border"
              style={{ backgroundColor: dot.hex, borderColor: "var(--line-strong)" }}
            />
            {dot.label}
          </span>
        ))}
      </div>

      {/* Mini KPI row */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className="rounded-lg border p-3"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
        >
          <p className="text-[10px] font-medium uppercase tracking-[0.4px]" style={{ color: "var(--ink-soft)" }}>
            Revenue
          </p>
          <div className="mt-2">
            <span
              className="money-figure text-base"
              style={{ border: isLight ? "1px solid var(--line)" : undefined }}
            >
              ₹4,82,500
            </span>
          </div>
          <p className="money-up mt-1.5 text-[11px] font-medium">▲ +12.4%</p>
        </div>

        <div
          className="rounded-lg border p-3"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
        >
          <p className="text-[10px] font-medium uppercase tracking-[0.4px]" style={{ color: "var(--ink-soft)" }}>
            Active Jobs
          </p>
          <p className="mt-2 text-xl font-medium tracking-tight" style={{ color: "var(--ink)" }}>
            28
          </p>
          <p className="mt-1.5 text-[11px]" style={{ color: "var(--ink-soft)" }}>
            4 lines running
          </p>
        </div>
      </div>

      {/* Mini Sort / Select / Toggle bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-1.5">
          <span
            className="rounded-md px-2 py-1 text-xs font-medium"
            style={{ backgroundColor: "var(--scheme-soft)", color: "var(--scheme)" }}
          >
            Newest
          </span>
          <span className="px-2 py-1 text-xs font-medium" style={{ color: "var(--ink-soft)" }}>
            Amount
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="rounded-md border px-2 py-1 text-xs"
            style={{ backgroundColor: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            Extrusion ▾
          </span>
          <span
            className="relative inline-flex h-5 w-9 items-center rounded-full"
            style={{ backgroundColor: "var(--scheme)" }}
          >
            <span className="ml-4.5 size-4 rounded-full bg-white" />
          </span>
        </div>
      </div>

      {/* Mini Bar Chart */}
      <div
        className="rounded-lg border p-3"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
      >
        <p className="mb-2 text-xs font-medium" style={{ color: "var(--ink)" }}>
          Stage Distribution
        </p>
        <div className="h-32 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={1}>
            <BarChart data={barSeries} margin={{ top: 4, right: 4, left: -26, bottom: 0 }}>
              <XAxis dataKey="name" stroke={profile.tokens["--ink-soft"]} fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke={profile.tokens["--ink-soft"]} fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {barSeries.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Mini Table */}
      <div
        className="overflow-hidden rounded-lg border"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
      >
        <div
          className="grid grid-cols-3 border-b px-3 py-2 text-[10px] font-medium uppercase tracking-wider"
          style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)", color: "var(--ink-soft)" }}
        >
          <span>Order</span>
          <span>Status</span>
          <span className="text-right">Total</span>
        </div>
        {[
          { order: "ORD-2041", status: "Running", toneHex: toneColors.amber, total: "₹1,84,500" },
          { order: "ORD-2040", status: "Done", toneHex: toneColors.emerald, total: "₹96,200" },
        ].map((row) => (
          <div
            key={row.order}
            className="grid grid-cols-3 items-center border-b px-3 py-2 text-xs last:border-b-0"
            style={{ borderColor: "var(--line)" }}
          >
            <span className="font-mono font-medium" style={{ color: "var(--ink)" }}>
              {row.order}
            </span>
            <span>
              <span
                className="inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: `color-mix(in srgb, ${row.toneHex} 16%, transparent)`,
                  borderColor: row.toneHex,
                  color: toneText(row.toneHex),
                }}
              >
                {row.status}
              </span>
            </span>
            <span className="text-right">
              <span
                className="money-figure text-[11px]"
                style={{ border: isLight ? "1px solid var(--line)" : undefined }}
              >
                {row.total}
              </span>
            </span>
          </div>
        ))}
      </div>

      {/* Mini Buttons & Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-white"
            style={{ backgroundColor: "var(--scheme)" }}
          >
            Primary CTA
          </span>
          <span
            className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            Secondary
          </span>
        </div>
        <span
          className="rounded-md border-l-2 px-2.5 py-1 text-[11px]"
          style={{
            backgroundColor: "var(--surface-2)",
            borderLeftColor: "var(--scheme)",
            color: "var(--ink-muted)",
          }}
        >
          Sync Ready
        </span>
      </div>
    </div>
  )
}

export function ProfileComparePanel({
  profiles,
  activeProfileId,
  currentDraftProfile,
  chartData,
  compareOpen,
  onToggleCompare,
  compareAId,
  compareBId,
  onChangeCompareA,
  onChangeCompareB,
  onSelectProfile,
  onSaveCurrentProfile,
  onDeleteCustomProfile,
}: {
  profiles: PaletteProfile[]
  activeProfileId: string
  currentDraftProfile: PaletteProfile
  chartData: ChartSeriesPoint[]
  compareOpen: boolean
  onToggleCompare: () => void
  compareAId: string
  compareBId: string
  onChangeCompareA: (id: string) => void
  onChangeCompareB: (id: string) => void
  onSelectProfile: (profile: PaletteProfile) => void
  onSaveCurrentProfile: (name: string, mode: PaletteMode) => void
  onDeleteCustomProfile: (id: string) => void
}) {
  const [newName, setNewName] = useState("")
  const [newMode, setNewMode] = useState<PaletteMode>(currentDraftProfile.mode)

  const allCompareChoices: PaletteProfile[] = [currentDraftProfile, ...profiles]
  const profileA = allCompareChoices.find((p) => p.id === compareAId) ?? profiles[1] ?? profiles[0]
  const profileB = allCompareChoices.find((p) => p.id === compareBId) ?? profiles[2] ?? profiles[0]

  function handleSave() {
    const trimmed = newName.trim()
    if (!trimmed) return
    onSaveCurrentProfile(trimmed, newMode)
    setNewName("")
  }

  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-medium tracking-tight text-[var(--ink)]">
            Colour Palette Profiles & Side-by-Side Comparison
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Switch between the ERP default and Shrusti logo dark/light profiles, save custom variations, and compare any two profiles live.
          </p>
        </div>

        <Button
          type="button"
          onClick={onToggleCompare}
          className={cn(
            "h-10 rounded-md px-4 text-sm font-medium",
            compareOpen
              ? "bg-[var(--scheme)] text-white hover:bg-[var(--scheme-hover)]"
              : "border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--hover)]",
          )}
        >
          <ArrowLeftRight className="size-4" />
          {compareOpen ? "Hide Comparison" : "Compare Profiles Side-by-Side"}
        </Button>
      </div>

      {/* Profile Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {profiles.map((profile) => {
          const active = activeProfileId === profile.id
          return (
            <div
              key={profile.id}
              className={cn(
                "flex flex-col justify-between gap-3 rounded-lg border p-4 transition-colors",
                active
                  ? "border-[var(--scheme)] bg-[var(--scheme-soft)]"
                  : "border-[var(--line)] bg-[var(--surface-2)] hover:bg-[var(--hover)]",
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[var(--ink)]">{profile.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                        {profile.mode === "light" ? <Sun className="size-3" /> : <Moon className="size-3" />}
                        {profile.mode}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-soft)]">{profile.subtitle}</p>
                  </div>
                  {!profile.builtIn ? (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomProfile(profile.id)}
                      className="rounded-md p-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      aria-label={`Delete ${profile.name}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  {[
                    profile.tokens["--canvas"],
                    profile.tokens["--surface"],
                    profile.tokens["--scheme"],
                    profile.tokens["--chart-2"],
                    profile.tokens["--money-up"],
                    profile.tokens["--ink"],
                  ].map((hex, index) => (
                    <span
                      key={`${profile.id}-${index}`}
                      className="size-5 rounded-md border border-[var(--line-strong)]"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => onSelectProfile(profile)}
                  className={cn(
                    "h-9 flex-1 rounded-md text-xs font-medium",
                    active
                      ? "bg-[var(--scheme)] text-white hover:bg-[var(--scheme-hover)]"
                      : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--hover)]",
                  )}
                >
                  {active ? "Selected" : "Apply Profile"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onChangeCompareB(profile.id)
                    if (!compareOpen) onToggleCompare()
                  }}
                  className="h-9 rounded-md border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                >
                  Compare
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Save Current as Profile */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-4">
        <label className="flex min-w-52 flex-1 flex-col gap-1">
          <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
            Save Current Workbench as New Profile
          </span>
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Shrusti Warm Dark v2"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                handleSave()
              }
            }}
            className="h-10 rounded-md border-[var(--line)] bg-[var(--surface)] text-sm text-[var(--ink)]"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Mode</span>
          <select
            aria-label="New profile mode"
            value={newMode}
            onChange={(e) => setNewMode(e.target.value as PaletteMode)}
            className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
          >
            <option value="dark">Dark Mode</option>
            <option value="light">Light Mode</option>
          </select>
        </label>

        <Button
          type="button"
          onClick={handleSave}
          disabled={!newName.trim()}
          className="h-10 rounded-md bg-[var(--scheme)] px-4 text-sm font-medium text-white hover:bg-[var(--scheme-hover)]"
        >
          <Plus className="size-4" />
          Save Profile
        </Button>
      </div>

      {/* Side-by-Side Comparison View */}
      {compareOpen ? (
        <div className="space-y-4 border-t border-[var(--line)] pt-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Left Profile (A)</span>
              <select
                aria-label="Select left comparison profile"
                value={profileA.id}
                onChange={(e) => onChangeCompareA(e.target.value)}
                className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface-3)] px-3 text-sm text-[var(--ink)]"
              >
                {allCompareChoices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.name} ({choice.mode})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Right Profile (B)</span>
              <select
                aria-label="Select right comparison profile"
                value={profileB.id}
                onChange={(e) => onChangeCompareB(e.target.value)}
                className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface-3)] px-3 text-sm text-[var(--ink)]"
              >
                {allCompareChoices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.name} ({choice.mode})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <ProfilePreviewCard
              slotLabel="Profile A"
              profile={profileA}
              chartData={chartData}
              isActive={activeProfileId === profileA.id}
              onApply={onSelectProfile}
            />
            <ProfilePreviewCard
              slotLabel="Profile B"
              profile={profileB}
              chartData={chartData}
              isActive={activeProfileId === profileB.id}
              onApply={onSelectProfile}
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}
