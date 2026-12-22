import { useEffect, useState, type FormEvent } from "react"
import { Mail, Pencil, Phone, PlusCircle, Truck } from "lucide-react"

import { FormBusy, PageLoading } from "@/components/PlantLoader"
import { TabWrite } from "@/components/TabWrite"
import { Field, Notice, PageTitle } from "@/components/plant-ui"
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
import { api, errorMessage, peek, type Page } from "@/lib/api"
import { useFormBusy } from "@/lib/busy"
import { useRefreshWhenShown } from "@/lib/visible"

type Named = { id: string; name: string }
type Product = { id: string; product_name: string; category_id?: string }
type Supplier = {
  id: string
  supplier_company_name: string
  contact_person_name: string
  phone: string
  email: string
  gst_number: string | null
  address: string
  state?: string
  payment_terms?: string | null
  supply_kind: "materials" | "products" | "both"
  vendor_supply_type?: "RAW_MATERIAL" | "PART" | "BOTH"
  tax_handling_mode?: "GST_ONLY" | "NON_GST" | "BOTH"
  raw_material_ids: string[]
  product_ids: string[]
}

const emptyForm = {
  supplier_company_name: "",
  contact_person_name: "",
  phone: "",
  email: "",
  gst_number: "",
  address: "",
  state: "",
  payment_terms: "",
  supply_kind: "both" as Supplier["supply_kind"],
  vendor_supply_type: "BOTH" as "RAW_MATERIAL" | "PART" | "BOTH",
  tax_handling_mode: "GST_ONLY" as "GST_ONLY" | "NON_GST" | "BOTH",
  raw_material_ids: [] as string[],
  product_ids: [] as string[],
}

const selectClass =
  "h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 shadow-2xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"

