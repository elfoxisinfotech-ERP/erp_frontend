import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import {
  CheckCircle2,
  Download,
  FileText,
  PackageCheck,
  PlusCircle,
  Send,
  Truck,
  UserRound,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { TabWrite } from "@/components/TabWrite"
import { CustomerFields, customerPayload, emptyCustomer } from "@/components/CustomerFields"
import { Link } from "react-router-dom"
import { PageLoading } from "@/components/PlantLoader"
import { Field, FilterPanel, Notice, PageTitle, SearchPill, SearchSelect, StatusBadge } from "@/components/plant-ui"
import { SlipUpload } from "@/components/SlipUpload"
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
import { canSeePrices } from "@/lib/access"
import { api, downloadFile, errorMessage, peek, plain, rupees, type Page } from "@/lib/api"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useRefreshWhenShown } from "@/lib/visible"

type Option = { id: string; label: string }
type Customer = { id: string; name: string }
type Product = {
  id: string
  product_name: string
  product_type: string
  available?: string | null
  quantity?: string | null
  measurement_unit_id?: string
  gst_percent?: number
  sale_price_without_gst?: string | null
  make_days?: number
  buy_days?: number
  ship_days?: number
  buffer_days?: number
}
type User = { id: string; first_name: string; last_name: string | null }
type Line = {
  id?: string
  product_id: string
  product_name?: string | null
  product_type?: string | null
  quantity: string
  held_quantity?: string
  unit_price?: string | null
  shortfall_choice?: string | null
  custom_unit?: string | null
  gst?: boolean
  source_purchase_order_id?: string | null
}
type Order = {
  id: string
  customer_name: string | null
  customer_address?: string | null
  status: string
  delivery_charge: string
  packaging_user_id: string | null
  packaging_name?: string | null
  notes?: string | null
  dispatch_by?: string | null
  gst_billing?: boolean
  transport_mode?: string | null
  driver_name?: string | null
  carrier_phone?: string | null
  vehicle_plate?: string | null
  receipt_attachment_id?: string | null
  invoice_id: string | null
  invoice_has_pdf: boolean
  invoice_total?: string | null
  invoice_amount_paid?: string | null
  last_whatsapp_status?: string | null
  last_whatsapp_sent_at?: string | null
  updated_at?: string | null
  job_due_at?: string | null
  blocked_material?: boolean
  blocked_problem?: boolean
  problem_reason?: string | null
  lines: Line[]
}
type Catalog = Option & {
  type: string
  available: number
  unitId: string
  gstPercent: number
  salePrice: string
  makeDays: number
  buyDays: number
  shipDays: number
  bufferDays: number
}
type FormLine = {
  key: string
  product_id: string
  quantity: string
  shortfall_choice: string
  custom_unit: string
  gst: boolean
}
type DraftLine = {
  line_id: string
  product_name: string
  quantity: string
  unit: string
  mrp: string
  catalog_price?: string
  gst_percent: string
}
type Draft = {
  customer_name: string
  customer_address: string
  customer_state: string
  customer_gst_number: string | null
  customer_phone: string
  delivery_charge: string
  same_state: boolean
  seller_name: string
  seller_gstin: string
  lines: DraftLine[]
  has_pdf: boolean
  invoice_id: string | null
  invoice_number: string | null
}
type Rate = { mrp: string; gst: string }
type SavedInvoice = { id: string; has_pdf: boolean; number?: string }
type BillMeta = {
  document_kind: string
  eway_bill_no: string
  transporter_name: string
  packing_charge: string
  reverse_charge: boolean
  show_balance: boolean
  payment_terms: string
  reference_text: string
  buyer_order_no: string
  irn: string
}
type Packing = { box_count: string; qty_per_box: string; bundle_note: string }
const emptyBillMeta: BillMeta = {
  document_kind: "BILL_OF_SUPPLY",
  eway_bill_no: "",
  transporter_name: "",
  packing_charge: "",
  reverse_charge: false,
  show_balance: false,
  payment_terms: "",
  reference_text: "",
  buyer_order_no: "",
  irn: "",
}

const STATUSES = [
  { id: "initiated", label: "Initiated", desc: "Order logged and stock reserved" },
  { id: "process", label: "In Process", desc: "Packaging staff is preparing the order" },
  { id: "in_delivery", label: "In Delivery", desc: "Left the plant and is on the way to the client" },
  { id: "delivered", label: "Delivered", desc: "Dispatched and removed from held stock" },
  { id: "cancelled", label: "Cancelled", desc: "Order voided. Held stock is released." },
]

function stage(status: string) {
  if (status === "open") return "initiated"
  if (status === "dispatched") return "delivered"
  return status
}

function billFileName(name: string | null) {
  const initials =
    (name || "Order")
      .split(/\s+/)
      .filter((word) => word.length > 2)
      .map((word) => word[0] ?? "")
      .join("")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase() || "SO"
  const today = new Date()
  const day = String(today.getDate()).padStart(2, "0")
  const month = String(today.getMonth() + 1).padStart(2, "0")
  const year = String(today.getFullYear())
  return `${initials}-${day}-${month}-${year}.pdf`
}

function paidInFull(order: { invoice_total?: string | null; invoice_amount_paid?: string | null }) {
  const total = Number(order.invoice_total || 0)
  const paid = Number(order.invoice_amount_paid || 0)
  return total > 0 && paid >= total
}

function salesStage(order: { status: string; invoice_total?: string | null; invoice_amount_paid?: string | null }) {
  if (stage(order.status) === "cancelled") return "cancelled"
  if (paidInFull(order)) return "payment_complete"
  if (stage(order.status) === "delivered") return "delivered"
  return "open"
}

