import type { UserProfile } from "@/lib/api"

const FLAG = "erp.demo"
const STORE = "erp.demo.store"

type Row = { id: string } & Record<string, unknown>

type DemoStore = {
  seq: number
  company: Record<string, unknown>
  products: Row[]
  materials: Row[]
  suppliers: Row[]
  customers: Row[]
  purchases: Row[]
  sales: Row[]
  invoices: Row[]
  users: Row[]
  roles: Row[]
  operations: Row[]
  units: Row[]
  productCategories: Row[]
  materialCategories: Row[]
  jobs: Row[]
  workers: Row[]
  machines: Row[]
  notices: Row[]
  activity: Row[]
  attendance: Row[]
  floorEntries: Row[]
}

const ROUTES: { prefix: string; key: keyof DemoStore; kind: "page" | "list" }[] = [
  { prefix: "/api/raw-materials/categories", key: "materialCategories", kind: "page" },
  { prefix: "/api/raw-materials", key: "materials", kind: "page" },
  { prefix: "/api/product-categories", key: "productCategories", kind: "page" },
  { prefix: "/api/measurement-units", key: "units", kind: "page" },
  { prefix: "/api/products", key: "products", kind: "page" },
  { prefix: "/api/suppliers", key: "suppliers", kind: "page" },
  { prefix: "/api/customers", key: "customers", kind: "page" },
  { prefix: "/api/purchase-orders", key: "purchases", kind: "list" },
  { prefix: "/api/sales/orders", key: "sales", kind: "list" },
  { prefix: "/api/invoices", key: "invoices", kind: "list" },
  { prefix: "/api/production-jobs", key: "jobs", kind: "page" },
  { prefix: "/api/departments/workers", key: "workers", kind: "list" },
  { prefix: "/api/operations", key: "operations", kind: "page" },
  { prefix: "/api/machines", key: "machines", kind: "list" },
  { prefix: "/api/notifications", key: "notices", kind: "list" },
  { prefix: "/api/activity", key: "activity", kind: "list" },
  { prefix: "/api/attendance", key: "attendance", kind: "list" },
  { prefix: "/api/floor/entries", key: "floorEntries", kind: "page" },
  { prefix: "/api/users", key: "users", kind: "page" },
  { prefix: "/api/roles", key: "roles", kind: "page" },
]

const DEMO_EMAIL = "demo@demo.com"
const DEMO_PASSWORD = "demo"

export function demoUser(): UserProfile {
  return {
    id: "demo-user-1",
    first_name: "Demo",
    last_name: "Visitor",
    email: DEMO_EMAIL,
    role_id: "demo-role-super",
    role_name: "super_admin",
    identity_overridden: false,
  }
}

export function isDemo(): boolean {
  return sessionStorage.getItem(FLAG) === "1"
}

export function enterDemo(): UserProfile {
  sessionStorage.setItem(FLAG, "1")
  if (!sessionStorage.getItem(STORE)) save(seed())
  return demoUser()
}

function exitDemo(): void {
  sessionStorage.removeItem(FLAG)
  sessionStorage.removeItem(STORE)
}

export function acceptsDemoLogin(email: string, password: string): boolean {
  return email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD
}

export function demoAnswer(path: string, options: RequestInit = {}): unknown {
  const method = (options.method ?? "GET").toUpperCase()
  const { pathname, url } = split(path)
  if (pathname === "/api/auth/logout") {
    exitDemo()
    return undefined
  }
  if (pathname === "/api/auth/login" || pathname === "/api/users/me") return demoUser()
  if (pathname === "/api/auth/invites") return { message: "DEMO invite stays in this browser only." }
  if (pathname === "/api/users/options" || pathname === "/api/production-jobs/vendors") {
    const store = load()
    if (pathname.endsWith("/vendors")) {
      return store.suppliers.map((row) => ({ id: row.id, name: row.supplier_company_name }))
    }
    return store.users.map((row) => ({
      id: row.id,
      first_name: row.first_name,
      last_name: row.last_name,
    }))
  }
  if (pathname === "/api/company") return companyAnswer(method, options)
  if (pathname === "/api/dashboard") return dashboard(url)
  if (pathname === "/api/products/activity") return productActivity()
  if (pathname === "/api/notifications/unread-count") {
    const store = load()
    return { count: store.notices.filter((row) => !row.read_at).length }
  }
  if (pathname === "/api/reports/inventory/holds") return demoHolds(url)
  if (pathname.startsWith("/api/reports/")) return report(pathname, url)
  if (pathname.startsWith("/api/trading/summary")) return tradingSummary()
  if (pathname === "/api/trading/items") return tradingItems()
  if (pathname.startsWith("/api/floor/summary")) return floorSummary(url)
  if (pathname.startsWith("/api/floor/series")) return floorSeries(url)
  if (pathname === "/api/departments") return departments()
  if (pathname === "/api/wages" || pathname.startsWith("/api/wages/")) return wages(method)
  if (pathname.startsWith("/api/reports/ca-export")) return undefined

  const route = ROUTES.find((item) => pathname === item.prefix || pathname.startsWith(`${item.prefix}/`))
  if (!route) {
    if (method === "GET") return url.searchParams.has("page") ? emptyPage(url) : []
    if (method === "DELETE") return undefined
    return { ...readBody(options), id: `demo-made-${Date.now()}` }
  }
  return collectionAnswer(route.key, route.kind, pathname, method, options, url)
}