export function SuppliersPage() {
  const [rows, setRows] = useState<Supplier[]>(
    () => peek<Page<Supplier>>("/api/suppliers?page=1&page_size=100")?.items ?? [],
  )
  const [materials, setMaterials] = useState<Named[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [units, setUnits] = useState<Named[]>([])
  const [materialCategories, setMaterialCategories] = useState<Named[]>([])
  const [productCategories, setProductCategories] = useState<Named[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(
    () => peek<Page<Supplier>>("/api/suppliers?page=1&page_size=100") === undefined,
  )
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [newMaterial, setNewMaterial] = useState(false)
  const [newProduct, setNewProduct] = useState(false)
  const [draftMaterial, setDraftMaterial] = useState({ name: "", category_id: "", measurement_unit_id: "" })
  const [draftProduct, setDraftProduct] = useState({ product_name: "", sku_number: "", category_id: "", measurement_unit_id: "" })
  const { busy, guard } = useFormBusy()
  const [focus, setFocus] = useState<string | null>(null)
  const [vendorTab, setVendorTab] = useState<"RAW_MATERIAL" | "PART">("RAW_MATERIAL")
  const [taxFilter, setTaxFilter] = useState<"all" | "GST_ONLY" | "NON_GST" | "BOTH">("all")
  const [orders, setOrders] = useState<{ id: string; supplier_id: string | null; status: string; updated_at?: string | null }[]>([])

  async function load() {
    try {
      const [supplierPage, materialPage, productPage, unitPage, materialCategoryPage, productCategoryPage] = await Promise.all([
        api<Page<Supplier>>("/api/suppliers?page=1&page_size=100"),
        api<Page<Named>>("/api/raw-materials/?page=1&page_size=500&brief=true"),
        api<Page<Product>>("/api/products?page=1&page_size=500&brief=true"),
        api<Page<Named>>("/api/measurement-units?page=1&page_size=100"),
        api<Page<Named>>("/api/raw-materials/categories?page=1&page_size=100"),
        api<Page<Named>>("/api/product-categories?page=1&page_size=100"),
      ])
      setRows(supplierPage.items)
      setOrders(await api<{ id: string; supplier_id: string | null; status: string; updated_at?: string | null }[]>("/api/purchase-orders"))
      setMaterials(materialPage.items)
      setProducts(productPage.items)
      setUnits(unitPage.items)
      setMaterialCategories(materialCategoryPage.items)
      setProductCategories(productCategoryPage.items)
      setDraftMaterial((current) => ({
        ...current,
        category_id: current.category_id || materialCategoryPage.items[0]?.id || "",
        measurement_unit_id: current.measurement_unit_id || unitPage.items[0]?.id || "",
      }))
      setDraftProduct((current) => ({
        ...current,
        category_id: current.category_id || productCategoryPage.items[0]?.id || "",
        measurement_unit_id: current.measurement_unit_id || unitPage.items[0]?.id || "",
      }))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load().catch((caught) => setError(errorMessage(caught)))
  }, [])
  useRefreshWhenShown("/suppliers", load, (caught) => setError(errorMessage(caught)))

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setShowForm(true)
  }

  function openEdit(row: Supplier) {
    setEditing(row)
    setForm({
      supplier_company_name: row.supplier_company_name,
      contact_person_name: row.contact_person_name,
      phone: row.phone,
      email: row.email,
      gst_number: row.gst_number ?? "",
      address: row.address,
      state: row.state ?? "",
      payment_terms: row.payment_terms ?? "",
      supply_kind: row.supply_kind,
      vendor_supply_type: row.vendor_supply_type ?? (row.supply_kind === "products" ? "PART" : row.supply_kind === "materials" ? "RAW_MATERIAL" : "BOTH"),
      tax_handling_mode: row.tax_handling_mode ?? "GST_ONLY",
      raw_material_ids: row.raw_material_ids,
      product_ids: row.product_ids,
    })
    setShowForm(true)
  }

  function setKind(supply_kind: Supplier["supply_kind"]) {
    setForm((current) => ({
      ...current,
      supply_kind,
      raw_material_ids: supply_kind === "products" ? [] : current.raw_material_ids,
      product_ids: supply_kind === "materials" ? [] : current.product_ids,
    }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError("")
    const body = {
      ...form,
      gst_number: form.gst_number || null,
      payment_terms: form.payment_terms || null,
      is_gst: Boolean(form.gst_number),
      raw_material_ids: form.supply_kind === "products" ? [] : form.raw_material_ids,
      product_ids: form.supply_kind === "materials" ? [] : form.product_ids,
    }
    await guard(async () => {
      setShowForm(false)
      try {
        if (editing) {
          await api(`/api/suppliers/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) })
        } else {
          await api("/api/suppliers", { method: "POST", body: JSON.stringify(body) })
        }
        setForm(emptyForm)
        setEditing(null)
        void load().catch((caught) => setError(errorMessage(caught)))
      } catch (caught) {
        setShowForm(true)
        setError(errorMessage(caught))
      }
    })
  }

  async function addMaterial() {
    if (!draftMaterial.name.trim() || !draftMaterial.category_id || !draftMaterial.measurement_unit_id) {
      setError("Name, category, and unit are required for a new raw material.")
      return
    }
    await guard(async () => {
      try {
        const created = await api<Named>("/api/raw-materials/", {
          method: "POST",
          body: JSON.stringify({
            name: draftMaterial.name.trim(),
            kind: "other",
            quantity: "0",
            alert_quantity: "0",
            measurement_unit_id: draftMaterial.measurement_unit_id,
            category_id: draftMaterial.category_id,
            supplier_id: null,
            price: "0",
            purchase_price: "0",
            description: null,
          }),
        })
        setForm((current) => ({ ...current, raw_material_ids: [...current.raw_material_ids, created.id] }))
        setDraftMaterial((current) => ({ ...current, name: "" }))
        setNewMaterial(false)
        void load().catch((caught) => setError(errorMessage(caught)))
      } catch (caught) {
        setError(errorMessage(caught))
      }
    })
  }

  async function addProduct() {
    if (!draftProduct.product_name.trim() || !draftProduct.sku_number.trim() || !draftProduct.category_id || !draftProduct.measurement_unit_id) {
      setError("Name, SKU, category, and unit are required for a new product.")
      return
    }
    await guard(async () => {
      try {
        const created = await api<Product>("/api/products", {
          method: "POST",
          body: JSON.stringify({
            product_name: draftProduct.product_name.trim(),
            sku_number: draftProduct.sku_number.trim(),
            product_type: "purchased",
            measurement_unit_id: draftProduct.measurement_unit_id,
            category_id: draftProduct.category_id,
            gst: false,
            gst_percent: 0,
            sale_price_without_gst: "0",
            alert_quantity: "0",
            quantity: "0",
            description: null,
          }),
        })
        setForm((current) => ({ ...current, product_ids: [...current.product_ids, created.id] }))
        setDraftProduct((current) => ({ ...current, product_name: "", sku_number: "" }))
        setNewProduct(false)
        void load().catch((caught) => setError(errorMessage(caught)))
      } catch (caught) {
        setError(errorMessage(caught))
      }
    })
  }

  function labels(ids: string[], options: { id: string; label: string }[]) {
    const names = ids.map((id) => options.find((option) => option.id === id)?.label).filter(Boolean)
    return names.length ? names.join(", ") : "None yet"
  }

  const materialOptions = materials.map((item) => ({ id: item.id, label: item.name }))
  const productOptions = products.map((item) => ({ id: item.id, label: item.product_name }))
  const visibleVendors = rows.filter((row) => {
    const kind = row.vendor_supply_type ?? (row.supply_kind === "products" ? "PART" : row.supply_kind === "materials" ? "RAW_MATERIAL" : "BOTH")
    const tax = row.tax_handling_mode ?? "GST_ONLY"
    return (kind === vendorTab || kind === "BOTH") && (taxFilter === "all" || tax === taxFilter)
  })

  return (
    <div className="space-y-6">
      <PageTitle
        title="Supplier Vendor Directory"
        hint="Record whether each supplier sells raw materials, products, or both."
        icon={Truck}
        badge={`${rows.length} Vendors`}
        action={
          <Dialog open={showForm} onOpenChange={setShowForm}>
            <TabWrite tab="suppliers">
            <DialogTrigger asChild>
              <Button
                type="button"
                className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs transition-all active:scale-[0.98]"
                onClick={openCreate}
              >
                <PlusCircle className="mr-1.5 size-4" />
                Register Supplier
              </Button>
            </DialogTrigger>
            </TabWrite>
            <DialogContent className="sm:max-w-3xl bg-white border-gray-200/90 shadow-xl">
              <FormBusy show={busy} />
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                    <Truck className="size-5" />
                  </div>
                  <DialogTitle className="text-lg font-bold text-gray-900">
                    {editing ? "Edit Supplier" : "Register New Supplier Partner"}
                  </DialogTitle>
                </div>
              </DialogHeader>
              <form className="mt-2 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
                <Field label="Supplier Company Name" required className="sm:col-span-2">
                  <Input
                    required
                    placeholder="e.g. Jindal Steel & Power Ltd"
                    value={form.supplier_company_name}
                    onChange={(event) => setForm({ ...form, supplier_company_name: event.target.value })}
                  />
                </Field>
                <Field label="Key Contact Person" required>
                  <Input
                    required
                    value={form.contact_person_name}
                    onChange={(event) => setForm({ ...form, contact_person_name: event.target.value })}
                  />
                </Field>
                <Field label="Contact Phone" required>
                  <Input required value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                </Field>
                <Field label="Email Address" required>
                  <Input
                    required
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                  />
                </Field>
                <Field label="GSTIN Number">
                  <Input value={form.gst_number} onChange={(event) => setForm({ ...form, gst_number: event.target.value })} />
                </Field>
                <Field label="Supply Type" required>
                  <select
                    className={selectClass}
                    value={form.vendor_supply_type}
                    onChange={(event) => {
                      const vendor_supply_type = event.target.value as "RAW_MATERIAL" | "PART" | "BOTH"
                      const supply_kind = vendor_supply_type === "PART" ? "products" : vendor_supply_type === "RAW_MATERIAL" ? "materials" : "both"
                      setForm({
                        ...form,
                        vendor_supply_type,
                        supply_kind,
                        raw_material_ids: supply_kind === "products" ? [] : form.raw_material_ids,
                        product_ids: supply_kind === "materials" ? [] : form.product_ids,
                      })
                    }}
                  >
                    <option value="RAW_MATERIAL">Raw Material</option>
                    <option value="PART">Part</option>
                    <option value="BOTH">Both</option>
                  </select>
                </Field>
                <Field label="Tax Mode" required>
                  <select className={selectClass} value={form.tax_handling_mode} onChange={(event) => setForm({ ...form, tax_handling_mode: event.target.value as "GST_ONLY" | "NON_GST" | "BOTH" })}>
                    <option value="GST_ONLY">GST</option>
                    <option value="NON_GST">Non-GST</option>
                    <option value="BOTH">Both</option>
                  </select>
                </Field>
                <Field label="What this supplier sells" required className="sm:col-span-2">
                  <select className={selectClass} value={form.supply_kind} onChange={(event) => setKind(event.target.value as Supplier["supply_kind"])}>
                    <option value="materials">Raw materials only</option>
                    <option value="products">Products only</option>
                    <option value="both">Raw materials and products</option>
                  </select>
                </Field>
                {form.supply_kind !== "products" ? (
                  <div className="space-y-3 sm:col-span-2">
                    <CatalogPicker
                      label="Raw materials we can buy"
                      options={materialOptions}
                      selected={form.raw_material_ids}
                      onChange={(raw_material_ids) => setForm({ ...form, raw_material_ids })}
                    />
                    <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50" onClick={() => setNewMaterial((open) => !open)}>
                      {newMaterial ? "Hide new raw material" : "Add a new raw material"}
                    </Button>
                    {newMaterial ? (
                      <div className="grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-5 sm:grid-cols-2">
                        <p className="text-base font-semibold text-gray-900 sm:col-span-2">New raw material</p>
                        <Field label="Name" required className="sm:col-span-2">
                          <Input value={draftMaterial.name} onChange={(event) => setDraftMaterial({ ...draftMaterial, name: event.target.value })} />
                        </Field>
                        <Field label="Category" required>
                          <select className={selectClass} value={draftMaterial.category_id} onChange={(event) => setDraftMaterial({ ...draftMaterial, category_id: event.target.value })}>
                            {materialCategories.map((category) => (
                              <option key={category.id} value={category.id}>{category.name}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Unit" required>
                          <select className={selectClass} value={draftMaterial.measurement_unit_id} onChange={(event) => setDraftMaterial({ ...draftMaterial, measurement_unit_id: event.target.value })}>
                            {units.map((unit) => (
                              <option key={unit.id} value={unit.id}>{unit.name}</option>
                            ))}
                          </select>
                        </Field>
                        <TabWrite tab="suppliers">
                        <Button type="button" className="rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold sm:col-span-2" disabled={busy} onClick={() => void addMaterial()}>
                          Save raw material and select it
                        </Button>
                        </TabWrite>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {form.supply_kind !== "materials" ? (
                  <div className="space-y-3 sm:col-span-2">
                    <CatalogPicker
                      label="Products we can buy"
                      options={productOptions}
                      selected={form.product_ids}
                      onChange={(product_ids) => setForm({ ...form, product_ids })}
                    />
                    <Button type="button" variant="outline" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50" onClick={() => setNewProduct((open) => !open)}>
                      {newProduct ? "Hide new product" : "Add a new product"}
                    </Button>
                    {newProduct ? (
                      <div className="grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-5 sm:grid-cols-2">
                        <p className="text-base font-semibold text-gray-900 sm:col-span-2">New product</p>
                        <Field label="Product name" required>
                          <Input value={draftProduct.product_name} onChange={(event) => setDraftProduct({ ...draftProduct, product_name: event.target.value })} />
                        </Field>
                        <Field label="SKU" required>
                          <Input value={draftProduct.sku_number} onChange={(event) => setDraftProduct({ ...draftProduct, sku_number: event.target.value })} />
                        </Field>
                        <Field label="Category" required>
                          <select className={selectClass} value={draftProduct.category_id} onChange={(event) => setDraftProduct({ ...draftProduct, category_id: event.target.value })}>
                            {productCategories.map((category) => (
                              <option key={category.id} value={category.id}>{category.name}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Unit" required>
                          <select className={selectClass} value={draftProduct.measurement_unit_id} onChange={(event) => setDraftProduct({ ...draftProduct, measurement_unit_id: event.target.value })}>
                            {units.map((unit) => (
                              <option key={unit.id} value={unit.id}>{unit.name}</option>
                            ))}
                          </select>
                        </Field>
                        <TabWrite tab="suppliers">
                        <Button type="button" className="rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold sm:col-span-2" disabled={busy} onClick={() => void addProduct()}>
                          Save product and select it
                        </Button>
                        </TabWrite>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <Field label="State" required>
                  <Input required value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} />
                </Field>
                <Field label="Payment terms">
                  <Input placeholder="Net 15" value={form.payment_terms} onChange={(event) => setForm({ ...form, payment_terms: event.target.value })} />
                </Field>
                <Field label="Plant / Billing Address" required className="sm:col-span-2">
                  <Input required value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
                </Field>
                <DialogFooter className="mt-3 flex items-center justify-end gap-2 border-t border-gray-100 pt-4 sm:col-span-2">
                  <Button type="button" variant="outline" className="border-gray-200 text-gray-700 hover:bg-gray-50" onClick={() => setShowForm(false)}>
                    Cancel
                  </Button>
                  <TabWrite tab="suppliers">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs"
                  >
                    Save Supplier
                  </Button>
                  </TabWrite>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {loading ? <PageLoading label="Loading suppliers" variant="table" cols={5} count={5} /> : null}

      {error ? <Notice variant="error">{error}</Notice> : null}

      <div className="flex flex-wrap gap-2">
        {([
          ["RAW_MATERIAL", "Raw Material Vendors"],
          ["PART", "Part Vendors"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`h-10 rounded-md px-3 text-sm font-medium ${vendorTab === id ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]"}`}
            onClick={() => setVendorTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <Field label="GST">
        <select
          className="h-10 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
          value={taxFilter}
          onChange={(event) => setTaxFilter(event.target.value as typeof taxFilter)}
        >
          <option value="all">All</option>
          <option value="GST_ONLY">GST</option>
          <option value="NON_GST">Non-GST</option>
          <option value="BOTH">Both</option>
        </select>
      </Field>

      {!loading ? (

      <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-700">Registered Vendor Accounts</span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Company Name</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Contact Person</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Direct Contact</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Supplies</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleVendors.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-gray-500">
                    {rows.length === 0 ? "No suppliers registered yet." : "No vendors match this view."}
                  </TableCell>
                </TableRow>
              ) : (
                visibleVendors.map((row) => {
                  const tax = row.tax_handling_mode ?? "GST_ONLY"
                  const taxLabel = tax === "BOTH" ? "Both" : tax === "NON_GST" ? "Non-GST" : "GST"
                  const taxTag = tax === "BOTH" ? "bg-blue-600/15 text-blue-700" : tax === "NON_GST" ? "bg-orange-500/15 text-orange-700" : "bg-green-600/15 text-green-700"
                  const rowHue = tax === "BOTH" ? "bg-blue-500/10" : tax === "NON_GST" ? "bg-orange-500/10" : "bg-green-500/10"
                  return (
                  <TableRow key={row.id} className={`border-gray-100 hover:bg-gray-50/80 ${rowHue}`}>
                    <TableCell className="font-semibold text-gray-900">
                      <div>
                        <button type="button" className="text-left hover:underline" onClick={() => setFocus(row.id)}>{row.supplier_company_name}</button>
                        <span className={`ml-2 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${taxTag}`}>{taxLabel}</span>
                        <p className="text-xs font-normal text-gray-500">{row.address}</p>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-gray-700">{row.contact_person_name}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 text-xs">
                        <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1.5 text-green-700 font-medium hover:underline">
                          <Phone className="size-3" />
                          {row.phone}
                        </a>
                        <a href={`mailto:${row.email}`} className="inline-flex items-center gap-1.5 text-gray-500 hover:text-gray-900">
                          <Mail className="size-3" />
                          {row.email}
                        </a>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs text-xs text-gray-600">
                      <p className="font-semibold capitalize text-gray-900">
                        {row.supply_kind === "both" ? "Materials and products" : row.supply_kind === "materials" ? "Raw materials" : "Products"}
                      </p>
                      <p>{(row.vendor_supply_type ?? "BOTH") === "BOTH" ? "Raw Material and Part" : row.vendor_supply_type === "PART" ? "Part" : "Raw Material"}</p>
                      {row.supply_kind !== "products" ? <p>Materials: {labels(row.raw_material_ids, materialOptions)}</p> : null}
                      {row.supply_kind !== "materials" ? <p>Products: {labels(row.product_ids, productOptions)}</p> : null}
                      {row.gst_number ? <p className="mt-1 font-mono text-green-700 font-medium">{row.gst_number}</p> : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <TabWrite tab="suppliers">
                      <Button type="button" variant="outline" size="sm" className="rounded-xl border-gray-200 text-gray-700 hover:bg-gray-50" onClick={() => openEdit(row)}>
                        <Pencil className="mr-1 size-3.5" />
                        Edit
                      </Button>
                      </TabWrite>
                    </TableCell>
                  </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      ) : null}
      {focus ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 text-sm">
          <p className="font-semibold">{rows.find((row) => row.id === focus)?.supplier_company_name}</p>
          <p className="mt-2 text-xs font-bold uppercase text-gray-500">Open purchase orders</p>
          <ul className="mt-1 text-xs text-gray-700">
            {orders.filter((order) => order.supplier_id === focus && !["delivered", "cancelled"].includes(order.status)).map((order) => (
              <li key={order.id}>{order.status} · {order.id.slice(0, 8)}</li>
            ))}
            {orders.filter((order) => order.supplier_id === focus && !["delivered", "cancelled"].includes(order.status)).length === 0 ? <li>None</li> : null}
          </ul>
          <p className="mt-3 text-xs text-gray-600">
            Last receipt: {orders.filter((order) => order.supplier_id === focus && order.status === "delivered")[0]?.id.slice(0, 8) ?? "none"}
          </p>
        </div>
      ) : null}
    </div>
  )
}

function CatalogPicker({
  label,
  options,
  selected,
  onChange,
}: {
  label: string
  options: { id: string; label: string }[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  function toggle(id: string) {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }

  return (
    <div className="sm:col-span-2">
      <p className="mb-1.5 text-sm font-medium text-gray-700">{label}</p>
      <div className="form-scroll max-h-44 space-y-1 overflow-auto rounded-xl border border-gray-200 bg-gray-50/50 p-2">
        {options.length === 0 ? (
          <p className="px-1 text-xs text-gray-500">Nothing to choose yet. You can link items after they are created.</p>
        ) : (
          options.map((option) => (
            <label key={option.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-gray-800 hover:bg-gray-100/80 cursor-pointer">
              <input type="checkbox" checked={selected.includes(option.id)} onChange={() => toggle(option.id)} className="rounded border-gray-300 text-green-600 focus:ring-green-500" />
              {option.label}
            </label>
          ))
        )}
      </div>
    </div>
  )
}