function OrderFlow({ status, salesDesk = false, paid = false }: { status: string; salesDesk?: boolean; paid?: boolean }) {
  const steps = salesDesk
    ? [
        { id: "delivered", label: "Delivered", desc: "The order has left the plant." },
        { id: "payment_complete", label: "Payment Complete", desc: "The invoice is paid in full." },
      ]
    : STATUSES.filter((step) => step.id !== "cancelled")
  const current = salesDesk
    ? paid
      ? 1
      : stage(status) === "delivered"
        ? 0
        : -1
    : steps.findIndex((step) => step.id === stage(status))
  const cancelled = stage(status) === "cancelled"
  return (
    <ol className="flex flex-wrap items-center gap-1 border-b border-gray-100 bg-white px-5 py-2">
      {cancelled ? <li className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-rose-700">Cancelled</li> : null}
      {steps.map((step, index) => {
        const reached = !cancelled && index <= current
        const active = !cancelled && index === current
        return (
          <li key={step.id} className="flex items-center gap-1">
            <span
              title={step.desc}
              className={cn(
                "px-1.5 py-0.5 text-[10px] font-semibold",
                active && "bg-gray-900 text-white",
                reached && !active && "text-gray-900",
                !reached && "text-gray-400",
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 ? <span className="text-[10px] text-gray-300">→</span> : null}
          </li>
        )
      })}
    </ol>
  )
}

function blankLine(productId = ""): FormLine {
  return { key: crypto.randomUUID(), product_id: productId, quantity: "1", shortfall_choice: "make", custom_unit: "", gst: true }
}

export function SalesPage({ desk = "sales" }: { desk?: "sales" | "dispatch" }) {
  const { user, canEditTab } = useAuth()
  const writeTab = desk === "dispatch" ? "dispatch" : "sales"
  const salesDesk = desk === "sales"
  const prices = canSeePrices(user?.role_name)
  const [orders, setOrders] = useState<Order[]>(() => peek<Order[]>("/api/sales/orders") ?? [])
  const [customers, setCustomers] = useState<Option[]>([])
  const [products, setProducts] = useState<Catalog[]>([])
  const [people, setPeople] = useState<Option[]>([])
  const [packagingIds, setPackagingIds] = useState<Set<string>>(new Set())
  const [unitNames, setUnitNames] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(() => peek<Order[]>("/api/sales/orders") === undefined)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [goodsFilter, setGoodsFilter] = useState("all")
  const [clientOpen, setClientOpen] = useState(false)
  const [clientForm, setClientForm] = useState(emptyCustomer)
  const [clientError, setClientError] = useState("")
  const [productKey, setProductKey] = useState<string | null>(null)
  const [productError, setProductError] = useState("")
  const [units, setUnits] = useState<Option[]>([])
  const [categories, setCategories] = useState<Option[]>([])
  const [productDraft, setProductDraft] = useState({
    product_name: "",
    sku_number: "",
    product_type: "purchased",
    hsn_code: "",
    gst_percent: "18",
    sale_price_without_gst: "0",
    alert_quantity: "0",
    measurement_unit_id: "",
    category_id: "",
  })
  const [kept, setKept] = useState<string[]>([])
  const [savingId, setSavingId] = useState<string | null>(null)
  const [whatsappFor, setWhatsappFor] = useState<string | null>(null)
  const [whatsappPreview, setWhatsappPreview] = useState<{
    route_label: string
    masked_number: string
    document_number: string
    document_label: string
  } | null>(null)
  const [whatsappBusy, setWhatsappBusy] = useState(false)
  const saving = useRef(new Set<string>())
  const [showCreate, setShowCreate] = useState(false)
  const [billFor, setBillFor] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [rates, setRates] = useState<Record<string, Rate>>({})
  const [billMeta, setBillMeta] = useState<BillMeta>(emptyBillMeta)
  const [packing, setPacking] = useState<Record<string, Packing>>({})
  const [billReady, setBillReady] = useState<SavedInvoice | null>(null)
  const [form, setForm] = useState({
    customer_id: "",
    packaging_user_id: "",
    notes: "",
    turnaround: "7",
    dispatch_by: "",
    transport_mode: "truck",
    driver_name: "",
    carrier_phone: "",
    vehicle_plate: "",
    pickup_user_id: "",
  })
  const [purchaseOrders, setPurchaseOrders] = useState<{ id: string; supplier_name: string | null; stock_received: boolean; lines: { product_id: string | null; quantity: string }[] }[]>([])
  const [sources, setSources] = useState<Record<string, string>>({})
  const [lines, setLines] = useState<FormLine[]>(() => [blankLine()])

  async function load() {
    try {
    const [orderRows, customerPage, productPage, userPage, unitPage, categoryPage] = await Promise.all([
      api<Order[]>("/api/sales/orders"),
      api<Page<Customer>>("/api/customers/?page=1&page_size=100"),
      api<Page<Product>>("/api/products?page=1&page_size=200"),
      api<User[]>("/api/users/options"),
      api<Page<{ id: string; name: string; abbreviation?: string | null }>>("/api/measurement-units?page=1&page_size=100"),
      canEditTab("sales") ? api<Page<{ id: string; name: string }>>("/api/product-categories?page=1&page_size=100") : Promise.resolve(null),
    ])
    setUnitNames(Object.fromEntries(unitPage.items.map((item) => [item.id, item.abbreviation || item.name])))
    setUnits(unitPage.items.map((item) => ({ id: item.id, label: item.abbreviation ? `${item.name} (${item.abbreviation})` : item.name })))
    if (categoryPage) setCategories(categoryPage.items.map((item) => ({ id: item.id, label: item.name })))
    setOrders(orderRows)
    const customerOptions = customerPage.items.map((item) => ({ id: item.id, label: item.name }))
    const productOptions: Catalog[] = productPage.items.map((item) => ({
      id: item.id,
      label: item.product_name,
      type: item.product_type,
      available: Number(item.available ?? item.quantity ?? 0),
      unitId: item.measurement_unit_id || "",
      gstPercent: item.gst_percent ?? 0,
      salePrice: item.sale_price_without_gst || "0",
      makeDays: item.make_days ?? 7,
      buyDays: item.buy_days ?? 7,
      shipDays: item.ship_days ?? 2,
      bufferDays: item.buffer_days ?? 2,
    }))
    const peopleOptions = userPage.map((item) => ({
      id: item.id,
      label: [item.first_name, item.last_name].filter(Boolean).join(" "),
    }))
    setCustomers(customerOptions)
    setProducts(productOptions)
    setPeople(peopleOptions)
    void Promise.all([
      api<Page<{ id: string; name: string }>>("/api/operations?page=1&page_size=100"),
      api<Page<{ operation_id: string; user_id: string }>>("/api/user-operations?page=1&page_size=200"),
    ]).then(([ops, links]) => {
      const packaging = ops.items.find((item) => item.name.trim().toLowerCase() === "packaging")
      if (!packaging) return
      const ids = links.items.filter((row) => row.operation_id === packaging.id).map((row) => row.user_id)
      if (ids.length) setPackagingIds(new Set(ids))
    }).catch(() => {})
    setForm((current) => ({
      ...current,
      customer_id: current.customer_id || customerOptions[0]?.id || "",
      packaging_user_id: current.packaging_user_id || peopleOptions[0]?.id || "",
    }))
    setLines((current) =>
      current.map((line) => ({ ...line, product_id: line.product_id || productOptions[0]?.id || "" })),
    )
    setError("")
    void api<typeof purchaseOrders>("/api/purchase-orders").then(setPurchaseOrders).catch(() => {})
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load().catch((caught) => setError(errorMessage(caught)))
  }, [])
  useRefreshWhenShown(desk === "dispatch" ? "/dispatch" : "/sales", load, (caught) => setError(errorMessage(caught)))

  const packerName = (id: string | null) => people.find((item) => item.id === id)?.label

  function chooseStatus(next: string) {
    setStatusFilter(next)
    setKept([])
  }

  function remember(id: string) {
    setKept((current) => (current.includes(id) ? current : [...current, id]))
  }

  async function createClient() {
    setClientError("")
    try {
      const saved = await api<Customer>("/api/customers/", { method: "POST", body: JSON.stringify(customerPayload(clientForm)) })
      setCustomers((current) => [{ id: saved.id, label: saved.name }, ...current])
      setForm((current) => ({ ...current, customer_id: saved.id }))
      setClientForm(emptyCustomer)
      setClientOpen(false)
    } catch (caught) {
      setClientError(errorMessage(caught))
    }
  }

  async function createProduct(lineKey: string) {
    setProductError("")
    if (!productDraft.product_name || !productDraft.sku_number || !productDraft.measurement_unit_id || !productDraft.category_id) {
      setProductError("Name, SKU, unit, and category are required.")
      return
    }
    const gstPercent = Number(productDraft.gst_percent || 0)
    try {
      const saved = await api<Product>("/api/products", {
        method: "POST",
        body: JSON.stringify({
          ...productDraft,
          gst: gstPercent > 0,
          gst_percent: gstPercent,
          sale_price_without_gst: productDraft.sale_price_without_gst.trim() || "0",
          alert_quantity: productDraft.alert_quantity.trim() || "0",
          description: null,
        }),
      })
      setProducts((current) => [...current, {
        id: saved.id,
        label: saved.product_name,
        type: saved.product_type,
        available: Number(saved.quantity || 0),
        unitId: saved.measurement_unit_id || "",
        gstPercent: saved.gst_percent ?? 0,
        salePrice: saved.sale_price_without_gst || "0",
        makeDays: saved.make_days ?? 7,
        buyDays: saved.buy_days ?? 7,
        shipDays: saved.ship_days ?? 2,
        bufferDays: saved.buffer_days ?? 2,
      }])
      setLines((current) => current.map((line) => (line.key === lineKey ? { ...line, product_id: saved.id } : line)))
      setProductKey(null)
    } catch (caught) {
      setProductError(errorMessage(caught))
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    setError("")
    if (form.transport_mode === "truck" && (!form.vehicle_plate.trim() || !form.driver_name.trim())) {
      setError("A truck needs the licence plate and the driver's name.")
      return
    }
    if (form.transport_mode === "handcart" && (!form.driver_name.trim() || !form.carrier_phone.trim())) {
      setError("A hand cart needs the person's name and phone.")
      return
    }
    if (form.transport_mode === "staff_vehicle" && !form.pickup_user_id) {
      setError("Choose the staff member who will take the company vehicle.")
      return
    }
    const short = lines.find((line) => {
      const product = products.find((item) => item.id === line.product_id)
      return product && Number(line.quantity) > product.available && !line.shortfall_choice
    })
    if (short) {
      setError("Choose make or buy for every line that is short of stock.")
      return
    }
    try {
      const created = await api<Order>("/api/sales/orders", {
        method: "POST",
        body: JSON.stringify({
          customer_id: form.customer_id,
          notes: form.notes || null,
          packaging_user_id: form.packaging_user_id || null,
          turnaround_days: form.turnaround === "custom" ? null : Number(form.turnaround),
          dispatch_by: form.turnaround === "custom" ? (form.dispatch_by ? new Date(form.dispatch_by).toISOString() : null) : new Date(Date.now() + Number(form.turnaround) * 86400000).toISOString(),
          transport_mode: form.transport_mode,
          driver_name: form.driver_name.trim() || null,
          carrier_phone: form.carrier_phone.trim() || null,
          vehicle_plate: form.transport_mode === "handcart" ? null : form.vehicle_plate.trim().toUpperCase() || null,
          pickup_user_id: form.pickup_user_id || null,
          lines: lines.map((line) => {
            const product = products.find((item) => item.id === line.product_id)
            const gap = product ? Number(line.quantity) - product.available : 0
            return {
              product_id: line.product_id,
              quantity: line.quantity,
              custom_unit: line.custom_unit.trim() || null,
              gst: line.gst,
              shortfall_choice: gap > 0 ? line.shortfall_choice : null,
            }
          }),
        }),
      })
      setOrders((current) => [created, ...current])
      setShowCreate(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function openInvoice(order: Order) {
    setError("")
    try {
      const next = await api<Draft>(`/api/sales/orders/${order.id}/invoice-draft`)
      const seeded: Record<string, Rate> = {}
      for (const line of next.lines) {
        seeded[line.line_id] = { mrp: line.mrp, gst: String(Number(line.gst_percent)) }
      }
      setRates(seeded)
      setDraft(next)
      setBillMeta({ ...emptyBillMeta, document_kind: order.gst_billing === false ? "BILL_OF_SUPPLY" : "TAX_INVOICE" })
      setPacking({})
      setBillReady(null)
      setBillFor(order.id)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function createBill(event: FormEvent) {
    event.preventDefault()
    if (!billFor || !draft) return
    setError("")
    const orderId = billFor
    try {
      const saved = await api<SavedInvoice>(`/api/sales/orders/${orderId}/invoice`, {
        method: "POST",
        body: JSON.stringify({
          document_kind: billMeta.document_kind,
          eway_bill_no: billMeta.eway_bill_no,
          transporter_name: billMeta.transporter_name,
          packing_charge: billMeta.packing_charge || "0",
          reverse_charge: billMeta.reverse_charge,
          show_balance: billMeta.show_balance,
          payment_terms: billMeta.payment_terms,
          reference_text: billMeta.reference_text,
          buyer_order_no: billMeta.buyer_order_no,
          irn: billMeta.irn,
          copies: 2,
          lines: draft.lines.map((line) => ({
            line_id: line.line_id,
            mrp: rates[line.line_id]?.mrp,
            gst_percent: orders.find((row) => row.id === orderId)?.gst_billing === false ? "0" : rates[line.line_id]?.gst,
            box_count: packing[line.line_id]?.box_count ? Number(packing[line.line_id].box_count) : null,
            qty_per_box: packing[line.line_id]?.qty_per_box || null,
            bundle_note: packing[line.line_id]?.bundle_note || null,
          })),
        }),
      })
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId ? { ...order, invoice_id: saved.id, invoice_has_pdf: saved.has_pdf } : order,
        ),
      )
      setBillReady(saved)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  function money(value: number) {
    return Math.round(value * 100) / 100
  }

  const preview = draft
    ? draft.lines.reduce(
        (total, line) => {
          const amount = money(Number(line.quantity) * Number(rates[line.line_id]?.mrp || 0))
          const tax = money(amount * Number(rates[line.line_id]?.gst || 0) / 100)
          const cgst = draft.same_state ? money(tax / 2) : 0
          const sgst = draft.same_state ? money(tax - cgst) : 0
          return {
            taxable: money(total.taxable + amount),
            cgst: money(total.cgst + cgst),
            sgst: money(total.sgst + sgst),
            igst: money(total.igst + (draft.same_state ? 0 : tax)),
          }
        },
        { taxable: 0, cgst: 0, sgst: 0, igst: 0 },
      )
    : null
  const previewTotal = preview
    ? money(preview.taxable + preview.cgst + preview.sgst + preview.igst + Number(draft?.delivery_charge || 0) + Number(billMeta.packing_charge || 0))
    : 0

  async function advance(order: Order, next: string) {
    if (next === "delivered" && order.lines.some((line) => line.product_type === "purchased" && !(sources[line.id ?? ""] || line.source_purchase_order_id))) {
      setError("Choose the purchase this traded item came from")
      return
    }
    if (saving.current.has(order.id)) return
    setError("")
    saving.current.add(order.id)
    setSavingId(order.id)
    try {
      const updated =
        next === "delivered"
          ? await api<Order>(`/api/sales/orders/${order.id}`, {
              method: "PATCH",
              body: JSON.stringify({
                status: "delivered",
                sources: order.lines
                  .filter((line) => line.product_type === "purchased" && line.id)
                  .map((line) => ({ line_id: line.id, source_purchase_order_id: sources[line.id!] || line.source_purchase_order_id })),
              }),
            })
          : await api<Order>(`/api/sales/orders/${order.id}`, {
              method: "PATCH",
              body: JSON.stringify({ status: next }),
            })
      remember(updated.id)
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)))
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      saving.current.delete(order.id)
      setSavingId((current) => (current === order.id ? null : current))
    }
  }

  async function saveReceipt(order: Order, attachmentId: string) {
    setError("")
    try {
      const saved = await api<Order>(`/api/sales/orders/${order.id}/receipt`, {
        method: "POST",
        body: JSON.stringify({ attachment_id: attachmentId }),
      })
      remember(saved.id)
      setOrders((rows) => rows.map((row) => (row.id === saved.id ? saved : row)))
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function sendChallan(order: Order) {
    if (whatsappBusy) return
    setWhatsappBusy(true)
    try {
      const preview = await api<{ document_label: string; document_number: string; route_label: string; masked_number: string }>(
        `/api/sales/orders/${order.id}/challan-whatsapp`,
      )
      if (!window.confirm(`${preview.document_label} ${preview.document_number} goes to ${preview.route_label} ${preview.masked_number}.`)) return
      await api(`/api/sales/orders/${order.id}/challan-whatsapp`, {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      })
      toast.success("Challan sent on WhatsApp")
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setWhatsappBusy(false)
    }
  }

  async function openWhatsApp(order: Order) {
    if (!order.invoice_id || whatsappBusy) return
    setWhatsappBusy(true)
    try {
      const preview = await api<{
        route_label: string
        masked_number: string
        document_number: string
        document_label: string
      }>(`/api/invoices/${order.invoice_id}/whatsapp`)
      setWhatsappFor(order.id)
      setWhatsappPreview(preview)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWhatsappBusy(false)
    }
  }

  async function confirmWhatsApp() {
    const order = orders.find((row) => row.id === whatsappFor)
    if (!order?.invoice_id || !whatsappPreview || whatsappBusy) return
    setWhatsappBusy(true)
    try {
      const saved = await api<{ status: string; sent_at: string | null }>(`/api/invoices/${order.invoice_id}/whatsapp`, {
        method: "POST",
        body: JSON.stringify({ confirm: true, resend: false }),
      })
      setOrders((rows) =>
        rows.map((row) =>
          row.id === order.id
            ? { ...row, last_whatsapp_status: saved.status, last_whatsapp_sent_at: saved.sent_at }
            : row,
        ),
      )
      toast.success(`${whatsappPreview.document_label} ${whatsappPreview.document_number} sent on WhatsApp`)
      setWhatsappFor(null)
      setWhatsappPreview(null)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWhatsappBusy(false)
    }
  }

  function whatsappStatusLabel(status: string) {
    if (status === "DELIVERED") return "Delivered"
    if (status === "READ") return "Read"
    if (status === "FAILED") return "Failed"
    if (status === "SENDING") return "Sending"
    return "Sent"
  }

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return orders.filter((order) => {
      const current = salesDesk ? salesStage(order) : stage(order.status)
      const matchesStatus = statusFilter === "all" || current === statusFilter || kept.includes(order.id)
      if (!matchesStatus) return false
      const traded = order.lines.some((line) => line.product_type === "purchased")
      if (goodsFilter === "traded" && !traded) return false
      if (goodsFilter === "made" && traded) return false
      if (!query) return true
      const packer = (order.packaging_name || packerName(order.packaging_user_id) || "").toLowerCase()
      const haystack = [order.customer_name, packer, order.notes, ...order.lines.map((line) => line.product_name)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [orders, statusFilter, goodsFilter, searchQuery, kept, people, salesDesk])

  const counts = useMemo(() => {
    const of = (id: string) => orders.filter((order) => (salesDesk ? salesStage(order) : stage(order.status)) === id).length
    return {
      total: orders.length,
      initiated: of("initiated"),
      process: of("process"),
      inDelivery: of("in_delivery"),
      delivered: of("delivered"),
      paymentComplete: of("payment_complete"),
      cancelled: of("cancelled"),
    }
  }, [orders, salesDesk])

  return (
    <div className="space-y-6">
      <PageTitle
        title={salesDesk ? "Sales Orders" : "Dispatch"}
        hint={salesDesk ? "Log incoming orders, raise the invoice, download the PDF, and send that invoice on WhatsApp. Dispatch and the challan photo sit on the Dispatch tab." : "Transport challans linked to a sales order. Upload the challan photo or PDF, then send it on WhatsApp."}
        guide={[
          {
            heading: "How an order moves",
            items: salesDesk
              ? [
                  { label: "Delivered", detail: "The order has left the plant. Packing and the challan sit on Dispatch." },
                  { label: "Payment Complete", detail: "The invoice is paid in full." },
                  { label: "Cancelled", detail: "The order is voided and the hold is released." },
                ]
              : [
                  { label: "Initiated", detail: "The order is logged and the quantity is held for this client." },
                  { label: "In Process", detail: "The assigned packer is preparing the goods. Start packing moves an order here." },
                  { label: "In Delivery", detail: "The goods have left the plant. Step back returns the order to packing, and the hold stays." },
                  { label: "Delivered", detail: "The challan photo or PDF marks the order delivered." },
                  { label: "Cancelled", detail: "The order is voided and the hold is released." },
                ],
          },
          {
            heading: "The card",
            items: [
              { label: "Client and packer", detail: "Each card shows the client, who is packing the order, and every product on it." },
              { label: "Tabs", detail: "A status change stays on the current tab until you switch tabs." },
            ],
          },
          {
            heading: "Invoice",
            items: [
              { label: "Always available", detail: "Invoice opens in every status, including before the order is dispatched." },
              { label: "Price", detail: "Each line is filled from the catalog price and can be changed before the bill is saved." },
              { label: "Tax", detail: "GST, taxable value, and the total update as the price changes." },
              { label: "Update", detail: "Saving again replaces the bill that is already on the order." },
            ],
          },
        ]}
        icon={FileText}
        badge={`${orders.length} Orders`}
        action={
          salesDesk ? (
          <div className="flex flex-wrap items-center gap-2">
          <TabWrite tab={writeTab}>
          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button
                type="button"
                className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs transition-all active:scale-[0.98]"
              >
                <PlusCircle className="mr-1.5 size-4" />
                New Sales Order
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl bg-white border-gray-200/90 shadow-xl">
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                    <FileText className="size-5" />
                  </div>
                  <DialogTitle className="text-lg font-bold text-gray-900">Create Customer Sales Order</DialogTitle>
                </div>
              </DialogHeader>
              <form className="mt-2 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void create(event)}>
                {error ? <div className="sm:col-span-2"><Notice variant="error">{error}</Notice></div> : null}
                <SearchSelect
                  label="Customer Client"
                  options={customers}
                  value={form.customer_id}
                  onChange={(customer_id) => setForm({ ...form, customer_id })}
                  required
                />
                <div className="sm:col-span-2">
                  <Button type="button" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => setClientOpen((open) => !open)}>
                    {clientOpen ? "Hide client form" : "+ Add a New Client"}
                  </Button>
                  {clientOpen ? (
                    <div className="mt-3 grid gap-3 rounded-2xl border border-gray-200 p-3 sm:grid-cols-2">
                      <CustomerFields form={clientForm} onChange={setClientForm} />
                      {clientError ? <p className="text-xs text-rose-700 sm:col-span-2">{clientError}</p> : null}
                      <TabWrite tab={writeTab}>
                      <Button type="button" className="rounded-xl bg-green-600 text-white sm:col-span-2" onClick={() => void createClient()}>
                        Save & Select Client
                      </Button>
                      </TabWrite>
                    </div>
                  ) : null}
                </div>
                <SearchSelect
                  label="Packaging staff"
                  options={packagingIds.size ? people.filter((person) => packagingIds.has(person.id)) : people}
                  value={form.packaging_user_id}
                  onChange={(packaging_user_id) => setForm({ ...form, packaging_user_id })}
                />
                <div className="grid gap-3 sm:col-span-2">
                  {lines.map((line, index) => {
                    const product = products.find((item) => item.id === line.product_id)
                    const unit = product ? unitNames[product.unitId] || "" : ""
                    const gap = product ? Math.max(0, Number(line.quantity) - product.available) : 0
                    const makeCenter = product ? product.makeDays + product.shipDays : 0
                    const buyCenter = product ? product.buyDays + product.shipDays : 0
                    const buffer = product?.bufferDays ?? 2
                    const range = (center: number) => `${Math.max(0, center - buffer)}–${center + buffer} days`
                    return (
                      <div key={line.key} className="grid gap-3 rounded-xl border border-gray-200 bg-white p-3 sm:grid-cols-2">
                        <SearchSelect
                          label={index === 0 ? "Product" : `Product ${index + 1}`}
                          options={products}
                          value={line.product_id}
                          onChange={(product_id) =>
                            setLines((current) => current.map((item) => (item.key === line.key ? { ...item, product_id } : item)))
                          }
                          required
                        />
                          <div className="sm:col-span-2">
                            <TabWrite tab={writeTab}>
                            <Button type="button" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => setProductKey(productKey === line.key ? null : line.key)}>
                              {productKey === line.key ? "Hide product form" : "+ New product"}
                            </Button>
                            </TabWrite>
                            {productKey === line.key ? (
                              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                <Field label="Product Name" required><Input value={productDraft.product_name} onChange={(event) => setProductDraft({ ...productDraft, product_name: event.target.value })} /></Field>
                                <Field label="SKU" required><Input value={productDraft.sku_number} onChange={(event) => setProductDraft({ ...productDraft, sku_number: event.target.value })} /></Field>
                                <Field label="Sourcing Type">
                                  <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={productDraft.product_type} onChange={(event) => setProductDraft({ ...productDraft, product_type: event.target.value })}>
                                    <option value="purchased">Purchased</option>
                                    <option value="manufactured">Manufactured</option>
                                    <option value="both">Both</option>
                                  </select>
                                </Field>
                                <Field label="HSN"><Input value={productDraft.hsn_code} onChange={(event) => setProductDraft({ ...productDraft, hsn_code: event.target.value })} /></Field>
                                <Field label="GST %"><Input value={productDraft.gst_percent} onChange={(event) => setProductDraft({ ...productDraft, gst_percent: event.target.value })} /></Field>
                                <Field label="Unit" required>
                                  <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={productDraft.measurement_unit_id} onChange={(event) => setProductDraft({ ...productDraft, measurement_unit_id: event.target.value })}>
                                    <option value="">Choose</option>
                                    {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
                                  </select>
                                </Field>
                                <Field label="Category" required>
                                  <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={productDraft.category_id} onChange={(event) => setProductDraft({ ...productDraft, category_id: event.target.value })}>
                                    <option value="">Choose</option>
                                    {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                                  </select>
                                </Field>
                                {prices ? <Field label="Sale Price"><Input value={productDraft.sale_price_without_gst} onChange={(event) => setProductDraft({ ...productDraft, sale_price_without_gst: event.target.value })} /></Field> : null}
                                <Field label="Alert Qty"><Input value={productDraft.alert_quantity} onChange={(event) => setProductDraft({ ...productDraft, alert_quantity: event.target.value })} /></Field>
                                {productError ? <p className="text-xs text-rose-700 sm:col-span-2">{productError}</p> : null}
                                <TabWrite tab={writeTab}>
                                <Button type="button" className="rounded-xl bg-green-600 text-white" onClick={() => void createProduct(line.key)}>Save & Select Product</Button>
                                </TabWrite>
                              </div>
                            ) : null}
                          </div>
                        <Field label="Quantity" required>
                          <Input
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={line.quantity}
                            onChange={(event) =>
                              setLines((current) =>
                                current.map((item) => (item.key === line.key ? { ...item, quantity: event.target.value } : item)),
                              )
                            }
                          />
                        </Field>
                        <p className="self-end pb-2 text-sm font-medium text-gray-700">
                          {line.quantity || "0"} {unit}
                          {product ? ` · ${plain(product.available)} ${unit} free` : ""}
                        </p>
                        <Field label="Custom unit for this order">
                          <Input
                            value={line.custom_unit}
                            placeholder="Optional label, only on this line"
                            onChange={(event) =>
                              setLines((current) => current.map((item) => (item.key === line.key ? { ...item, custom_unit: event.target.value } : item)))
                            }
                          />
                        </Field>
                        <Field label="Tax on this line">
                          <select
                            className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm"
                            value={line.gst ? "gst" : "non"}
                            onChange={(event) =>
                              setLines((current) => current.map((item) => (item.key === line.key ? { ...item, gst: event.target.value === "gst" } : item)))
                            }
                          >
                            <option value="non">Non-GST</option>
                            <option value="gst">GST {product ? `${plain(product.gstPercent)}% on top` : ""}</option>
                          </select>
                        </Field>
                        {gap > 0 && product ? (
                          <div className="grid gap-2 sm:col-span-2">
                            <p className="text-xs text-gray-600">
                              Short by {plain(gap)} {unit}. Make in-house {range(makeCenter)}. Buy and resell {range(buyCenter)}.
                            </p>
                            <Field label="Path for the missing quantity">
                              <select
                                className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900"
                                value={line.shortfall_choice}
                                onChange={(event) =>
                                  setLines((current) =>
                                    current.map((item) =>
                                      item.key === line.key ? { ...item, shortfall_choice: event.target.value } : item,
                                    ),
                                  )
                                }
                              >
                                <option value="make">Make in-house ({range(makeCenter)})</option>
                                <option value="buy">Buy and resell ({range(buyCenter)})</option>
                              </select>
                            </Field>
                          </div>
                        ) : null}
                        {lines.length > 1 ? (
                          <div className="flex items-end">
                            <Button
                              type="button"
                              variant="outline"
                              className="border-gray-200 text-gray-700"
                              onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                            >
                              Remove product
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-self-start border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                    onClick={() => setLines((current) => [...current, blankLine(products[0]?.id || "")])}
                  >
                    <PlusCircle className="mr-1.5 size-4" />
                    Add another product
                  </Button>
                </div>
                <Field label="Dispatch in">
                  <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={form.turnaround} onChange={(event) => setForm({ ...form, turnaround: event.target.value })}>
                    <option value="7">7 days</option>
                    <option value="10">10 days</option>
                    <option value="custom">Custom</option>
                  </select>
                </Field>
                {form.turnaround === "custom" ? (
                  <Field label="Dispatch by">
                    <Input type="datetime-local" value={form.dispatch_by} onChange={(event) => setForm({ ...form, dispatch_by: event.target.value })} />
                  </Field>
                ) : null}
                <Field label="How it travels">
                  <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={form.transport_mode} onChange={(event) => setForm({ ...form, transport_mode: event.target.value })}>
                    <option value="truck">Truck</option>
                    <option value="handcart">Hand cart</option>
                    <option value="staff_vehicle">Staff vehicle</option>
                  </select>
                </Field>
                {form.transport_mode !== "handcart" ? (
                  <Field label="Licence plate" required={form.transport_mode === "truck"} hint={form.transport_mode === "staff_vehicle" ? "Optional" : undefined}>
                    <Input value={form.vehicle_plate} onChange={(event) => setForm({ ...form, vehicle_plate: event.target.value.toUpperCase() })} />
                  </Field>
                ) : null}
                {form.transport_mode === "staff_vehicle" ? (
                  <Field label="Staff member">
                    <select className="h-9 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm" value={form.pickup_user_id} onChange={(event) => setForm({ ...form, pickup_user_id: event.target.value })}>
                      <option value="">Choose staff</option>
                      {people.map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}
                    </select>
                  </Field>
                ) : (
                  <Field label={form.transport_mode === "truck" ? "Driver name" : "Person name"} required>
                    <Input value={form.driver_name} onChange={(event) => setForm({ ...form, driver_name: event.target.value })} />
                  </Field>
                )}
                {form.transport_mode === "handcart" ? (
                  <Field label="Phone" required>
                    <Input value={form.carrier_phone} onChange={(event) => setForm({ ...form, carrier_phone: event.target.value })} />
                  </Field>
                ) : null}
                <Field label="Order Instructions" className="sm:col-span-2">
                  <Input
                    placeholder="e.g. Export bubble packaging"
                    value={form.notes}
                    onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  />
                </Field>

                <DialogFooter className="mt-3 flex items-center justify-end gap-2 sm:col-span-2 border-t border-gray-100 pt-4">
                  <Button type="button" variant="outline" className="border-gray-200 hover:bg-gray-50 text-gray-700" onClick={() => setShowCreate(false)}>
                    Cancel
                  </Button>
                  <TabWrite tab={writeTab}>
                  <Button
                    type="submit"
                    className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs"
                  >
                    Confirm & Reserve Stock
                  </Button>
                  </TabWrite>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          </TabWrite>
          </div>
          ) : null
        }
      />

      {error ? <Notice variant="error">{error}</Notice> : null}

      <div className="flex flex-wrap items-start gap-3">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        <FilterPanel title="Status">
          {(
            (salesDesk
              ? [
                  ["all", `All (${counts.total})`, "bg-emerald-700"],
                  ["delivered", `Delivered (${counts.delivered})`, "bg-emerald-600"],
                  ["payment_complete", `Payment Complete (${counts.paymentComplete})`, "bg-emerald-600"],
                  ["cancelled", `Cancelled (${counts.cancelled})`, "bg-rose-600"],
                ]
              : [
                  ["all", `All (${counts.total})`, "bg-emerald-700"],
                  ["initiated", `Initiated (${counts.initiated})`, "bg-amber-600"],
                  ["process", `Process (${counts.process})`, "bg-blue-600"],
                  ["in_delivery", `In Delivery (${counts.inDelivery})`, "bg-sky-600"],
                  ["delivered", `Delivered (${counts.delivered})`, "bg-emerald-600"],
                  ["cancelled", `Cancelled (${counts.cancelled})`, "bg-rose-600"],
                ]) as ReadonlyArray<readonly [string, string, string]>
          ).map(([id, label, active]) => (
            <button
              key={id}
              type="button"
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                statusFilter === id ? `${active} text-white shadow-xs` : "text-gray-500 hover:bg-gray-50 hover:text-gray-900",
              )}
              onClick={() => chooseStatus(id)}
            >
              {label}
            </button>
          ))}
        </FilterPanel>
        <FilterPanel title="Goods">
          {(
            [
              ["all", "All goods"],
              ["traded", "Traded goods"],
              ["made", "Made in-house"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                goodsFilter === id ? "bg-violet-600 text-white shadow-xs" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900",
              )}
              onClick={() => setGoodsFilter(id)}
            >
              {label}
            </button>
          ))}
        </FilterPanel>
        </div>
        <SearchPill value={searchQuery} onChange={setSearchQuery} placeholder="Client, product, packer" />
      </div>

      {loading ? (
        <PageLoading label="Loading sales orders" variant="cards" count={3} />
      ) : filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center shadow-xs">
          <FileText className="mx-auto size-10 text-gray-400" />
          <p className="mt-2 text-sm font-semibold text-gray-800">
            {searchQuery || statusFilter !== "all" ? "No sales orders match this view" : "No Sales Orders Found"}
          </p>
          <p className="text-xs text-gray-500">
            {searchQuery || statusFilter !== "all"
              ? "Switch tabs to see orders whose status you just changed."
              : "Create an order, then raise its invoice from here."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredOrders.map((order) => {
            const current = stage(order.status)
            const packer = order.packaging_name || packerName(order.packaging_user_id) || "Unassigned"
            const next =
              !salesDesk && current === "initiated" ? "process" : !salesDesk && current === "process" ? "in_delivery" : ""
            const nextLabel =
              current === "initiated" ? "Start packing" : current === "process" ? "Mark In Delivery" : ""
            return (
              <article
                key={order.id}
                className={cn(
                  "overflow-hidden rounded-2xl border bg-white shadow-xs transition-all",
                  current === "cancelled" ? "border-rose-200 bg-rose-50/30" : "border-gray-200/90 hover:border-emerald-200",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-white px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                      <PackageCheck className="size-4.5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-gray-900">{order.customer_name ?? "Direct Walk-in"}</h3>
                        <p className="text-[11px] text-gray-500">
                          {order.gst_billing === false ? "Bill of Supply" : "Tax Invoice"}
                          {order.customer_address ? ` · ${order.customer_address}` : ""}
                          {` · SO ${order.id.slice(0, 8).toUpperCase()}`}
                          {order.dispatch_by ? ` · Dispatch by ${new Date(order.dispatch_by).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}
                          {order.job_due_at ? ` · Job due ${new Date(order.job_due_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}
                          {order.blocked_material ? " · blocked: material short" : ""}
                          {order.blocked_problem ? ` · blocked: problem on the job${order.problem_reason ? ` (${order.problem_reason})` : ""}` : ""}
                        </p>
                        <span className="font-mono text-[11px] font-medium text-gray-500">#{order.id.slice(0, 8).toUpperCase()}</span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="size-3 text-emerald-700" />
                          Packed by {packer}
                        </span>
                        <span>
                          {order.lines.length} {order.lines.length === 1 ? "product" : "products"}
                        </span>
                        {prices ? <span>Delivery ₹{plain(Number(order.delivery_charge).toFixed(2))}</span> : null}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={salesDesk ? salesStage(order) : current} />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-xl border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      onClick={() => void openInvoice(order)}
                    >
                      <FileText className="mr-1 size-3.5 text-emerald-700" />
                      Invoice
                    </Button>
                    {order.invoice_id ? (
                      <Link
                        to={`/accountant/payments?invoice=${order.invoice_id}`}
                        className="inline-flex h-8 items-center rounded-xl border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-[var(--ink)]"
                      >
                        Paid ₹{plain(Number(order.invoice_amount_paid || 0).toFixed(2))} · Due ₹{plain(Math.max(0, Number(order.invoice_total || 0) - Number(order.invoice_amount_paid || 0)).toFixed(2))}
                      </Link>
                    ) : null}
                    {order.invoice_has_pdf && order.invoice_id ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="Download PDF"
                        className="h-8 rounded-xl border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        onClick={() =>
                          void downloadFile(`/api/invoices/${order.invoice_id}/pdf`, billFileName(order.customer_name)).catch((caught) =>
                            setError(errorMessage(caught)),
                          )
                        }
                      >
                        <Download className="mr-1 size-3.5 text-emerald-700" />
                        {billFileName(order.customer_name).replace(/\.pdf$/, "")}
                      </Button>
                    ) : null}
                    {salesDesk && order.invoice_has_pdf && order.invoice_id ? (
                      <TabWrite tab={writeTab}>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-md bg-[var(--scheme)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--scheme-hover)]"
                        disabled={whatsappBusy}
                        onClick={() => void openWhatsApp(order)}
                      >
                        Send on WhatsApp
                      </Button>
                      </TabWrite>
                    ) : null}
                    {!salesDesk && order.receipt_attachment_id ? (
                      <TabWrite tab={writeTab}>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-md bg-[var(--scheme)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--scheme-hover)]"
                        disabled={whatsappBusy}
                        onClick={() => void sendChallan(order)}
                      >
                        Send Challan on WhatsApp
                      </Button>
                      </TabWrite>
                    ) : null}
                    {order.last_whatsapp_status ? (
                      <span
                        className={cn(
                          "text-[11px] font-medium",
                          order.last_whatsapp_status === "FAILED" ? "text-rose-700" : "text-[var(--ink-soft)]",
                        )}
                      >
                        {whatsappStatusLabel(order.last_whatsapp_status)}
                      </span>
                    ) : null}
                    {next ? (
                      <TabWrite tab={writeTab}>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-xl bg-green-600 text-xs font-semibold text-white shadow-xs hover:bg-green-700"
                        disabled={savingId === order.id}
                        onClick={() => void advance(order, next)}
                      >
                        {current === "in_delivery" ? <CheckCircle2 className="mr-1 size-3.5" /> : current === "process" ? <Truck className="mr-1 size-3.5" /> : <Send className="mr-1 size-3.5" />}
                        {nextLabel}
                      </Button>
                      </TabWrite>
                    ) : null}
                    {!salesDesk && current !== "delivered" && current !== "cancelled" ? (
                      <TabWrite tab={writeTab}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-xl border-gray-200 text-xs text-gray-600 hover:bg-gray-50"
                        onClick={() => {
                          if (window.confirm("Cancel this sales order? Held stock will be released.")) void advance(order, "cancelled")
                        }}
                      >
                        Cancel
                      </Button>
                      </TabWrite>
                    ) : null}
                  </div>
                </div>
                <OrderFlow status={current} salesDesk={salesDesk} paid={paidInFull(order)} />
                <div className="flex items-start gap-3 p-4">
                  {order.receipt_attachment_id || (current !== "delivered" && current !== "cancelled") ? (
                    <div className="flex w-28 shrink-0 flex-col gap-1.5">
                      {order.receipt_attachment_id ? (
                        <a
                          href={`/api/attachments/${order.receipt_attachment_id}/file`}
                          target="_blank"
                          rel="noreferrer"
                          className="grid size-28 place-items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-center text-[11px] font-medium text-[var(--ink)]"
                        >
                          <FileText className="size-4" />
                          {salesDesk ? "Receipt" : "Challan"}
                        </a>
                      ) : (
                        <TabWrite tab={writeTab}>
                        <SlipUpload
                          shape="square"
                          label={salesDesk ? "Receipt" : "Challan"}
                          required
                          files={[]}
                          onUploaded={(file) => saveReceipt(order, file.attachment_id)}
                        />
                        </TabWrite>
                      )}
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1 space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-max max-w-full text-left text-xs">
                      <thead className="border-b border-gray-100 bg-gray-50/50 text-[10px] font-semibold tracking-wider text-gray-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Item Ordered</th>
                          <th className="px-4 py-2.5 text-center">Type</th>
                          <th className="px-4 py-2.5 text-right">Quantity</th>
                          <th className="px-4 py-2.5 text-right">Held</th>
                          {prices ? <th className="px-4 py-2.5 text-right">Unit Price</th> : null}
                          {prices ? <th className="px-4 py-2.5 text-right">Subtotal</th> : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-gray-700">
                        {order.lines.map((line, index) => {
                          const catalog = products.find((item) => item.id === line.product_id)
                          const unit = line.custom_unit || (catalog ? unitNames[catalog.unitId] : "")
                          const qty = Number(line.quantity) || 0
                          const price = Number(line.unit_price) || 0
                          return (
                          <tr key={`${line.product_id}-${index}`} className="hover:bg-gray-50/60">
                            <td className="px-4 py-2.5 font-semibold text-gray-900">
                              {line.product_name ?? "Steel Product"}
                              {line.product_type === "purchased" && order.status !== "delivered" && order.status !== "cancelled" ? (
                                <select className="mt-1 block h-8 max-w-56 rounded-lg border border-gray-200 bg-white px-2 text-[11px]" value={sources[line.id ?? ""] || line.source_purchase_order_id || ""} onChange={(event) => setSources((current) => ({ ...current, [line.id ?? ""]: event.target.value }))}>
                                  <option value="">Source purchase</option>
                                  {purchaseOrders.filter((item) => item.stock_received && (item.lines ?? []).some((row) => row.product_id === line.product_id)).map((item) => (
                                    <option key={item.id} value={item.id}>{item.supplier_name || "Supplier"} · {(item.lines ?? []).find((row) => row.product_id === line.product_id)?.quantity}</option>
                                  ))}
                                </select>
                              ) : null}
                              {line.shortfall_choice ? (
                                <span className="tone tone-amber ml-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase">
                                  {line.shortfall_choice}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <span className={cn("inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase", line.product_type === "purchased" ? "tone tone-violet" : "tone tone-blue")}>
                                {line.product_type === "purchased" ? "Traded" : "Made"}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-gray-900">{plain(line.quantity)}{unit ? ` ${unit}` : ""}</td>
                            <td className="px-4 py-2.5 text-right text-blue-700">{line.held_quantity ?? line.quantity}</td>
                            {prices ? <td className="px-4 py-2.5 text-right">{line.unit_price ? `₹${plain(line.unit_price)}` : "–"}</td> : null}
                            {prices ? <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">{line.unit_price ? rupees(qty * price) : "–"}</td> : null}
                          </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="text-xs text-[var(--ink-soft)]">
                    {order.vehicle_plate ? (
                      <span className="font-mono text-xs uppercase text-[var(--ink)]">Vehicle {order.vehicle_plate}</span>
                    ) : order.driver_name ? (
                      <span>{order.transport_mode === "handcart" ? "Hand cart" : "Driver"} {order.driver_name}</span>
                    ) : (
                      <span>Vehicle not assigned</span>
                    )}
                  </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Dialog open={billFor !== null} onOpenChange={(open) => { if (!open) { setBillFor(null); setDraft(null); setBillReady(null) } }}>
        <DialogContent className="sm:max-w-3xl bg-white border-gray-200/90 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                <FileText className="size-5" />
              </div>
              <DialogTitle className="text-lg font-bold text-gray-900">{billReady ? "Invoice ready" : "Create invoice"}</DialogTitle>
            </div>
          </DialogHeader>
          {billReady ? (
            <div className="space-y-4">
              <p className="text-sm text-[var(--ink)]">
                {billReady.number || "This invoice"} is saved. Send that PDF on WhatsApp, or close this and use the button on the card.
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => { setBillFor(null); setDraft(null); setBillReady(null) }}>Close</Button>
                <TabWrite tab={writeTab}>
                <Button
                  type="button"
                  className="bg-[var(--scheme)] text-white hover:bg-[var(--scheme-hover)]"
                  disabled={whatsappBusy}
                  onClick={() => {
                    const order = orders.find((row) => row.id === billFor)
                    if (!order) return
                    void openWhatsApp({ ...order, invoice_id: billReady.id, invoice_has_pdf: true })
                  }}
                >
                  Send on WhatsApp
                </Button>
                </TabWrite>
              </DialogFooter>
            </div>
          ) : draft ? (
            <form className="mt-2 space-y-4" onSubmit={(event) => void createBill(event)}>
              <div className="grid gap-3 rounded-xl border border-gray-200 bg-gray-50/80 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Seller</p>
                  <p className="mt-1 font-semibold text-gray-900">{draft.seller_name}</p>
                  <p className="text-xs text-gray-600">GSTIN: {draft.seller_gstin || "Not set in company settings"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Buyer (Bill to)</p>
                  <p className="mt-1 font-semibold text-gray-900">{draft.customer_name}</p>
                  <p className="text-xs text-gray-600">{draft.customer_address}</p>
                  <p className="text-xs text-gray-600">{[draft.customer_state, draft.customer_phone].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-gray-600">GSTIN: {draft.customer_gst_number || "—"}</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {orders.find((row) => row.id === billFor)?.gst_billing === false ? (
                  <Field label="Document">
                    <select className="h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-sm" value={billMeta.document_kind} onChange={(event) => setBillMeta({ ...billMeta, document_kind: event.target.value })}>
                      <option value="BILL_OF_SUPPLY">Bill of Supply</option>
                      <option value="ESTIMATE">Estimate</option>
                      <option value="PROFORMA">Proforma Invoice</option>
                      <option value="DELIVERY_CHALLAN">Delivery Challan</option>
                    </select>
                  </Field>
                ) : (
                  <Field label="e-Way Bill No.">
                    <Input value={billMeta.eway_bill_no} onChange={(event) => setBillMeta({ ...billMeta, eway_bill_no: event.target.value })} />
                  </Field>
                )}
                <Field label="Transport">
                  <Input value={billMeta.transporter_name} onChange={(event) => setBillMeta({ ...billMeta, transporter_name: event.target.value })} />
                </Field>
                <Field label="Packing charge (₹)">
                  <Input value={billMeta.packing_charge} onChange={(event) => setBillMeta({ ...billMeta, packing_charge: event.target.value })} />
                </Field>
                <Field label="Buyer's order no.">
                  <Input value={billMeta.buyer_order_no} onChange={(event) => setBillMeta({ ...billMeta, buyer_order_no: event.target.value })} />
                </Field>
                {orders.find((row) => row.id === billFor)?.gst_billing !== false ? (
                  <Field label="IRN">
                    <Input value={billMeta.irn} onChange={(event) => setBillMeta({ ...billMeta, irn: event.target.value })} />
                  </Field>
                ) : null}
                <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
                  <input type="checkbox" checked={billMeta.show_balance} onChange={(event) => setBillMeta({ ...billMeta, show_balance: event.target.checked })} />
                  Print previous and current balance
                </label>
                {orders.find((row) => row.id === billFor)?.gst_billing !== false ? (
                  <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <input type="checkbox" checked={billMeta.reverse_charge} onChange={(event) => setBillMeta({ ...billMeta, reverse_charge: event.target.checked })} />
                    Reverse charge
                  </label>
                ) : null}
              </div>
              <div className="space-y-3">
                {draft.lines.map((line) => (
                  <div key={line.line_id} className="grid gap-3 rounded-xl border border-gray-200 p-3 sm:grid-cols-4">
                    <div className="sm:col-span-2">
                      <p className="text-sm font-semibold text-gray-900">{line.product_name}</p>
                      <p className="text-xs text-gray-500">Qty {line.quantity} {line.unit}</p>
                    </div>
                    <Field label="Price (₹)" required hint={line.catalog_price ? `Catalog ₹${plain(Number(line.catalog_price).toFixed(2))}` : undefined}>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={rates[line.line_id]?.mrp ?? ""}
                        onChange={(event) =>
                          setRates((current) => ({
                            ...current,
                            [line.line_id]: { mrp: event.target.value, gst: current[line.line_id]?.gst ?? "0" },
                          }))
                        }
                      />
                      {line.catalog_price ? (
                        <button
                          type="button"
                          className="mt-1 text-left text-[11px] font-semibold text-emerald-700 hover:underline"
                          onClick={() =>
                            setRates((current) => ({
                              ...current,
                              [line.line_id]: { mrp: String(line.catalog_price), gst: current[line.line_id]?.gst ?? line.gst_percent },
                            }))
                          }
                        >
                          Use catalog price
                        </button>
                      ) : null}
                    </Field>
                    {orders.find((row) => row.id === billFor)?.gst_billing === false ? null : (
                    <Field label="GST %" required>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={rates[line.line_id]?.gst ?? ""}
                        onChange={(event) =>
                          setRates((current) => ({
                            ...current,
                            [line.line_id]: { gst: event.target.value, mrp: current[line.line_id]?.mrp ?? "0" },
                          }))
                        }
                      />
                    </Field>
                    )}
                    <Field label="Boxes">
                      <Input value={packing[line.line_id]?.box_count ?? ""} onChange={(event) => setPacking((current) => ({ ...current, [line.line_id]: { box_count: event.target.value, qty_per_box: current[line.line_id]?.qty_per_box ?? "", bundle_note: current[line.line_id]?.bundle_note ?? "" } }))} />
                    </Field>
                    <Field label="Per box">
                      <Input value={packing[line.line_id]?.qty_per_box ?? ""} onChange={(event) => setPacking((current) => ({ ...current, [line.line_id]: { qty_per_box: event.target.value, box_count: current[line.line_id]?.box_count ?? "", bundle_note: current[line.line_id]?.bundle_note ?? "" } }))} />
                    </Field>
                    <Field label="Bundle note" className="sm:col-span-2">
                      <Input placeholder="2 Bundal" value={packing[line.line_id]?.bundle_note ?? ""} onChange={(event) => setPacking((current) => ({ ...current, [line.line_id]: { bundle_note: event.target.value, box_count: current[line.line_id]?.box_count ?? "", qty_per_box: current[line.line_id]?.qty_per_box ?? "" } }))} />
                    </Field>
                  </div>
                ))}
              </div>
              {preview ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-4 text-xs text-gray-600">
                  <div className="flex justify-between"><span>Taxable</span><span className="font-semibold text-gray-900">₹{plain(preview.taxable.toFixed(2))}</span></div>
                  {draft.same_state ? (
                    <>
                      <div className="mt-1 flex justify-between"><span>CGST</span><span>₹{plain(preview.cgst.toFixed(2))}</span></div>
                      <div className="mt-1 flex justify-between"><span>SGST</span><span>₹{plain(preview.sgst.toFixed(2))}</span></div>
                    </>
                  ) : (
                    <div className="mt-1 flex justify-between"><span>IGST</span><span>₹{plain(preview.igst.toFixed(2))}</span></div>
                  )}
                  <div className="mt-1 flex justify-between"><span>Delivery</span><span>₹{plain(Number(draft.delivery_charge).toFixed(2))}</span></div>
                  <div className="mt-2 flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-gray-900">
                    <span>Total</span><span>₹{plain(previewTotal.toFixed(2))}</span>
                  </div>
                </div>
              ) : null}
              <DialogFooter className="flex items-center justify-end gap-2 border-t border-gray-100 pt-4">
                <Button type="button" variant="outline" className="border-gray-200 hover:bg-gray-50 text-gray-700" onClick={() => { setBillFor(null); setDraft(null) }}>
                  Cancel
                </Button>
                <TabWrite tab={writeTab}>
                <Button type="submit" className="rounded-xl bg-green-600 font-semibold text-white shadow-xs hover:bg-green-700">
                  {draft.has_pdf ? "Update bill" : "Create bill"}
                </Button>
                </TabWrite>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={whatsappPreview !== null}
        onOpenChange={(open) => {
          if (open) return
          setWhatsappPreview(null)
          setWhatsappFor(null)
        }}
      >
        <DialogContent className="sm:max-w-md border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle>Send on WhatsApp</DialogTitle>
          </DialogHeader>
          {whatsappPreview ? (
            <p className="text-sm text-[var(--ink)]">
              {whatsappPreview.document_label} {whatsappPreview.document_number} goes to {whatsappPreview.route_label} {whatsappPreview.masked_number}.
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setWhatsappPreview(null)
                setWhatsappFor(null)
              }}
            >
              Keep it
            </Button>
            <TabWrite tab={writeTab}>
            <Button
              type="button"
              className="bg-[var(--scheme)] text-white hover:bg-[var(--scheme-hover)]"
              disabled={whatsappBusy}
              onClick={() => void confirmWhatsApp()}
            >
              {whatsappBusy ? "Sending" : "Send"}
            </Button>
            </TabWrite>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