export async function demoDownload(filename: string): Promise<void> {
  const canvas = document.createElement("canvas")
  canvas.width = 640
  canvas.height = 800
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.fillStyle = "#f4f1ea"
  ctx.fillRect(0, 0, 640, 800)
  ctx.strokeStyle = "#222"
  ctx.lineWidth = 2
  for (let line = 0; line < 16; line += 1) {
    ctx.beginPath()
    ctx.moveTo(48, 90 + line * 40)
    ctx.bezierCurveTo(140, 40 + line * 28, 420, 150 + line * 18, 590, 80 + line * 36)
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(320, 400)
  ctx.rotate(-0.45)
  ctx.fillStyle = "rgba(20,20,20,0.28)"
  ctx.font = "700 72px sans-serif"
  ctx.textAlign = "center"
  ctx.fillText("DEMO", 0, 0)
  ctx.restore()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename.includes(".") ? filename : `${filename}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function companyAnswer(method: string, options: RequestInit) {
  const store = load()
  if (method === "PATCH") {
    store.company = { ...store.company, ...readBody(options) }
    save(store)
  }
  return store.company
}

function collectionAnswer(
  key: keyof DemoStore,
  kind: "page" | "list",
  pathname: string,
  method: string,
  options: RequestInit,
  url: URL,
) {
  const store = load()
  const rows = store[key]
  if (!Array.isArray(rows)) return kind === "page" ? emptyPage(url) : []
  const { id, extra } = restOf(ROUTES.find((item) => item.key === key)!.prefix, pathname)
  if (pathname.endsWith("/remove") && id) {
    store[key] = rows.filter((row) => row.id !== id) as never
    save(store)
    return { emailed: false }
  }
  if (!id) {
    if (method === "POST") {
      const created = { id: nextId(store, key), ...readBody(options) } as Row
      rows.unshift(created)
      save(store)
      return created
    }
    return kind === "page" ? pageOf(rows, url) : rows
  }
  const index = rows.findIndex((row) => row.id === id)
  const current = index >= 0 ? rows[index] : ({ id } as Row)
  if (extra === "recipe" || extra === "route") {
    if (method === "GET") return Array.isArray(current[extra]) ? current[extra] : []
    const payload = readJson(options)
    const steps = extra === "route" && payload && typeof payload === "object" && !Array.isArray(payload) && "steps" in payload
      ? (payload as { steps: unknown }).steps
      : payload
    current[extra] = Array.isArray(steps) ? steps : []
    if (index < 0) rows.unshift(current)
    save(store)
    return current[extra]
  }
  if (extra === "invoice-draft") return invoiceDraft(current)
  if (extra === "invoice" && method === "POST") return saveInvoice(store, current)
  if (extra === "receipt") {
    current.receipt_attachment_id = "demo-scribble"
    save(store)
    return current
  }
  if (extra === "read") {
    current.read_at = new Date().toISOString()
    save(store)
    return current
  }
  if (method === "DELETE") {
    if (index >= 0) rows.splice(index, 1)
    save(store)
    return undefined
  }
  if (method === "PATCH" || method === "POST") {
    const next = { ...current, ...readBody(options), id }
    if (index >= 0) rows[index] = next
    else rows.unshift(next)
    save(store)
    return next
  }
  return current
}

function invoiceDraft(order: Row) {
  const lines = Array.isArray(order.lines) ? order.lines : []
  return {
    customer_name: order.customer_name ?? "DEMO Buyer",
    customer_address: "DEMO scribble lane, Sample Nagar",
    customer_state: "Maharashtra",
    customer_gst_number: "27DEMO0000D1Z5",
    customer_phone: "9000000001",
    delivery_charge: order.delivery_charge ?? "0",
    lines: lines.map((line, index) => {
      const row = line as Row
      return {
        line_id: row.id ?? `demo-line-${index}`,
        product_name: row.product_name ?? "DEMO piece",
        quantity: row.quantity ?? "1",
        unit: "pcs",
        mrp: row.unit_price ?? "100",
        gst_percent: "18",
      }
    }),
  }
}

function saveInvoice(store: DemoStore, order: Row) {
  const invoice: Row = {
    id: nextId(store, "invoices"),
    customer_id: order.customer_id ?? store.customers[0]?.id,
    number: `DEMO-${store.invoices.length + 1}`,
    status: "unpaid",
    total_amount: "1180",
    amount_paid: "0",
  }
  store.invoices.unshift(invoice)
  order.invoice_id = invoice.id
  order.invoice_total = invoice.total_amount
  order.invoice_amount_paid = "0"
  order.invoice_has_pdf = false
  save(store)
  return invoice
}

function productActivity() {
  return [
    { product_id: "demo-product-1", made_qty: "8", customers: ["Harbour Stores DEMO"] },
  ]
}

function readyStock(url?: URL) {
  const sort = url?.searchParams.get("stock_sort") || "qty"
  const rows = [
    { name: "Angle DEMO", on_hand: "40", available: "36", price: "180", profit_each: "70" },
    { name: "Bracket DEMO", on_hand: "2", available: "2", price: "90", profit_each: "25" },
    { name: "Plate DEMO", on_hand: "16", available: "16", price: "60", profit_each: "12" },
    { name: "Rod DEMO", on_hand: "0", available: "0", price: "40", profit_each: "4" },
  ]
  const key = sort === "price" ? "price" : sort === "each" ? "profit_each" : "available"
  return [...rows].sort((left, right) => Number(right[key]) - Number(left[key])).slice(0, 12)
}

function dashboard(url?: URL) {
  const store = load()
  return {
    role_name: "super_admin",
    sales: { total_orders: store.sales.length, pending_orders: 1, total_sales: "24000" },
    production: { total_jobs: store.jobs.length, completed_jobs: 1, jobs_in_progress: 1, pending_jobs: 0 },
    low_stock: 1,
    low_stock_items: [
      { kind: "product", id: "demo-product-2", name: "Bracket DEMO", on_hand: "2", minimum: "6", product_type: "manufactured" },
    ],
    approvals: 1,
    unpaid_invoices: 1,
    unpaid_amount: "1180",
    late_jobs: 0,
    open_problems: 0,
    machines_down: [],
    my_jobs: 1,
    incoming_shipments: 1,
    daily_work: {
      jobs_in_progress: 2,
      good_quantity: "8",
      scrap_quantity: "1",
      staff_count: 2,
      products: ["Angle DEMO", "Bracket DEMO"],
      staff: ["Asha DEMO", "Ravi DEMO"],
    },
    purchase_tile: { suppliers: 2, places: ["Maharashtra", "Gujarat"], spend: "14000" },
    sales_tile: { customers: 2, places: ["Maharashtra"], profit: "4200", bundles: 6 },
    ready_stock: readyStock(url),
    approval_names: ["Bracket DEMO"],
    incoming: [
      { supplier: "Harbour Metals DEMO", status: "in_delivery", amount: "8000", load: "12", created_at: "2026-12-10T04:00:00Z" },
      { supplier: "North Coil DEMO", status: "initiated", amount: "6000", load: "4", created_at: "2026-12-09T04:00:00Z" },
    ],
    unpaid_split: {
      gst: { count: 1, amount: "1180", names: ["Harbour Stores DEMO"] },
      non_gst: { count: 1, amount: "400", names: ["Yard DEMO"] },
    },
    sales_split: { gst: "18000", non_gst: "6000" },
  }
}

function demoHolds(url: URL) {
  const id = url.searchParams.get("id")
  if (id === "demo-material-1") {
    return [{ quantity: "12", label: "Angle DEMO", kind: "job", to: "/production?job=demo-job-1" }]
  }
  if (id === "demo-product-1") {
    return [{ quantity: "4", label: "Order · Harbour Stores DEMO", kind: "order", to: "/sales" }]
  }
  return []
}

function report(pathname: string, url?: URL) {
  const store = load()
  if (pathname.endsWith("/sales")) {
    return { total_orders: store.sales.length, pending_orders: 1, total_sales: "24000", gst_sales: "18000", non_gst_sales: "6000" }
  }
  if (pathname.endsWith("/production")) {
    return { total_jobs: 2, completed_jobs: 1, jobs_in_progress: 1, pending_jobs: 0 }
  }
  if (pathname.endsWith("/inventory")) {
    return {
      stock: [
        ...store.products.map((row) => ({ id: row.id, kind: "product", name: row.product_name, on_hand: row.quantity, held: row.id === "demo-product-1" ? "4" : "0", available: row.quantity, status: row.id === "demo-product-2" ? "being_manufactured_low" : "normal" })),
        ...store.materials.map((row) => ({ id: row.id, kind: "raw_material", name: row.name, on_hand: row.quantity, held: row.id === "demo-material-1" ? "12" : "0", available: row.quantity, status: "normal" })),
      ],
      movements: [
        { created_at: new Date().toISOString(), quantity: "4", reason: "DEMO receipt", note: "Scribble count" },
        { created_at: new Date().toISOString(), quantity: "-1", reason: "DEMO issue", note: "Sample floor" },
      ].filter((row) => {
        const from = url?.searchParams.get("date_from")
        const to = url?.searchParams.get("date_to")
        if (!from || !to) return true
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(row.created_at))
        return day >= from && day <= to
      }),
    }
  }
  if (pathname.endsWith("/planner")) {
    return {
      orders: store.sales.slice(0, 4).map((row) => ({
        id: row.id,
        label: "Angle DEMO",
        customer_name: "Harbour Stores DEMO",
        place: "Maharashtra",
        created_at: new Date().toISOString(),
      })),
      gst_sales: "18000",
      non_gst_sales: "6000",
      jobs: store.jobs.slice(0, 4).map((row) => ({
        id: row.id,
        product_name: "Bracket DEMO",
        department: "Cutting",
        status: "in_progress",
        due_at: new Date().toISOString(),
      })),
      raw_count: store.materials.length,
      product_count: store.products.length,
      departments: store.operations.map((op) => ({
        name: op.name,
        percent: op.default_scrap_percent ?? "5",
        good: "8",
        scrap: "1",
        allowance: "0.4",
        good_after: "8",
        people: store.workers
          .filter((worker) => worker.operation_id === op.id)
          .map((worker) => ({ name: worker.name, good: "8", scrap: "1" })),
      })),
      late_jobs: [],
      unpaid_count: 1,
      unpaid_total: "1180",
    }
  }
  if (pathname.endsWith("/shop")) {
    return {
      yields: [{ name: "Angle DEMO", good: "8", scrap: "1" }, { name: "Bracket DEMO", good: "2", scrap: "0" }],
      late_jobs: [],
      unpaid_count: 1,
      unpaid_total: "1180",
    }
  }
  return { total_owed: "1800" }
}

function tradingSummary() {
  return { revenue: "24000", cost: "11000", profit: "13000", margin_pct: "54", incoming_orders: 1, incoming_qty: "20" }
}

function tradingItems() {
  const store = load()
  return [
    ...store.products.map((row) => ({
      kind: "product",
      id: row.id,
      name: row.product_name,
      sku: row.sku_number,
      unit: "pcs",
      on_hand: row.quantity,
      available: row.quantity,
      supplier_names: "North Yard DEMO",
      last_purchase_price: "80",
      bought_qty: "10",
      sold_qty: "4",
      incoming_qty: "6",
    })),
    ...store.materials.map((row) => ({
      kind: "raw_material",
      id: row.id,
      name: row.name,
      sku: null,
      unit: "kg",
      on_hand: row.quantity,
      available: row.quantity,
      supplier_names: "Mill Lane DEMO",
      last_purchase_price: row.purchase_price,
      bought_qty: row.quantity,
      sold_qty: "0",
      incoming_qty: "0",
    })),
  ]
}

function floorSeries(url: URL) {
  const store = load()
  const from = url.searchParams.get("date_from") ?? ""
  const to = url.searchParams.get("date_to") ?? from
  const day = from || to
  return {
    date_from: from,
    date_to: to,
    previous_from: from,
    previous_to: to,
    departments: store.operations.map((op) => ({
      operation_id: op.id,
      name: op.name,
      default_scrap_percent: op.default_scrap_percent ?? "5",
      made: day ? { unit: "pcs", points: [{ date: day, quantity: "4" }] } : null,
      used: day ? { unit: "kg", points: [{ date: day, quantity: "12" }] } : null,
      scrap: day ? { unit: "kg", points: [{ date: day, quantity: "1" }] } : null,
      previous_month_made: "8",
      top_scrap_worker: store.workers.find((worker) => worker.operation_id === op.id)?.name ?? null,
    })),
  }
}

function floorSummary(url: URL) {
  const store = load()
  return {
    date_from: url.searchParams.get("date_from") ?? "",
    date_to: url.searchParams.get("date_to") ?? "",
    departments: store.operations.map((op) => ({
      operation_id: op.id,
      name: op.name,
      entries: 1,
      workers: 1,
      open_jobs: 1,
      output: [{ unit: "pcs", quantity: "4" }],
      used: [{ unit: "kg", quantity: "12" }],
      scrap: [{ unit: "kg", quantity: "1" }],
      scrap_pct: [{ unit: "kg", percent: "8" }],
      people: store.workers
        .filter((worker) => worker.operation_id === op.id)
        .map((worker) => ({ worker_id: worker.id, name: worker.name, made: [{ unit: "pcs", quantity: "4" }] })),
    })),
  }
}

function departments() {
  const store = load()
  return store.operations.map((op) => ({
    operation_id: op.id,
    name: op.name,
    default_scrap_percent: op.default_scrap_percent ?? "5",
    workers: store.workers.filter((worker) => worker.operation_id === op.id),
    machines: store.machines.filter((machine) => machine.operation_id === op.id),
    active: [],
    recent: [],
    per_worker: [],
    output: [{ unit: "pcs", quantity: "4" }],
  }))
}

function wages(method: string) {
  const store = load()
  if (method !== "GET") save(store)
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    total_owed: "1800",
    people: store.workers.map((worker) => ({
      worker_id: worker.id,
      name: worker.name,
      operation_name: worker.operation_name ?? "Cutting DEMO",
      active: true,
      wage_kind: worker.wage_kind ?? "daily",
      wage_amount: worker.wage_amount ?? "600",
      present_days: 2,
      half_days: 0,
      absent_dates: [],
      days: [],
      already_given: "0",
      owed: "1200",
    })),
  }
}

function pageOf(rows: Row[], url: URL) {
  const page = Math.max(1, Number(url.searchParams.get("page") || 1))
  const pageSize = Math.max(1, Number(url.searchParams.get("page_size") || 100))
  const q = (url.searchParams.get("q") || "").trim().toLowerCase()
  const filtered = q ? rows.filter((row) => JSON.stringify(row).toLowerCase().includes(q)) : rows
  const start = (page - 1) * pageSize
  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    page_size: pageSize,
    total_pages: Math.max(1, Math.ceil(filtered.length / pageSize) || 1),
  }
}

function emptyPage(url: URL) {
  return pageOf([], url)
}

function restOf(prefix: string, pathname: string) {
  const rest = pathname.slice(prefix.length).replace(/^\//, "")
  if (!rest) return { id: "", extra: "" }
  const [id, ...more] = rest.split("/")
  return { id, extra: more.join("/") }
}

function split(path: string) {
  const url = new URL(path, "http://demo.local")
  let pathname = url.pathname
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "")
  return { pathname, url }
}

function readJson(options: RequestInit): unknown {
  if (typeof options.body !== "string" || !options.body) return {}
  try {
    return JSON.parse(options.body) as unknown
  } catch {
    return {}
  }
}

function readBody(options: RequestInit): Record<string, unknown> {
  const parsed = readJson(options)
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>
  return {}
}

function nextId(store: DemoStore, key: string) {
  store.seq += 1
  return `demo-${key}-${store.seq}`
}

function load(): DemoStore {
  try {
    const raw = sessionStorage.getItem(STORE)
    if (raw) return JSON.parse(raw) as DemoStore
  } catch {
    // A broken copy is replaced with the sample records.
  }
  const fresh = seed()
  save(fresh)
  return fresh
}

function save(store: DemoStore) {
  sessionStorage.setItem(STORE, JSON.stringify(store))
}

function seed(): DemoStore {
  const now = new Date().toISOString()
  const roles: Row[] = [
    { id: "demo-role-super", role_name: "super_admin" },
    { id: "demo-role-admin", role_name: "admin" },
    { id: "demo-role-accountant", role_name: "accountant" },
    { id: "demo-role-staff", role_name: "staff" },
  ]
  const units: Row[] = [
    { id: "demo-unit-1", name: "Piece DEMO", abbreviation: "pcs", detail: "DEMO count" },
    { id: "demo-unit-2", name: "Kilogram DEMO", abbreviation: "kg", detail: "DEMO weight" },
  ]
  const productCategories: Row[] = [
    { id: "demo-pcat-1", name: "Angles DEMO" },
    { id: "demo-pcat-2", name: "Brackets DEMO" },
  ]
  const materialCategories: Row[] = [
    { id: "demo-mcat-1", name: "Pharma", parent_id: null },
    { id: "demo-mcat-2", name: "Circle", parent_id: null },
    { id: "demo-mcat-3", name: "PL", parent_id: null },
    { id: "demo-mcat-4", name: "Bought parts", parent_id: null },
  ]
  const operations: Row[] = [
    { id: "demo-op-1", name: "Cutting DEMO" },
    { id: "demo-op-2", name: "Packing DEMO" },
  ]
  const suppliers: Row[] = [
    {
      id: "demo-supplier-1",
      supplier_company_name: "North Yard DEMO",
      contact_person_name: "Asha DEMO",
      phone: "9000000011",
      email: "asha.demo@example.com",
      gst_number: "27DEMO1111D1Z1",
      address: "DEMO plot 1, Sample Nagar",
      state: "Maharashtra",
      payment_terms: "DEMO 15 days",
      supply_kind: "materials",
      raw_material_ids: ["demo-material-1"],
      product_ids: [],
    },
    {
      id: "demo-supplier-2",
      supplier_company_name: "Mill Lane DEMO",
      contact_person_name: "Ravi DEMO",
      phone: "9000000012",
      email: "ravi.demo@example.com",
      gst_number: "27DEMO2222D1Z2",
      address: "DEMO plot 2, Sample Nagar",
      state: "Gujarat",
      payment_terms: "DEMO advance",
      supply_kind: "both",
      raw_material_ids: ["demo-material-2"],
      product_ids: ["demo-product-2"],
    },
  ]
  const products: Row[] = [
    {
      id: "demo-product-1",
      product_name: "Angle DEMO",
      sku_number: "DEMO-ANG-1",
      product_type: "manufactured",
      hsn_code: "7308",
      quantity: "24",
      available: "20",
      stock_status: "ok",
      sale_price_without_gst: "450",
      gst_percent: 18,
      alert_quantity: "4",
      measurement_unit_id: "demo-unit-1",
      category_id: "demo-pcat-1",
      description: "DEMO scribble specification",
      weight_per_piece: "1.2",
      make_days: 4,
      buy_days: 6,
      ship_days: 2,
      buffer_days: 1,
      recipe: [],
      route: [],
    },
    {
      id: "demo-product-2",
      product_name: "Bracket DEMO",
      sku_number: "DEMO-BRK-2",
      product_type: "traded",
      hsn_code: "7308",
      quantity: "8",
      available: "6",
      stock_status: "low",
      sale_price_without_gst: "180",
      gst_percent: 18,
      alert_quantity: "6",
      measurement_unit_id: "demo-unit-1",
      category_id: "demo-pcat-2",
      description: "DEMO sample bracket",
      weight_per_piece: "0.4",
      make_days: 2,
      buy_days: 3,
      ship_days: 1,
      buffer_days: 1,
      recipe: [],
      route: [],
    },
  ]
  const materials: Row[] = [
    {
      id: "demo-material-1",
      name: "Sheet coil DEMO",
      kind: "sheet",
      stock_group: "core",
      quantity: "120",
      alert_quantity: "20",
      available: "110",
      stock_status: "ok",
      purchase_price: "64",
      description: "DEMO coil note",
      measurement_unit_id: "demo-unit-2",
      category_id: "demo-mcat-1",
      supplier_id: "demo-supplier-1",
      thickness: "2",
      grade: "DEMO-A",
      size: "1250",
      is_remnant: false,
    },
    {
      id: "demo-material-2",
      name: "Round blank DEMO",
      kind: "other",
      stock_group: "core",
      quantity: "40",
      alert_quantity: "10",
      available: "36",
      stock_status: "ok",
      purchase_price: "72",
      description: "DEMO bar note",
      measurement_unit_id: "demo-unit-2",
      category_id: "demo-mcat-2",
      supplier_id: "demo-supplier-2",
      thickness: "16",
      grade: "DEMO-B",
      size: "6000",
      is_remnant: false,
    },
  ]
  const customers: Row[] = [
    {
      id: "demo-customer-1",
      name: "Harbour Stores DEMO",
      contact_person_name: "Meera DEMO",
      is_company: true,
      state: "Maharashtra",
      phone_number: "9000000021",
      email: "meera.demo@example.com",
      gst_number: "27DEMO3333D1Z3",
      whatsapp_mode: "same",
      whatsapp_number: null,
      address: "DEMO dock 4, Sample Nagar",
    },
    {
      id: "demo-customer-2",
      name: "Field Works DEMO",
      contact_person_name: "Imran DEMO",
      is_company: true,
      state: "Gujarat",
      phone_number: "9000000022",
      email: "imran.demo@example.com",
      gst_number: "24DEMO4444D1Z4",
      whatsapp_mode: "same",
      whatsapp_number: null,
      address: "DEMO yard 9, Sample Nagar",
    },
  ]
  const purchases: Row[] = [
    {
      id: "demo-po-1",
      supplier_id: "demo-supplier-1",
      supplier_name: "North Yard DEMO",
      status: "arrived",
      notes: "DEMO scribble for the first load",
      stock_received: false,
      amount_paid: "0",
      expected_vehicle_plate: "DEMO1",
      transport_mode: "truck",
      driver_name: "DEMO Driver",
      carrier_phone: "9000000091",
      lines: [{ id: "demo-poline-1", item_name: "Sheet coil DEMO", product_id: null, raw_material_id: "demo-material-1", quantity: "20", unit_price: "64", gst: true, gst_percent: 18 }],
      attachments: [],
    },
    {
      id: "demo-po-2",
      supplier_id: "demo-supplier-2",
      supplier_name: "Mill Lane DEMO",
      status: "accounted",
      notes: "DEMO second load",
      stock_received: true,
      amount_paid: "0",
      expected_vehicle_plate: "DEMO2",
      transport_mode: "truck",
      driver_name: "DEMO Rider",
      carrier_phone: "9000000092",
      lines: [{ id: "demo-poline-2", item_name: "Round bar DEMO", product_id: null, raw_material_id: "demo-material-2", quantity: "10", unit_price: "72", gst: true, gst_percent: 18 }],
      attachments: [],
    },
  ]
  const sales: Row[] = [
    {
      id: "demo-sale-1",
      customer_id: "demo-customer-1",
      customer_name: "Harbour Stores DEMO",
      status: "packed",
      delivery_charge: "0",
      packaging_user_id: "demo-user-2",
      packaging_name: "Floor Hand DEMO",
      notes: "DEMO dispatch note",
      gst_billing: true,
      transport_mode: "truck",
      vehicle_plate: "DEMO3",
      invoice_id: "demo-invoice-1",
      invoice_has_pdf: false,
      invoice_total: "10620",
      invoice_amount_paid: "0",
      updated_at: now,
      lines: [{ id: "demo-sline-1", product_id: "demo-product-1", product_name: "Angle DEMO", quantity: "20", unit_price: "450", gst: true }],
    },
    {
      id: "demo-sale-2",
      customer_id: "demo-customer-2",
      customer_name: "Field Works DEMO",
      status: "draft",
      delivery_charge: "0",
      packaging_user_id: null,
      notes: "DEMO open order",
      gst_billing: false,
      invoice_id: null,
      invoice_has_pdf: false,
      updated_at: now,
      lines: [{ id: "demo-sline-2", product_id: "demo-product-2", product_name: "Bracket DEMO", quantity: "6", unit_price: "180", gst: false }],
    },
  ]
  const invoices: Row[] = [
    { id: "demo-invoice-1", customer_id: "demo-customer-1", number: "DEMO-1", status: "unpaid", total_amount: "10620", amount_paid: "0" },
    { id: "demo-invoice-2", customer_id: "demo-customer-2", number: "DEMO-2", status: "paid", total_amount: "1274", amount_paid: "1274" },
  ]
  const users: Row[] = [
    { ...demoUser() },
    {
      id: "demo-user-2",
      first_name: "Floor",
      last_name: "Hand DEMO",
      email: "floor.demo@example.com",
      role_id: "demo-role-staff",
      role_name: "staff",
      identity_overridden: false,
    },
  ]
  const jobs: Row[] = [
    {
      id: "demo-job-1",
      product_name: "Angle DEMO",
      quantity: "10",
      status: "in_progress",
      estimated_minutes: 90,
      source: "sales",
      notes: "DEMO job on the floor",
      due_at: now,
      overdue: false,
      created_at: now,
      created_by_name: "Demo Visitor",
      assigned_user_id: "demo-user-2",
      assigned_user_name: "Floor Hand DEMO",
      current_operation_name: "Cutting DEMO",
      stages_done: 0,
      stages_total: 2,
      good_quantity: "0",
      scrap_quantity: "0",
      stages: [],
      events: [],
      inputs: [],
    },
    {
      id: "demo-job-2",
      product_name: "Bracket DEMO",
      quantity: "6",
      status: "completed",
      estimated_minutes: 40,
      source: "stock",
      notes: "DEMO finished sample",
      due_at: now,
      overdue: false,
      created_at: now,
      created_by_name: "Demo Visitor",
      assigned_user_id: "demo-user-2",
      assigned_user_name: "Floor Hand DEMO",
      current_operation_name: "Packing DEMO",
      stages_done: 2,
      stages_total: 2,
      good_quantity: "6",
      scrap_quantity: "0",
      stages: [],
      events: [],
      inputs: [],
    },
  ]
  const workers: Row[] = [
    { id: "demo-worker-1", name: "Lata DEMO", phone: "9000000031", operation_id: "demo-op-1", operation_name: "Cutting DEMO", active: true, employment_type: "permanent", wage_kind: "daily", wage_amount: "700", address: "DEMO lane 1" },
    { id: "demo-worker-2", name: "Nitin DEMO", phone: "9000000032", operation_id: "demo-op-2", operation_name: "Packing DEMO", active: true, employment_type: "temporary", wage_kind: "daily", wage_amount: "500", address: "DEMO lane 2" },
  ]
  const machines: Row[] = [
    { id: "demo-machine-1", name: "Saw DEMO", operation_id: "demo-op-1", note: "DEMO scribble on the guard" },
    { id: "demo-machine-2", name: "Bench DEMO", operation_id: "demo-op-2", note: "DEMO packing bench" },
  ]
  const notices: Row[] = [
    { id: "demo-note-1", title: "DEMO shipment", body: "A sample load is waiting. This is not a live notice.", link: "/purchases", read_at: null, created_at: now },
    { id: "demo-note-2", title: "DEMO wage", body: "Sample pay for the floor. Nothing here is real.", link: "/users", read_at: null, created_at: now },
  ]
  const activity: Row[] = [
    { id: "demo-act-1", occurred_at: now, summary: "Added Floor Hand DEMO as Staff. DEMO sample." },
    { id: "demo-act-2", occurred_at: now, summary: "Removed Sample Leavers DEMO (Staff). DEMO reason. The notice could not be emailed." },
  ]
  const attendance: Row[] = [
    { id: "demo-att-1", person: "Demo Visitor", role_name: "super_admin", signed_in_at: now, signed_out_at: null },
    { id: "demo-att-2", person: "Floor Hand DEMO", role_name: "staff", signed_in_at: now, signed_out_at: now },
  ]
  const floorEntries: Row[] = [
    {
      id: "demo-floor-1",
      entry_date: now.slice(0, 10),
      operation_id: "demo-op-1",
      operation_name: "Cutting DEMO",
      workers: [{ id: "demo-worker-1", name: "Lata DEMO" }],
      output_name: "Angle DEMO",
      output_quantity: "4",
      output_unit: "pcs",
      output_product_id: "demo-product-1",
      input_name: "Sheet coil DEMO",
      input_quantity: "12",
      input_unit: "kg",
      input_product_id: null,
      input_raw_material_id: "demo-material-1",
      scrap_quantity: "1",
      scrap_unit: "kg",
      notes: "DEMO floor scribble",
      from_job: false,
      job_id: null,
      created_by_name: "Demo Visitor",
      created_at: now,
    },
    {
      id: "demo-floor-2",
      entry_date: now.slice(0, 10),
      operation_id: "demo-op-2",
      operation_name: "Packing DEMO",
      workers: [{ id: "demo-worker-2", name: "Nitin DEMO" }],
      output_name: "Bracket DEMO",
      output_quantity: "6",
      output_unit: "pcs",
      output_product_id: "demo-product-2",
      input_name: null,
      input_quantity: null,
      input_unit: null,
      input_product_id: null,
      input_raw_material_id: null,
      scrap_quantity: "0",
      scrap_unit: "pcs",
      notes: "DEMO packed sample",
      from_job: true,
      job_id: "demo-job-2",
      created_by_name: "Demo Visitor",
      created_at: now,
    },
  ]
  return {
    seq: 200,
    company: {
      company_name: "Demo Steel DEMO",
      gstin: "27DEMO0000D1Z5",
      state: "Maharashtra",
      address: "DEMO gate, Sample Nagar",
      delivery_charge: "0",
      invoice_prefix: "DEMO",
    },
    products,
    materials,
    suppliers,
    customers,
    purchases,
    sales,
    invoices,
    users,
    roles,
    operations,
    units,
    productCategories,
    materialCategories,
    jobs,
    workers,
    machines,
    notices,
    activity,
    attendance,
    floorEntries,
  }
}
