import { useEffect, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Boxes, Loader2, Pencil, PlusCircle, Search } from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { FormBusy, PageLoading } from "@/components/PlantLoader"
import { Field, Notice, PageTitle } from "@/components/plant-ui"
import { TabWrite } from "@/components/TabWrite"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { canSeePrices } from "@/lib/access"
import { api, errorMessage, peek, type Page } from "@/lib/api"
import { useFormBusy } from "@/lib/busy"
import { useRefreshWhenShown } from "@/lib/visible"
import { cn } from "@/lib/utils"
import { MaterialUseDialog } from "@/pages/MaterialRecordPage"

type Named = { id: string; name: string }
type Category = Named & { parent_id?: string | null }

const FAMILIES = ["pharma", "pl", "circle", "bought parts"]

function familyOf(categories: Category[], id: string) {
  const names: string[] = []
  const seen = new Set<string>()
  let current = categories.find((row) => row.id === id)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    names.push(current.name.trim().toLowerCase())
    const parentId = current.parent_id
    current = parentId ? categories.find((row) => row.id === parentId) : undefined
  }
  return [...names].reverse().find((name) => FAMILIES.includes(name)) ?? ""
}

function kindFor(family: string) {
  return family === "pharma" || family === "pl" ? "sheet" : "other"
}

type FamilyFilter = "all" | "circle" | "pl" | "pharma" | "others"

const FAMILY_FILTERS: { id: FamilyFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "circle", label: "Circle" },
  { id: "pl", label: "PL" },
  { id: "pharma", label: "Pharma" },
  { id: "others", label: "Others" },
]

function bucketOf(categories: Category[], id: string | null): FamilyFilter {
  const family = familyOf(categories, id ?? "")
  if (family === "circle" || family === "pl" || family === "pharma") return family
  return "others"
}

function availableTone(status: string | null | undefined) {
  return (status ?? "").includes("low") ? "text-[#f47067]" : "text-[var(--ink)]"
}

function inUse(row: { held?: string | null; stock_status?: string | null }) {
  if (Number(row.held ?? 0) > 0) return true
  const status = row.stock_status ?? ""
  return status.includes("in_use") || status.includes("being_manufactured")
}

function parentCategory(categories: Category[], id: string | null) {
  const current = categories.find((row) => row.id === id)
  if (!current) return undefined
  if (!current.parent_id) return current
  return categories.find((row) => row.id === current.parent_id) ?? current
}

function childCategory(categories: Category[], id: string | null) {
  const current = categories.find((row) => row.id === id)
  if (!current?.parent_id) return undefined
  return current
}

function subsFor(categories: Category[], family: FamilyFilter) {
  return categories.filter((row) => {
    if (!row.parent_id) return false
    return family === "all" || bucketOf(categories, row.id) === family
  })
}
type Supplier = { id: string; supplier_company_name: string; supply_kind: string }
type Material = {
  id: string
  name: string
  kind: string
  stock_group?: string
  quantity: string
  alert_quantity: string
  available?: string | null
  held?: string | null
  stock_status?: string | null
  purchase_price?: string | null
  description: string | null
  measurement_unit_id: string
  category_id: string | null
  supplier_id: string | null
  thickness?: string | null
  grade?: string | null
  size?: string | null
  is_remnant?: boolean
  item_class?: string
  scrap_source?: string | null
  tax_handling_mode?: string | null
  parent_raw_material_id?: string | null
}

type StockTab = "RAW_MATERIAL" | "PART" | "SCRAP"

type LedgerEntry = {
  date: string
  source_type: string
  reference_no: string
  location_name: string
  qty_in: string
  qty_out: string
  notes: string | null
}

type MaterialLedger = {
  item: { id: string; name: string; item_class: string; category: string; unit: string }
  total_stock: string
  stock_by_location: { location_name: string; quantity: string }[]
  entries: LedgerEntry[]
  total_entries: number
}

const selectClass =
  "h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 shadow-xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"

const emptyForm = {
  name: "",
  kind: "sheet",
  stock_group: "core",
  quantity: "0",
  purchase_price: "0",
  alert_quantity: "0",
  measurement_unit_id: "",
  category_id: "",
  supplier_id: "",
  description: "",
  thickness: "",
  grade: "",
  size: "",
  scrap_source: "RAW_MATERIAL",
  tax_handling_mode: "GST_ONLY",
  parent_raw_material_id: "",
}

