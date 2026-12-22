import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  Boxes,
  Eye,
  Loader2,
  Package,
  Pencil,
  PlusCircle,
  Search,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { TabWrite } from "@/components/TabWrite"
import { FormBusy, PageLoading } from "@/components/PlantLoader"
import { ProductRecipeEditor, type Option, type RecipeLine, type RouteStep } from "@/components/ProductRecipeEditor"
import { Field, Notice, PageTitle, StatCard, StatusBadge } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api, errorMessage, peek, plain, type Page } from "@/lib/api"
import { useFormBusy } from "@/lib/busy"
import { useRefreshWhenShown } from "@/lib/visible"
import { canSeePrices } from "@/lib/access"
import { cn } from "@/lib/utils"

type Named = { id: string; name: string }
type Unit = Named & { abbreviation?: string | null }
type Product = {
  id: string
  product_name: string
  sku_number: string
  product_type: string
  hsn_code: string
  quantity: string
  available?: string | null
  stock_status?: string | null
  sale_price_without_gst?: string | null
  gst_percent: number
  alert_quantity: string
  measurement_unit_id: string
  category_id: string
  description: string | null
  weight_per_piece?: string | null
  make_days?: number
  buy_days?: number
  ship_days?: number
  buffer_days?: number
}
type Component = RecipeLine & { id: string }
type Mode = "create" | "edit" | "view" | "detail"
type TradeItem = {
  kind: string
  id: string
  name: string
  sku: string | null
  available: string
  bought_qty: string
  sold_qty: string
  incoming_qty: string
  supplier_names: string
}
type TradeSummary = {
  revenue: string | null
  cost: string | null
  profit: string | null
  margin_pct: string | null
  incoming_orders: number
  incoming_qty: string
}