export function MaterialsPage() {
  const { user } = useAuth()
  const prices = canSeePrices(user?.role_name)
  const [rows, setRows] = useState<Material[]>(
    () => peek<Page<Material>>("/api/raw-materials/?page=1&page_size=100&q=&item_class=RAW_MATERIAL")?.items ?? [],
  )
  const [units, setUnits] = useState<Named[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [params, setParams] = useSearchParams()
  const stockTab: StockTab = params.get("class") === "PART" ? "PART" : params.get("class") === "SCRAP" || params.get("class") === "OTHER" ? "SCRAP" : "RAW_MATERIAL"
  const [scrapFilter, setScrapFilter] = useState<"all" | "RAW_MATERIAL" | "OPERATIONAL">("all")
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [query, setQuery] = useState("")
  const [family, setFamily] = useState<FamilyFilter>("all")
  const [subsOn, setSubsOn] = useState<string[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(
    () => peek<Page<Material>>("/api/raw-materials/?page=1&page_size=100&q=&item_class=RAW_MATERIAL") === undefined,
  )
  const [searching, setSearching] = useState(false)
  const { busy, guard } = useFormBusy()
  const [showCreate, setShowCreate] = useState(false)
  const [showBought, setShowBought] = useState(false)
  const [boughtName, setBoughtName] = useState("")
  const [editing, setEditing] = useState<Material | null>(null)
  const [useId, setUseId] = useState<string | null>(null)
  const [ledgerId, setLedgerId] = useState<string | null>(null)
  const [adjustQty, setAdjustQty] = useState("")
  const [adjustReason, setAdjustReason] = useState("")
  const [form, setForm] = useState(emptyForm)
  const [parents, setParents] = useState<Named[]>([])

  async function load(search = query, asFilter = false, itemClass = stockTab) {
    if (asFilter) setSearching(true)
    try {
    const [materials, unitPage, categoryPage, supplierPage, parentPage] = await Promise.all([
      api<Page<Material>>(`/api/raw-materials/?page=1&page_size=100&q=${encodeURIComponent(search)}&item_class=${itemClass}`),
      api<Page<Named>>("/api/measurement-units?page=1&page_size=100"),
      api<Page<Category>>("/api/raw-materials/categories?page=1&page_size=100"),
      api<Page<Supplier>>("/api/suppliers?page=1&page_size=100"),
      itemClass === "SCRAP"
        ? api<Page<Material>>("/api/raw-materials/?page=1&page_size=500&brief=true&item_class=RAW_MATERIAL")
        : Promise.resolve({ items: [] as Material[] }),
    ])
    setRows(materials.items)
    setParents(parentPage.items.map((item) => ({ id: item.id, name: item.name })))
    setUnits(unitPage.items)
    setCategories(categoryPage.items)
    setSuppliers(supplierPage.items.filter((item) => item.supply_kind !== "products"))
    setForm((current) => ({
      ...current,
      measurement_unit_id: current.measurement_unit_id || unitPage.items[0]?.id || "",
      category_id: current.category_id || categoryPage.items[0]?.id || "",
    }))
    } finally {
      setLoading(false)
      setSearching(false)
    }
  }

  useEffect(() => {
    void load("", false, stockTab).catch((caught) => setError(errorMessage(caught)))
  }, [stockTab])
  useRefreshWhenShown("/materials", () => load(), (caught) => setError(errorMessage(caught)))

  function payload() {
    const family = familyOf(categories, form.category_id)
    const metal = family === "pharma" || family === "pl" || family === "circle"
    return {
      name: form.name,
      kind: kindFor(family),
      stock_group: form.stock_group,
      quantity: form.quantity,
      alert_quantity: form.alert_quantity,
      measurement_unit_id: form.measurement_unit_id,
      supplier_id: form.supplier_id || null,
      price: form.purchase_price,
      purchase_price: form.purchase_price,
      description: form.description || null,
      thickness: metal ? form.thickness || null : null,
      grade: family === "pl" ? form.grade || null : null,
      size: metal || stockTab === "PART" ? form.size || null : null,
      item_class: stockTab,
      scrap_source: stockTab === "SCRAP" ? form.scrap_source : null,
      tax_handling_mode: stockTab === "SCRAP" ? form.tax_handling_mode : null,
      parent_raw_material_id: stockTab === "SCRAP" && form.parent_raw_material_id ? form.parent_raw_material_id : null,
      category_id: stockTab === "SCRAP" ? form.category_id || null : form.category_id,
    }
  }

  async function addCategory(name: string, parentId: string | null) {
    const created = await api<Category>("/api/raw-materials/categories", {
      method: "POST",
      body: JSON.stringify({ name, parent_id: parentId }),
    })
    setCategories((current) => [...current, created].sort((left, right) => left.name.localeCompare(right.name)))
    setForm((current) => ({ ...current, category_id: created.id }))
  }

  async function addBoughtPart(name: string) {
    await api("/api/raw-materials/bought-parts", { method: "POST", body: JSON.stringify({ name }) })
    setParams({ class: "PART" })
    void load("", false, "PART").catch((caught) => setError(errorMessage(caught)))
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setError("")
    await guard(async () => {
      setShowCreate(false)
      try {
        await api("/api/raw-materials/", { method: "POST", body: JSON.stringify(payload()) })
        setForm((current) => ({ ...current, name: "", description: "", quantity: "0" }))
        void load().catch((caught) => setError(errorMessage(caught)))
      } catch (caught) {
        setShowCreate(true)
        setError(errorMessage(caught))
      }
    })
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    setError("")
    await guard(async () => {
      setEditing(null)
      try {
        const { quantity: _quantity, ...rest } = payload()
        await api(`/api/raw-materials/${editing.id}`, { method: "PATCH", body: JSON.stringify(rest) })
        if (adjustQty.trim() && Number(adjustQty) !== 0) {
          await api("/api/inventory/adjustments", {
            method: "POST",
            body: JSON.stringify({
              raw_material_id: editing.id,
              quantity_delta: adjustQty,
              reason: adjustReason.trim(),
            }),
          })
        }
        setAdjustQty("")
        setAdjustReason("")
        void load().catch((caught) => setError(errorMessage(caught)))
      } catch (caught) {
        setError(errorMessage(caught))
      }
    })
  }

  function openEdit(row: Material) {
    setForm({
      name: row.name,
      kind: row.kind,
      stock_group: row.stock_group || "core",
      quantity: row.quantity,
      purchase_price: row.purchase_price ?? "0",
      alert_quantity: row.alert_quantity ?? "0",
      measurement_unit_id: row.measurement_unit_id,
      category_id: row.category_id ?? "",
      supplier_id: row.supplier_id ?? "",
      description: row.description ?? "",
      thickness: row.thickness ?? "",
      grade: row.grade ?? "",
      size: row.size ?? "",
      scrap_source: row.scrap_source ?? "RAW_MATERIAL",
      tax_handling_mode: row.tax_handling_mode ?? "GST_ONLY",
      parent_raw_material_id: row.parent_raw_material_id ?? "",
    })
    setEditing(row)
  }

  const kindColors: Record<string, string> = {
    sheet: "tone tone-emerald",
    polish: "tone tone-blue",
    color: "tone tone-violet",
    other: "tone tone-slate",
  }

  const supplierName = (id: string | null) =>
    suppliers.find((item) => item.id === id)?.supplier_company_name ?? "None"
  const pool = rows
  const subChoices = stockTab === "RAW_MATERIAL" ? subsFor(categories, family).filter((item) => pool.some((row) => row.category_id === item.id)) : []
  const stockRows = pool.filter((row) => {
    if (stockTab === "SCRAP" && scrapFilter !== "all" && row.scrap_source !== scrapFilter) return false
    if (stockTab !== "RAW_MATERIAL") return true
    if (family !== "all" && bucketOf(categories, row.category_id) !== family) return false
    if (subsOn.length > 0 && !subsOn.includes(row.category_id ?? "")) return false
    return true
  })
  const addLabel = stockTab === "PART" ? "Add Part" : stockTab === "SCRAP" ? "Add Scrap" : "Add Raw Material"
  const emptyCopy =
    stockTab === "PART"
      ? "No parts recorded yet. Add a part to start this list."
      : stockTab === "SCRAP"
        ? "No scrap items recorded yet. Add scrap here or from Purchase."
        : "No raw materials match the query."

  function pickFamily(next: FamilyFilter) {
    setFamily(next)
    setSubsOn([])
  }

  function toggleSub(id: string) {
    setSubsOn((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Raw Materials & Stock"
        hint="Circle blanks, PL offcuts, Pharma sheets, parts, and other stock."
        icon={Boxes}
        badge={`${rows.length} Materials`}
        action={
            <div className="flex flex-wrap gap-2">
            {stockTab === "PART" ? (
            <TabWrite tab="materials">
            <Dialog open={showBought} onOpenChange={setShowBought}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" className="rounded-xl border-gray-200 bg-white font-semibold text-gray-700">
                  Add bought part
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md border-gray-200 bg-white">
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-gray-900">Bought part</DialogTitle>
                </DialogHeader>
                <form
                  className="grid gap-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void guard(async () => {
                      try {
                        await addBoughtPart(boughtName.trim())
                        setBoughtName("")
                        setShowBought(false)
                      } catch (caught) {
                        setError(errorMessage(caught))
                      }
                    })
                  }}
                >
                  <Field label="Name" required>
                    <Input value={boughtName} required placeholder="Sticker, plate cover" onChange={(event) => setBoughtName(event.target.value)} />
                  </Field>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setShowBought(false)}>Cancel</Button>
                    <TabWrite tab="materials">
                    <Button type="submit" disabled={busy || !boughtName.trim()}>Save</Button>
                    </TabWrite>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            </TabWrite>
            ) : null}
            <TabWrite tab="materials">
            <Dialog open={showCreate} onOpenChange={setShowCreate}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  className="rounded-xl bg-green-600 font-semibold text-white shadow-sm shadow-green-600/20 hover:bg-green-700 transition-all"
                >
                  <PlusCircle className="mr-1.5 size-4" />
                  {addLabel}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl border-gray-200 bg-white">
                <FormBusy show={busy} />
                <DialogHeader>
                  <div className="flex items-center gap-2.5">
                    <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                      <Boxes className="size-5" />
                    </div>
                    <DialogTitle className="text-lg font-bold text-gray-900">Register Raw Material Item</DialogTitle>
                  </div>
                </DialogHeader>
                <MaterialForm
                  key="create"
                  stockTab={stockTab}
                  form={form}
                  setForm={setForm}
                  units={units}
                  categories={categories}
                  suppliers={suppliers}
                  parents={parents}
                  prices={prices}
                  submitLabel="Save Material to Inventory"
                  onSubmit={create}
                  onCancel={() => setShowCreate(false)}
                  busy={busy}
                  onCreateCategory={addCategory}
                />
              </DialogContent>
            </Dialog>
            </TabWrite>
            </div>
        }
      />

      {stockTab === "SCRAP" ? (
        <div className="flex flex-wrap gap-2">
          {([
            ["all", "All scrap"],
            ["RAW_MATERIAL", "Raw Material Scrap"],
            ["OPERATIONAL", "Operational Scrap"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cn(
                "h-10 rounded-md px-3 text-sm font-medium",
                scrapFilter === id ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]",
              )}
              onClick={() => setScrapFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {stockTab === "RAW_MATERIAL" ? (
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-fit flex-wrap gap-2">
          {FAMILY_FILTERS.map((item) => {
            const count = item.id === "all" ? pool.length : pool.filter((row) => bucketOf(categories, row.category_id) === item.id).length
            const on = family === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={cn(
                  "h-10 rounded-md px-3 text-sm font-medium",
                  on ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]",
                )}
                onClick={() => pickFamily(item.id)}
              >
                {item.label} ({count})
              </button>
            )
          })}
        </div>
      </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={query}
            placeholder="Search raw materials, alloy grades, kinds..."
            className="pl-9 pr-3 rounded-xl bg-white border-gray-200 text-gray-900 shadow-xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void load(query, true).catch((caught) => setError(errorMessage(caught)))
            }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={searching}
          className="rounded-xl border-gray-200 bg-white text-gray-700 hover:bg-gray-50 font-semibold shadow-xs"
          onClick={() => void load(query, true).catch((caught) => setError(errorMessage(caught)))}
        >
          {searching ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
          {searching ? "Searching…" : "Search Materials"}
        </Button>
      </div>

      {error ? <Notice variant="error">{error}</Notice> : null}

      {loading || searching ? (
        <PageLoading label="Loading raw materials" variant="table" cols={6} count={6} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Boxes className="size-4 text-green-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">Raw Materials Inventory</span>
          </div>
          <span className="text-xs font-semibold text-gray-500">{stockRows.length} stock items</span>
        </div>
        {subChoices.length > 0 ? (
          <div className="flex flex-wrap gap-2 border-b border-gray-100 px-5 py-3">
            {subChoices.map((item) => {
              const parent = categories.find((row) => row.id === item.parent_id)
              const on = subsOn.includes(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  className={cn(
                    "h-10 rounded-md px-3 text-sm font-medium",
                    on ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]",
                  )}
                  onClick={() => toggleSub(item.id)}
                >
                  {family === "all" && parent ? `${parent.name} / ${item.name}` : item.name}
                </button>
              )
            })}
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-gray-100 bg-gray-50/30">
                <TableHead className="font-semibold text-gray-600">Material Name</TableHead>
                <TableHead className="text-center font-semibold text-gray-600">Category</TableHead>
                <TableHead className="text-center font-semibold text-gray-600">Sub</TableHead>
                <TableHead className="text-center font-semibold text-gray-600">Supplier</TableHead>
                <TableHead className="text-center font-semibold text-gray-600">Classification</TableHead>
                <TableHead className="text-center font-semibold text-gray-600">Free / Available</TableHead>
                {prices ? <TableHead className="text-right font-semibold text-gray-600">Purchase Price</TableHead> : null}
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {stockRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7 + (prices ? 1 : 0)} className="py-8 text-center text-xs text-gray-400">
                    {emptyCopy}
                  </TableCell>
                </TableRow>
              ) : (
                stockRows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer border-b border-gray-100 hover:bg-gray-50/70 transition-colors"
                    onClick={() => setLedgerId(row.id)}
                  >
                    <TableCell className="font-semibold text-gray-900">
                      <div>
                        <p>
                          <Link className="hover:text-[var(--scheme)]" to={`/materials/${row.id}`} onClick={(event) => event.stopPropagation()}>
                            {row.name}{row.is_remnant ? " · remnant" : ""}
                          </Link>
                        </p>
                        {[row.thickness, row.grade, row.size].filter(Boolean).length > 0 ? (
                          <p className="text-xs font-normal text-gray-500">{[row.thickness, row.grade, row.size].filter(Boolean).join(" · ")}</p>
                        ) : null}
                        {row.description ? <p className="text-xs font-normal text-gray-500">{row.description}</p> : null}
                        {row.item_class === "SCRAP" ? (
                          <p className="text-xs font-normal text-gray-500">
                            {row.scrap_source === "OPERATIONAL" ? "Operational Scrap" : "Raw Material Scrap"}
                            {row.tax_handling_mode ? ` · ${row.tax_handling_mode === "BOTH" ? "GST / Both" : "GST Only"}` : ""}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-center text-gray-600">{parentCategory(categories, row.category_id)?.name ?? "—"}</TableCell>
                    <TableCell className="text-center text-gray-600">{childCategory(categories, row.category_id)?.name ?? "—"}</TableCell>
                    <TableCell className="text-center text-gray-600">{supplierName(row.supplier_id)}</TableCell>
                    <TableCell className="text-center">
                      <span
                        className={cn(
                          "inline-block rounded-md border px-2 py-0.5 text-xs font-semibold capitalize",
                          kindColors[row.kind] || kindColors.other,
                        )}
                      >
                        {row.kind}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        type="button"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-md px-2 font-medium"
                        onClick={(event) => {
                          event.stopPropagation()
                          setUseId(row.id)
                        }}
                      >
                        {inUse(row) ? (
                          <span
                            className="size-1.5 shrink-0 rounded-full bg-[#e6b325] shadow-[0_0_8px_2px_rgba(230,179,37,0.85)]"
                            title="In use"
                          />
                        ) : null}
                        <span className={availableTone(row.stock_status)}>{row.available ?? row.quantity}</span>
                      </button>
                    </TableCell>
                    {prices ? (
                      <TableCell className="text-right font-semibold text-gray-900">
                        {row.purchase_price ? `₹${row.purchase_price}` : "–"}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-right">
                        <TabWrite tab="materials">
                        <Button type="button" variant="outline" size="sm" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-100" onClick={(event) => { event.stopPropagation(); openEdit(row) }}>
                          <Pencil className="mr-1 size-3.5" />
                          Edit
                        </Button>
                        </TabWrite>
                      </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      )}

      <MaterialUseDialog materialId={useId} onClose={() => setUseId(null)} />
      <MaterialLedgerDialog materialId={ledgerId} onClose={() => setLedgerId(null)} />

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl border-gray-200 bg-white">
          <FormBusy show={busy} />
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">Edit raw material</DialogTitle>
          </DialogHeader>
          <MaterialForm
            key={editing?.id ?? "edit"}
            stockTab={stockTab}
            form={form}
            setForm={setForm}
            units={units}
            categories={categories}
            suppliers={suppliers}
            parents={parents}
            prices={prices}
            submitLabel="Save changes"
            onSubmit={saveEdit}
            onCancel={() => setEditing(null)}
            busy={busy}
            onCreateCategory={addCategory}
            counted={{ delta: adjustQty, reason: adjustReason, onDelta: setAdjustQty, onReason: setAdjustReason }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MaterialLedgerDialog({ materialId, onClose }: { materialId: string | null; onClose: () => void }) {
  const [ledger, setLedger] = useState<MaterialLedger | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState("")
  const [location, setLocation] = useState("all")
  const [offset, setOffset] = useState(0)

  async function load(nextOffset: number, append: boolean) {
    if (!materialId) return
    setLoading(true)
    setError("")
    try {
      const page = await api<MaterialLedger>(`/api/raw-materials/${materialId}/ledger?limit=50&offset=${nextOffset}`)
      setLedger((current) =>
        append && current
          ? { ...page, entries: [...current.entries, ...page.entries] }
          : page,
      )
      setOffset(nextOffset)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setLedger(null)
    setQuery("")
    setLocation("all")
    setOffset(0)
    if (!materialId) return
    void load(0, false)
  }, [materialId])

  const locations = ledger?.stock_by_location.map((row) => row.location_name) ?? []
  const visible = (ledger?.entries ?? []).filter((entry) => {
    if (location !== "all" && entry.location_name !== location) return false
    const haystack = `${entry.source_type} ${entry.reference_no} ${entry.notes ?? ""}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  return (
    <Dialog open={materialId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl border-[var(--line)] bg-[var(--surface)]">
        <DialogHeader>
          <DialogTitle className="text-lg font-medium text-[var(--ink)]">
            {ledger ? `${ledger.item.name} ledger` : "Stock ledger"}
          </DialogTitle>
        </DialogHeader>
        {error ? <Notice variant="error">{error}</Notice> : null}
        {ledger ? (
          <div className="grid gap-4">
            <p className="text-sm text-[var(--ink-muted)]">
              {ledger.item.category} · {ledger.item.unit} · on hand {ledger.total_stock}
            </p>
            <div className="flex flex-wrap gap-2">
              {ledger.stock_by_location.map((row) => (
                <span key={row.location_name} className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--ink)]">
                  {row.location_name}: {row.quantity}
                </span>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm">
                <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Search</span>
                <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Reference or note" />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">Location</span>
                <select
                  className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                >
                  <option value="all">All locations</option>
                  {locations.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="text-right">In</TableHead>
                    <TableHead className="text-right">Out</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-[var(--ink-soft)]">
                        No ledger entries for this item yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visible.map((entry, index) => (
                      <TableRow key={`${entry.date}-${entry.reference_no}-${index}`}>
                        <TableCell>{new Date(entry.date).toLocaleString("en-IN")}</TableCell>
                        <TableCell>{entry.source_type}</TableCell>
                        <TableCell className="font-mono text-xs">{entry.reference_no}</TableCell>
                        <TableCell>{entry.location_name}</TableCell>
                        <TableCell className="text-right">{entry.qty_in}</TableCell>
                        <TableCell className="text-right">{entry.qty_out}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            {ledger.entries.length < ledger.total_entries ? (
              <Button type="button" variant="outline" disabled={loading} onClick={() => void load(offset + 50, true)}>
                Load more
              </Button>
            ) : null}
          </div>
        ) : loading ? (
          <PageLoading label="Loading ledger" variant="table" cols={6} count={4} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function MaterialForm({
  stockTab,
  form,
  setForm,
  units,
  categories,
  suppliers,
  parents,
  prices,
  submitLabel,
  onSubmit,
  onCancel,
  busy,
  onCreateCategory,
  counted,
}: {
  stockTab: StockTab
  form: typeof emptyForm
  setForm: (value: typeof emptyForm) => void
  units: Named[]
  categories: Category[]
  suppliers: Supplier[]
  parents: Named[]
  prices: boolean
  submitLabel: string
  onSubmit: (event: FormEvent) => void
  onCancel: () => void
  busy: boolean
  onCreateCategory: (name: string, parentId: string | null) => Promise<void>
  counted?: { delta: string; reason: string; onDelta: (value: string) => void; onReason: (value: string) => void }
}) {
  const [typeName, setTypeName] = useState("")
  const [childName, setChildName] = useState("")
  const family = familyOf(categories, form.category_id)
  const metal = family === "pharma" || family === "pl" || family === "circle"
  const gradeChoices = ["202", "204"]
  const [customGrade, setCustomGrade] = useState(() => form.grade !== "" && !gradeChoices.includes(form.grade))
  return (
    <form className="mt-2 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void onSubmit(event)}>
      <Field label="Material Name" required className="sm:col-span-2">
        <Input
          value={form.name}
          placeholder="e.g. SS 304 Sheet 2mm (8x4 ft)"
          required
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </Field>
      {stockTab === "SCRAP" ? (
        <>
          <Field label="Scrap Type" required>
            <select
              className={selectClass}
              value={form.scrap_source}
              onChange={(event) => {
                const scrap_source = event.target.value
                setForm({
                  ...form,
                  scrap_source,
                  tax_handling_mode: scrap_source === "OPERATIONAL" ? "BOTH" : "GST_ONLY",
                })
              }}
            >
              <option value="RAW_MATERIAL">Raw Material Scrap</option>
              <option value="OPERATIONAL">Operational Scrap</option>
            </select>
          </Field>
          <Field label="Tax Mode">
            <select className={selectClass} value={form.tax_handling_mode} onChange={(event) => setForm({ ...form, tax_handling_mode: event.target.value })}>
              <option value="GST_ONLY">GST Only</option>
              <option value="BOTH">Both</option>
            </select>
          </Field>
          <Field label="Parent raw material">
            <select className={selectClass} value={form.parent_raw_material_id} onChange={(event) => setForm({ ...form, parent_raw_material_id: event.target.value })}>
              <option value="">None</option>
              {parents.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </Field>
        </>
      ) : null}
      <Field label="Category" required={stockTab !== "SCRAP"} className="sm:col-span-2">
        <select
          className={selectClass}
          required={stockTab !== "SCRAP"}
          value={form.category_id}
          onChange={(event) => setForm({ ...form, category_id: event.target.value, grade: "" })}
        >
          <option value="">Select a category</option>
          {categories.map((category) => {
            const parent = categories.find((row) => row.id === category.parent_id)
            return (
              <option key={category.id} value={category.id}>
                {parent ? `${parent.name} / ${category.name}` : category.name}
              </option>
            )
          })}
        </select>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div className="flex gap-2">
            <Input value={typeName} placeholder="New type" onChange={(event) => setTypeName(event.target.value)} />
            <TabWrite tab="materials">
            <Button
              type="button"
              variant="outline"
              disabled={busy || !typeName.trim()}
              onClick={() => {
                void onCreateCategory(typeName.trim(), null).then(() => setTypeName(""))
              }}
            >
              Add type
            </Button>
            </TabWrite>
          </div>
          <div className="flex gap-2">
            <Input value={childName} placeholder="Subcategory" onChange={(event) => setChildName(event.target.value)} />
            <TabWrite tab="materials">
            <Button
              type="button"
              variant="outline"
              disabled={busy || !childName.trim() || !form.category_id}
              onClick={() => {
                void onCreateCategory(childName.trim(), form.category_id).then(() => setChildName(""))
              }}
            >
              Add subcategory
            </Button>
            </TabWrite>
          </div>
        </div>
      </Field>
      <Field label="Supplier" hint="None leaves it unlinked">
        <select
          className={selectClass}
          value={form.supplier_id}
          onChange={(event) => setForm({ ...form, supplier_id: event.target.value })}
        >
          <option value="">None</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.supplier_company_name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Stock Group" required>
        <select className={selectClass} value={form.stock_group} onChange={(event) => setForm({ ...form, stock_group: event.target.value })}>
          <option value="core">Raw Material (used often)</option>
          <option value="other">Others (rarely used)</option>
        </select>
      </Field>
      {metal ? (
        <>
          <Field label="Point (Thickness)">
            <Input value={form.thickness} onChange={(event) => setForm({ ...form, thickness: event.target.value })} placeholder="Optional" />
          </Field>
          <Field label="Size">
            <Input value={form.size} onChange={(event) => setForm({ ...form, size: event.target.value })} placeholder="Optional" />
          </Field>
        </>
      ) : null}
      {stockTab === "PART" ? (
        <Field label="Size" hint="Used for Khilla and other sized parts">
          <Input value={form.size} onChange={(event) => setForm({ ...form, size: event.target.value })} placeholder="Optional" />
        </Field>
      ) : null}
      {family === "pl" ? (
        <Field label="Grade" className="sm:col-span-2">
          <select
            className={selectClass}
            value={customGrade ? "other" : form.grade}
            onChange={(event) => {
              const next = event.target.value
              setCustomGrade(next === "other")
              setForm({ ...form, grade: next === "other" ? "" : next })
            }}
          >
            <option value="">Select a grade</option>
            <option value="202">202</option>
            <option value="204">204</option>
            <option value="other">Other grade</option>
          </select>
          {customGrade ? (
            <Input className="mt-2" value={form.grade} placeholder="Type a grade" onChange={(event) => setForm({ ...form, grade: event.target.value })} />
          ) : null}
        </Field>
      ) : null}
      <Field label="Unit of Measurement">
        <select
          className={selectClass}
          value={form.measurement_unit_id}
          onChange={(event) => setForm({ ...form, measurement_unit_id: event.target.value })}
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name}
            </option>
          ))}
        </select>
      </Field>
      {counted ? (
        <>
          <Field label="On hand">
            <p className="text-sm font-semibold text-gray-900">{form.quantity}</p>
          </Field>
          <Field label="Counted correction (+ or -)">
            <Input type="number" step="any" value={counted.delta} onChange={(event) => counted.onDelta(event.target.value)} />
          </Field>
          <Field label="Reason for the count" className="sm:col-span-2">
            <Input value={counted.reason} onChange={(event) => counted.onReason(event.target.value)} placeholder="At least 3 characters" />
          </Field>
        </>
      ) : (
      <Field label="Quantity on hand" required>
        <Input
          type="number"
          min="0"
          step="0.001"
          required
          value={form.quantity}
          onChange={(event) => setForm({ ...form, quantity: event.target.value })}
        />
      </Field>
      )}
      <Field label="Reorder Threshold (Alert Qty)">
        <Input value={form.alert_quantity} onChange={(event) => setForm({ ...form, alert_quantity: event.target.value })} />
      </Field>
      {prices ? (
        <Field label="Procurement Price (₹/unit)">
          <Input value={form.purchase_price} onChange={(event) => setForm({ ...form, purchase_price: event.target.value })} />
        </Field>
      ) : null}
      <Field label="Specification Notes" className="sm:col-span-2">
        <Input
          placeholder="Alloy specifications, standard thickness, supplier code..."
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
        />
      </Field>
      <DialogFooter className="mt-3 flex items-center justify-end gap-2 border-t border-gray-100 pt-4 sm:col-span-2">
        <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50" onClick={onCancel}>
          Cancel
        </Button>
        <TabWrite tab="materials">
        <Button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-green-600 font-semibold text-white shadow-sm shadow-green-600/20 hover:bg-green-700 transition-all"
        >
          {submitLabel}
        </Button>
        </TabWrite>
      </DialogFooter>
    </form>
  )
}