function rupee(value: string | null) {
  if (value == null) return "—"
  const amount = Number(value)
  const sign = amount < 0 ? "-" : ""
  return `${sign}₹${Math.abs(amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
}

const selectClass =
  "h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 shadow-xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"

const SOURCE_FILTERS = [
  { id: "all", label: "All" },
  { id: "purchased", label: "Finished products (purchase)" },
  { id: "manufactured", label: "Manufactured products" },
] as const

function matchesSource(productType: string, source: (typeof SOURCE_FILTERS)[number]["id"]) {
  if (source === "all") return true
  if (source === "purchased") return productType === "purchased" || productType === "both"
  return productType === "manufactured" || productType === "both"
}

function availableTone(status: string | null | undefined) {
  return (status ?? "").includes("low") ? "text-[#f47067]" : "text-[var(--ink)]"
}

const blankForm = {
  product_name: "",
  sku_number: "",
  product_type: "manufactured",
  hsn_code: "",
  gst_percent: "18",
  sale_price_without_gst: "0",
  alert_quantity: "0",
  measurement_unit_id: "",
  category_id: "",
  description: "",
  weight_per_piece: "",
  make_days: "7",
  buy_days: "7",
  ship_days: "2",
  buffer_days: "2",
}

export function ProductsPage() {
  const { user, canEditTab } = useAuth()
  const prices = canSeePrices(user?.role_name)
  const editor = canEditTab("products")
  const [rows, setRows] = useState<Product[]>(
    () => peek<Page<Product>>("/api/products?page=1&page_size=100&q=")?.items ?? [],
  )
  const [units, setUnits] = useState<Unit[]>([])
  const [categories, setCategories] = useState<Named[]>([])
  const [materials, setMaterials] = useState<Option[]>([])
  const [productOptions, setProductOptions] = useState<Option[]>([])
  const [operations, setOperations] = useState<Option[]>([])
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")
  const [formError, setFormError] = useState("")
  const [loading, setLoading] = useState(
    () => peek<Page<Product>>("/api/products?page=1&page_size=100&q=") === undefined,
  )
  const [searching, setSearching] = useState(false)
  const { busy, guard } = useFormBusy()
  const [mode, setMode] = useState<Mode | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [focus, setFocus] = useState<Product | null>(null)
  const [removeArmed, setRemoveArmed] = useState(false)
  const [form, setForm] = useState(blankForm)
  const [recipeOn, setRecipeOn] = useState(true)
  const [recipeTouched, setRecipeTouched] = useState(false)
  const [lines, setLines] = useState<RecipeLine[]>([])
  const [route, setRoute] = useState<RouteStep[]>([])
  const [recipeLoading, setRecipeLoading] = useState(false)
  const recipeReq = useRef(0)
  const [params, setParams] = useSearchParams()
  const listView = params.get("view") === "bought" ? "bought" : "stock"
  const [source, setSource] = useState<(typeof SOURCE_FILTERS)[number]["id"]>("all")
  const [trades, setTrades] = useState<TradeItem[]>([])
  const [tradeSummary, setTradeSummary] = useState<TradeSummary | null>(null)
  const monthStart = new Date()
  const [fromDate, setFromDate] = useState(`${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, "0")}-01`)
  const [toDate, setToDate] = useState(monthStart.toISOString().slice(0, 10))
  const [periodRows, setPeriodRows] = useState<{ id: string; name: string; purchased_qty: string; sold_qty: string; dispatched_qty: string; gst_revenue: string | null; nongst_revenue: string | null }[]>([])
  const boughtOnly = listView === "bought"

  async function load(search = query, asFilter = false) {
    if (asFilter) setSearching(true)
    try {
      const [products, unitPage, categoryPage] = await Promise.all([
        api<Page<Product>>(`/api/products?page=1&page_size=100&q=${encodeURIComponent(search)}`),
        api<Page<Unit>>("/api/measurement-units?page=1&page_size=100"),
        api<Page<Named>>("/api/product-categories?page=1&page_size=100"),
      ])
      setRows(products.items)
      setUnits(unitPage.items)
      setCategories(categoryPage.items)
    } finally {
      setLoading(false)
      setSearching(false)
    }
  }

  function loadRecipeOptions() {
    return Promise.all([
      api<Page<Named>>("/api/raw-materials/?page=1&page_size=100&brief=true"),
      api<Page<Product>>("/api/products?page=1&page_size=100&brief=true"),
      api<Page<Named>>("/api/operations?page=1&page_size=100"),
    ]).then(([materialPage, productPage, operationPage]) => {
      setMaterials(materialPage.items.map((item) => ({ id: item.id, label: item.name })))
      setProductOptions(productPage.items.map((item) => ({ id: item.id, label: item.product_name })))
      setOperations(operationPage.items.map((item) => ({ id: item.id, label: item.name })))
    })
  }

  useEffect(() => {
    void load("").catch((caught) => setError(errorMessage(caught)))
    loadRecipeOptions().catch((caught) => setError(errorMessage(caught)))
  }, [])
  useRefreshWhenShown("/products", () => load(), (caught) => setError(errorMessage(caught)))

  useEffect(() => {
    if (!fromDate || !toDate) return
    api<typeof periodRows>(`/api/products/period-stats?from_date=${fromDate}&to_date=${toDate}`)
      .then(setPeriodRows)
      .catch((caught) => setError(errorMessage(caught)))
  }, [fromDate, toDate])

  useEffect(() => {
    if (listView !== "bought") return
    let stop = false
    Promise.all([
      api<TradeItem[]>("/api/trading/items"),
      api<TradeSummary>("/api/trading/summary?period=month"),
    ])
      .then(([items, summary]) => {
        if (stop) return
        setTrades(items.filter((item) => item.kind === "product"))
        setTradeSummary(summary)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
    return () => {
      stop = true
    }
  }, [listView])

  useEffect(() => {
    setForm((current) => ({
      ...current,
      measurement_unit_id: current.measurement_unit_id || units[0]?.id || "",
      category_id: current.category_id || categories[0]?.id || "",
    }))
  }, [units, categories])

  function openCreate() {
    setFormError("")
    setEditingId(null)
    setFocus(null)
    setRemoveArmed(false)
    setForm({
      ...blankForm,
      measurement_unit_id: units[0]?.id ?? "",
      category_id: categories[0]?.id ?? "",
    })
    setLines([])
    setRoute([])
    setRecipeOn(true)
    setRecipeTouched(false)
    setMode("create")
  }

  async function openExisting(row: Product, next: Mode) {
    setFormError("")
    setRemoveArmed(false)
    setFocus(row)
    setEditingId(row.id)
    setForm({
      product_name: row.product_name,
      sku_number: row.sku_number,
      product_type: row.product_type,
      hsn_code: row.hsn_code ?? "",
      gst_percent: String(row.gst_percent),
      sale_price_without_gst: row.sale_price_without_gst ?? "0",
      alert_quantity: row.alert_quantity,
      measurement_unit_id: row.measurement_unit_id,
      category_id: row.category_id,
      description: row.description ?? "",
      weight_per_piece: row.weight_per_piece ?? "",
      make_days: String(row.make_days ?? 7),
      buy_days: String(row.buy_days ?? 7),
      ship_days: String(row.ship_days ?? 2),
      buffer_days: String(row.buffer_days ?? 2),
    })
    setLines([])
    setRoute([])
    setRecipeOn(row.product_type !== "purchased")
    setRecipeTouched(true)
    setRecipeLoading(true)
    const reqId = ++recipeReq.current
    setMode(next)
    try {
      const [recipe, steps] = await Promise.all([
        api<Component[]>(`/api/products/${row.id}/recipe`),
        api<RouteStep[]>(`/api/products/${row.id}/route`),
      ])
      if (recipeReq.current !== reqId) return
      setLines(
        recipe.map((item) => ({
          component_product_id: item.component_product_id,
          component_raw_material_id: item.component_raw_material_id,
          quantity_per_unit: item.quantity_per_unit,
        })),
      )
      setRoute(
        steps.map((step) => ({
          operation_id: step.operation_id,
          allows_send_out: Boolean(step.allows_send_out),
          standard_scrap_percent: step.standard_scrap_percent == null ? "" : String(step.standard_scrap_percent),
        })),
      )
      setRecipeOn(recipe.length > 0 || steps.length > 0 || row.product_type !== "purchased")
    } catch (caught) {
      if (recipeReq.current === reqId) setFormError(errorMessage(caught))
    } finally {
      if (recipeReq.current === reqId) setRecipeLoading(false)
    }
  }

  function withUnit(amount: string | null | undefined, unitId: string) {
    const value = plain(amount)
    const abbreviation = units.find((unit) => unit.id === unitId)?.abbreviation
    return abbreviation ? `${value} ${abbreviation}` : value
  }

  async function removeProduct() {
    if (!editingId) return
    setFormError("")
    await guard(async () => {
      try {
        await api(`/api/products/${editingId}`, { method: "DELETE" })
        setMode(null)
        setFocus(null)
        await load()
      } catch (caught) {
        setFormError(errorMessage(caught))
      }
    })
  }

  function changeType(value: string) {
    setForm({ ...form, product_type: value })
    if (!recipeTouched) setRecipeOn(value !== "purchased")
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault()
    setFormError("")
    if (!form.measurement_unit_id || !form.category_id) {
      setFormError("Add a measurement unit and a category before saving this product.")
      return
    }
    const gstPercent = Number(form.gst_percent)
    if (!Number.isFinite(gstPercent)) {
      setFormError("GST percent must be a number.")
      return
    }
    if (recipeOn && lines.some((line) => !(Number(line.quantity_per_unit) > 0))) {
      setFormError("Every recipe input needs a quantity above zero.")
      return
    }
    const weight = form.weight_per_piece.trim()
    if (weight && !(Number(weight) >= 0)) {
      setFormError("Weight per piece must be a number in kilograms.")
      return
    }
    await guard(async () => {
      try {
        const body = JSON.stringify({
          ...form,
          gst: gstPercent > 0,
          gst_percent: gstPercent,
          sale_price_without_gst: form.sale_price_without_gst.trim() || "0",
          alert_quantity: form.alert_quantity.trim() || "0",
          description: form.description || null,
          weight_per_piece: weight || null,
          make_days: Number(form.make_days) || 0,
          buy_days: Number(form.buy_days) || 0,
          ship_days: Number(form.ship_days) || 0,
          buffer_days: Number(form.buffer_days) || 0,
        })
        setMode(null)
        const saved =
          mode === "edit" && editingId
            ? await api<Product>(`/api/products/${editingId}`, { method: "PATCH", body })
            : await api<Product>("/api/products", { method: "POST", body })
        if (recipeOn || mode === "edit") {
          await Promise.all([
            api(`/api/products/${saved.id}/recipe`, {
              method: "PUT",
              body: JSON.stringify(recipeOn ? lines : []),
            }),
            api(`/api/products/${saved.id}/route`, {
              method: "PUT",
              body: JSON.stringify({
                steps: recipeOn
                  ? route.map((step) => ({
                      operation_id: step.operation_id,
                      allows_send_out: step.allows_send_out,
                      standard_scrap_percent: step.standard_scrap_percent.trim() === "" ? null : step.standard_scrap_percent,
                    }))
                  : [],
              }),
            }),
          ])
        }
        void load().catch((caught) => setError(errorMessage(caught)))
        void loadRecipeOptions().catch((caught) => setFormError(errorMessage(caught)))
      } catch (caught) {
        setMode(mode)
        setFormError(errorMessage(caught))
      }
    })
  }

  const readOnly = mode === "view"
  const listed = rows.filter((row) => matchesSource(row.product_type, source))
  const title =
    mode === "create" ? "Add New Product" : mode === "edit" ? `Edit ${form.product_name}` : form.product_name

  return (
    <div className="space-y-6">
      <PageTitle
        title="Finished Products Catalog"
        hint="Products, their recipe for one unit, and the stage route the floor follows."
        icon={Package}
        badge={`${rows.length} Items`}
        action={
            <TabWrite tab="products">
            <Button
              type="button"
              className="rounded-md bg-[var(--scheme)] font-semibold text-white hover:bg-[var(--scheme-hover)]"
              onClick={openCreate}
            >
              <PlusCircle className="mr-1.5 size-4" />
              Add New Product
            </Button>
            </TabWrite>
        }
      />

      <Dialog open={mode !== null} onOpenChange={(open) => { if (!open) { setMode(null); setRemoveArmed(false) } }}>
        <DialogContent className="sm:max-w-4xl border-gray-200 bg-white">
          <FormBusy show={busy} />
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                <Package className="size-5" />
              </div>
              <DialogTitle className="text-lg font-bold text-gray-900">{title}</DialogTitle>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {formError ? <Notice variant="error">{formError}</Notice> : null}

            {mode === "detail" && focus ? (
              <div className="space-y-4">
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">SKU</dt><dd className="mt-1 font-mono text-sm text-gray-900">{focus.sku_number}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Category</dt><dd className="mt-1 text-sm text-gray-900">{categories.find((category) => category.id === focus.category_id)?.name ?? "—"}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Sourcing</dt><dd className="mt-1"><StatusBadge status={focus.product_type} /></dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">HSN</dt><dd className="mt-1 font-mono text-sm text-gray-900">{focus.hsn_code || "—"}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Physical on hand</dt><dd className="mt-1 text-sm text-gray-900">{withUnit(focus.quantity, focus.measurement_unit_id)}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Free / available</dt><dd className="mt-1 text-sm text-gray-900">{withUnit(focus.available ?? focus.quantity, focus.measurement_unit_id)}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Stock level</dt><dd className="mt-1"><StatusBadge status={focus.stock_status ?? "normal"} /></dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Unit</dt><dd className="mt-1 text-sm text-gray-900">{units.find((unit) => unit.id === focus.measurement_unit_id)?.name ?? "—"}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Weight per piece</dt><dd className="mt-1 text-sm text-gray-900">{focus.weight_per_piece ? `${plain(focus.weight_per_piece)} kg` : "—"}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Reorder at</dt><dd className="mt-1 text-sm text-gray-900">{withUnit(form.alert_quantity, focus.measurement_unit_id)}</dd></div>
                  <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">GST</dt><dd className="mt-1 text-sm text-gray-900">{plain(form.gst_percent)}%</dd></div>
                  {prices ? <div><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Sale price</dt><dd className="mt-1 text-sm text-gray-900">{form.sale_price_without_gst ? `₹${plain(form.sale_price_without_gst)}` : "—"}</dd></div> : null}
                  <div className="sm:col-span-3"><dt className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Description</dt><dd className="mt-1 text-sm text-gray-900">{form.description || "—"}</dd></div>
                </dl>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Recipe for 1 unit</p>
                  {recipeLoading ? (
                    <div className="mt-2 space-y-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-4 w-36" />
                    </div>
                  ) : lines.length === 0 ? <p className="mt-1 text-sm text-gray-500">No inputs.</p> : (
                    <ul className="mt-1 space-y-1 text-sm text-gray-900">
                      {lines.map((line, index) => {
                        const name = line.component_product_id
                          ? productOptions.find((item) => item.id === line.component_product_id)?.label
                          : materials.find((item) => item.id === line.component_raw_material_id)?.label
                        return <li key={`${line.component_product_id ?? line.component_raw_material_id}-${index}`}>{plain(line.quantity_per_unit)} {name ?? "Input"}</li>
                      })}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Stage route</p>
                  {recipeLoading ? (
                    <Skeleton className="mt-2 h-4 w-64" />
                  ) : route.length === 0 ? <p className="mt-1 text-sm text-gray-500">No stages.</p> : (
                    <p className="mt-1 text-sm text-gray-900">{route.map((step) => operations.find((item) => item.id === step.operation_id)?.label ?? "Stage").join(" → ")}</p>
                  )}
                </div>
                {removeArmed ? <Notice variant="warning">Remove {focus.product_name}? Orders and jobs that still use it will block this.</Notice> : null}
                <DialogFooter className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-4">
                  <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50" onClick={() => setMode(null)}>Close</Button>
                  {removeArmed ? (
                    <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700" onClick={() => setRemoveArmed(false)}>Keep</Button>
                  ) : null}
                    <TabWrite tab="products">
                    <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700" disabled={busy} onClick={() => (removeArmed ? void removeProduct() : setRemoveArmed(true))}>
                      {removeArmed ? "Remove product" : "Remove"}
                    </Button>
                    </TabWrite>
                  {!removeArmed ? (
                    <TabWrite tab="products">
                    <Button type="button" className="rounded-xl bg-green-600 font-semibold text-white hover:bg-green-700" onClick={() => setMode("edit")}>Edit</Button>
                    </TabWrite>
                  ) : null}
                </DialogFooter>
              </div>
            ) : null}

            {mode === "detail" ? null : <form onSubmit={(event) => void saveProduct(event)}>
              <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-3">
                <Field label="Product Name" required className="sm:col-span-2">
                  <Input
                    value={form.product_name}
                    placeholder="e.g. Stainless Steel Laser Cut Grill"
                    onChange={(event) => setForm({ ...form, product_name: event.target.value })}
                    required
                  />
                </Field>
                <Field label="SKU Identifier" required>
                  <Input
                    value={form.sku_number}
                    placeholder="e.g. SS-GRILL-001"
                    onChange={(event) => setForm({ ...form, sku_number: event.target.value })}
                    required
                  />
                </Field>
                <Field label="Sourcing Type" required>
                  <select
                    className={selectClass}
                    value={form.product_type}
                    onChange={(event) => changeType(event.target.value)}
                  >
                    <option value="manufactured">Manufactured In-House</option>
                    <option value="purchased">Purchased Direct</option>
                    <option value="both">Both (Make or Buy)</option>
                  </select>
                </Field>
                <Field label="HSN Code">
                  <Input
                    value={form.hsn_code}
                    placeholder="e.g. 7308"
                    onChange={(event) => setForm({ ...form, hsn_code: event.target.value })}
                  />
                </Field>
                <Field label="GST Percentage (%)">
                  <Input
                    value={form.gst_percent}
                    onChange={(event) => setForm({ ...form, gst_percent: event.target.value })}
                  />
                </Field>
                {prices ? (
                  <Field label="Base Sale Price (₹ excl. GST)">
                    <Input
                      value={form.sale_price_without_gst}
                      onChange={(event) => setForm({ ...form, sale_price_without_gst: event.target.value })}
                    />
                  </Field>
                ) : null}
                <Field label="Reorder Threshold (Alert Qty)">
                  <Input
                    value={form.alert_quantity}
                    onChange={(event) => setForm({ ...form, alert_quantity: event.target.value })}
                  />
                </Field>
                <Field label="Measurement Unit">
                  <select
                    className={selectClass}
                    value={form.measurement_unit_id}
                    onChange={(event) => setForm({ ...form, measurement_unit_id: event.target.value })}
                  >
                    {units.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.abbreviation ? `${unit.name} (${unit.abbreviation})` : unit.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Weight per piece (kg)">
                  <Input
                    value={form.weight_per_piece}
                    placeholder="e.g. 2.5"
                    inputMode="decimal"
                    onChange={(event) => setForm({ ...form, weight_per_piece: event.target.value })}
                  />
                </Field>
                <Field label="Make days">
                  <Input value={form.make_days} inputMode="numeric" onChange={(event) => setForm({ ...form, make_days: event.target.value })} />
                </Field>
                <Field label="Buy days">
                  <Input value={form.buy_days} inputMode="numeric" onChange={(event) => setForm({ ...form, buy_days: event.target.value })} />
                </Field>
                <Field label="Ship days">
                  <Input value={form.ship_days} inputMode="numeric" onChange={(event) => setForm({ ...form, ship_days: event.target.value })} />
                </Field>
                <Field label="Buffer days">
                  <Input value={form.buffer_days} inputMode="numeric" onChange={(event) => setForm({ ...form, buffer_days: event.target.value })} />
                </Field>
                <Field label="Product Category">
                  <select
                    className={selectClass}
                    value={form.category_id}
                    onChange={(event) => setForm({ ...form, category_id: event.target.value })}
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Description / Specs" className="sm:col-span-2">
                  <Input
                    value={form.description}
                    placeholder="Specifications, alloy grade, surface finish notes..."
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </Field>

                <div className="space-y-3 border-t border-gray-100 pt-4 sm:col-span-3">
                  <label className="flex cursor-pointer items-start justify-between gap-4">
                    <span>
                      <span className="block text-sm font-semibold text-gray-900">
                        Made in-house (recipe and route)
                      </span>
                      <span className="block text-xs text-gray-500">
                        {recipeOn
                          ? "Production jobs for this product hold these inputs and follow these stages."
                          : mode === "edit"
                            ? "Off: saving clears this product's recipe and route."
                            : "Off: this product is bought ready-made and has no recipe."}
                      </span>
                    </span>
                    <span className="relative mt-0.5 inline-flex shrink-0">
                      <input
                        type="checkbox"
                        role="switch"
                        className="peer sr-only"
                        checked={recipeOn}
                        onChange={(event) => {
                          setRecipeOn(event.target.checked)
                          setRecipeTouched(true)
                        }}
                      />
                      <span
                        className={cn(
                          "h-6 w-11 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-green-500/50",
                          recipeOn ? "bg-green-600" : "bg-gray-200",
                        )}
                      />
                      <span
                        className={cn(
                          "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform",
                          recipeOn && "translate-x-5",
                        )}
                      />
                    </span>
                  </label>

                  {recipeLoading ? (
                    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
                      <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                        <Loader2 className="size-3.5 animate-spin text-[var(--scheme)]" />
                        Loading recipe & stage route…
                      </div>
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-9 w-3/4" />
                    </div>
                  ) : recipeOn ? (
                    <>
                      {lines.length === 0 && !readOnly ? (
                        <Notice variant="warning">
                          No recipe inputs yet, so a production job will not hold any stock for this
                          product. You can save now and add them later.
                        </Notice>
                      ) : null}
                      <ProductRecipeEditor
                        lines={lines}
                        route={route}
                        materials={materials}
                        products={productOptions.filter((item) => item.id !== editingId)}
                        operations={operations}
                        readOnly={readOnly}
                        onLinesChange={setLines}
                        onRouteChange={setRoute}
                      />
                    </>
                  ) : null}
                </div>
              </fieldset>

              <DialogFooter className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50"
                  onClick={() => setMode(null)}
                >
                  {readOnly ? "Close" : "Cancel"}
                </Button>
                {readOnly ? null : (
                  <TabWrite tab="products">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-green-600 font-semibold text-white shadow-sm shadow-green-600/20 hover:bg-green-700 transition-all"
                  >
                    {mode === "edit" ? "Save Changes" : "Save Product to Catalog"}
                  </Button>
                  </TabWrite>
                )}
              </DialogFooter>
            </form>}
          </div>
        </DialogContent>
      </Dialog>

      {listView === "bought" && tradeSummary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard money label="Revenue this month" value={prices ? rupee(tradeSummary.revenue) : "—"} />
          <StatCard money label="Cost this month" value={prices ? rupee(tradeSummary.cost) : "—"} />
          <StatCard money label="Profit / loss" value={prices ? rupee(tradeSummary.profit) : "—"} hint={tradeSummary.margin_pct != null ? `${plain(Number(tradeSummary.margin_pct).toFixed(1))}% margin` : undefined} />
          <StatCard label="Incoming" value={tradeSummary.incoming_orders} hint={`${Number(tradeSummary.incoming_qty)} units on open orders`} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <Field label="From">
          <Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        </Field>
        <Field label="To">
          <Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </Field>
      </div>

      {periodRows.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-soft)]">Period totals</div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Purchased</TableHead>
                <TableHead className="text-right">Sold</TableHead>
                <TableHead className="text-right">Dispatched</TableHead>
                {prices ? <TableHead className="text-right">GST amount</TableHead> : null}
                {prices ? <TableHead className="text-right">Non-GST amount</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {periodRows.filter((row) => listed.some((item) => item.id === row.id)).map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell className="text-right">{Number(row.purchased_qty)}</TableCell>
                  <TableCell className="text-right">{Number(row.sold_qty)}</TableCell>
                  <TableCell className="text-right">{Number(row.dispatched_qty)}</TableCell>
                  {prices ? <TableCell className="text-right"><span className="money-figure">{row.gst_revenue ?? "—"}</span></TableCell> : null}
                  {prices ? <TableCell className="text-right"><span className="money-figure">{row.nongst_revenue ?? "—"}</span></TableCell> : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {listView === "stock" ? (
          <Field label="Product type">
            <select
              className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              value={source}
              onChange={(event) => setSource(event.target.value as (typeof SOURCE_FILTERS)[number]["id"])}
            >
              {SOURCE_FILTERS.map((item) => {
                const count = rows.filter((row) => matchesSource(row.product_type, item.id)).length
                return (
                  <option key={item.id} value={item.id}>
                    {item.label} ({count})
                  </option>
                )
              })}
            </select>
          </Field>
        ) : null}
        <label className="ml-auto flex h-10 w-fit cursor-pointer items-center gap-3 text-sm font-medium text-[var(--ink)]">
          Bought
          <span className="relative inline-flex shrink-0">
            <input
              type="checkbox"
              role="switch"
              aria-label="Bought"
              className="peer sr-only"
              checked={boughtOnly}
              onChange={(event) => setParams(event.target.checked ? { view: "bought" } : {})}
            />
            <span
              className={cn(
                "h-6 w-11 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--scheme)]",
                boughtOnly ? "bg-[var(--scheme)]" : "bg-[var(--line-strong)]",
              )}
            />
            <span
              className={cn(
                "absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform",
                boughtOnly && "translate-x-5",
              )}
            />
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={query}
            placeholder="Filter by product name, SKU, or HSN code..."
            className="rounded-xl border-gray-200 bg-white pl-9 pr-3 text-gray-900 shadow-xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"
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
          className="rounded-xl border-gray-200 bg-white font-semibold text-gray-700 hover:bg-gray-50 shadow-xs"
          onClick={() => void load(query, true).catch((caught) => setError(errorMessage(caught)))}
        >
          {searching ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
          {searching ? "Searching…" : "Search Catalog"}
        </Button>
      </div>

      {error ? <Notice variant="error">{error}</Notice> : null}

      {listView === "bought" ? (
        <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-soft)]">Bought products</div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">On hand</TableHead>
                <TableHead className="text-right">Bought</TableHead>
                <TableHead className="text-right">Sold</TableHead>
                <TableHead className="text-right">Incoming</TableHead>
                <TableHead>Suppliers</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {trades.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="py-8 text-center text-xs text-gray-400">No purchased products yet.</TableCell></TableRow>
              ) : trades.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-semibold text-gray-900">{item.name}<p className="text-[11px] font-normal text-gray-500">{item.sku || "Purchased"}</p></TableCell>
                  <TableCell className="text-right">{Number(item.available)}</TableCell>
                  <TableCell className="text-right">{Number(item.bought_qty)}</TableCell>
                  <TableCell className="text-right">{Number(item.sold_qty)}</TableCell>
                  <TableCell className="text-right">{Number(item.incoming_qty)}</TableCell>
                  <TableCell className="max-w-48 truncate">{item.supplier_names || "—"}</TableCell>
                  <TableCell><Link className="text-xs font-semibold text-[var(--scheme)]" to={`/purchases?draft=product&item=${item.id}`}>Buy more</Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : loading || searching ? (
        <PageLoading label="Loading products" variant="table" cols={6} count={5} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Boxes className="size-4 text-[var(--scheme)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-soft)]">
                Product catalog
              </span>
            </div>
            <span className="text-xs font-semibold text-[var(--ink-soft)]">{listed.length} items recorded</span>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-gray-100 bg-gray-50/30">
                  <TableHead className="font-semibold text-gray-600">Product</TableHead>
                  <TableHead className="font-semibold text-gray-600">SKU</TableHead>
                  <TableHead className="font-semibold text-gray-600">Category</TableHead>
                  <TableHead className="font-semibold text-gray-600">Sourcing</TableHead>
                  <TableHead className="font-semibold text-gray-600">HSN</TableHead>
                  <TableHead className="text-right font-semibold text-gray-600">Physical On Hand</TableHead>
                  <TableHead className="text-right font-semibold text-gray-600">Free / Available</TableHead>
                  <TableHead className="text-center font-semibold text-gray-600">Stock Level</TableHead>
                  {prices ? <TableHead className="text-right font-semibold text-gray-600">Unit Price</TableHead> : null}
                  <TableHead className="text-right font-semibold text-gray-600">Recipe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {listed.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={prices ? 10 : 9} className="py-8 text-center text-xs text-gray-400">
                      No products matching search query.
                    </TableCell>
                  </TableRow>
                ) : (
                  listed.map((row) => (
                    <TableRow key={row.id} className="border-b border-gray-100 hover:bg-gray-50/70 transition-colors">
                      <TableCell className="font-semibold text-gray-900">
                        <Link className="text-left hover:text-[var(--scheme)] hover:underline" to={`/products/${row.id}`}>
                          {row.product_name}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-gray-500">{row.sku_number}</TableCell>
                      <TableCell className="text-gray-600">
                        {categories.find((category) => category.id === row.category_id)?.name ?? "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.product_type} />
                      </TableCell>
                      <TableCell className="font-mono text-xs text-gray-500">{row.hsn_code || "–"}</TableCell>
                      <TableCell className="text-right font-medium text-gray-700">{withUnit(row.quantity, row.measurement_unit_id)}</TableCell>
                      <TableCell className={cn("text-right font-medium", availableTone(row.stock_status))}>
                        {withUnit(row.available ?? row.quantity, row.measurement_unit_id)}
                      </TableCell>
                      <TableCell className="text-center">
                        <StatusBadge status={row.stock_status ?? "normal"} />
                      </TableCell>
                      {prices ? (
                        <TableCell className="text-right">
                          {row.sale_price_without_gst ? <span className="money-figure">₹{plain(row.sale_price_without_gst)}</span> : "–"}
                        </TableCell>
                      ) : null}
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                        {editor ? null : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-lg border-gray-200 text-gray-700 hover:bg-gray-100"
                          onClick={() => void openExisting(row, "view")}
                        >
                          <Eye className="mr-1 size-3.5" />
                          View
                        </Button>
                        )}
                        <TabWrite tab="products">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-lg border-gray-200 text-gray-700 hover:bg-gray-100"
                          onClick={() => void openExisting(row, "edit")}
                        >
                          <Pencil className="mr-1 size-3.5" />
                          Edit
                        </Button>
                        </TabWrite>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
