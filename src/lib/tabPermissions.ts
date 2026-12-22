export const TAB_PERMISSION_REGISTRY = {
  dashboard: "Dashboard",
  reports: "Analytics & Reports",
  payments: "Payments",
  production: "Production Floor",
  staff: "Operator Station",
  departments: "Departments",
  products: "Products Catalog",
  materials: "Raw Materials",
  purchases: "Purchase Orders",
  sales: "Sales",
  dispatch: "Dispatch",
  customers: "Customer Clients",
  suppliers: "Supplier Vendors",
  accountant: "Approval Queue",
  activity: "Activity log",
  users: "Personnel & Access",
  settings: "Company Profile",
} as const

export type TabKey = keyof typeof TAB_PERMISSION_REGISTRY

export type TabAccess = { view: boolean; edit: boolean }

export type TabPermissionMap = Record<TabKey, TabAccess>

export const TAB_KEYS = Object.keys(TAB_PERMISSION_REGISTRY) as TabKey[]

const ADMIN_TABS = TAB_KEYS.filter((key) => key !== "staff")
const ACCOUNTANT_TABS: TabKey[] = [
  "dashboard",
  "reports",
  "payments",
  "production",
  "departments",
  "products",
  "materials",
  "purchases",
  "sales",
  "dispatch",
  "customers",
  "suppliers",
  "accountant",
  "activity",
]
const STAFF_VIEW: TabKey[] = ["dashboard", "production", "staff", "products", "materials", "purchases"]

function blank(): TabPermissionMap {
  return Object.fromEntries(TAB_KEYS.map((key) => [key, { view: false, edit: false }])) as TabPermissionMap
}

function open(keys: TabKey[], edit: boolean): TabPermissionMap {
  const next = blank()
  for (const key of keys) next[key] = { view: true, edit }
  return next
}

export const DEFAULT_ROLE_TAB_PERMISSIONS: Record<string, TabPermissionMap> = {
  super_admin: open(ADMIN_TABS, true),
  admin: open(ADMIN_TABS, true),
  accountant: open(ACCOUNTANT_TABS, true),
  staff: {
    ...open(STAFF_VIEW, false),
    production: { view: true, edit: true },
    staff: { view: true, edit: true },
  },
}

export function roleTabDefaults(roleName: string | null | undefined): TabPermissionMap {
  const defaults = DEFAULT_ROLE_TAB_PERMISSIONS[roleName ?? ""] ?? blank()
  return structuredClone(defaults)
}

export function normalizeTabMap(raw: Partial<Record<string, Partial<TabAccess>>> | null | undefined, roleName?: string | null): TabPermissionMap {
  const next = roleTabDefaults(roleName)
  if (!raw) return next
  const source = { ...(raw as Partial<Record<string, Partial<TabAccess>>> & { sales_dispatch?: Partial<TabAccess> }) }
  if (!source.dispatch && (source.sales || source.sales_dispatch)) {
    source.dispatch = source.sales ?? source.sales_dispatch
  }
  if (!source.sales && source.sales_dispatch) source.sales = source.sales_dispatch
  for (const key of TAB_KEYS) {
    const entry = source[key]
    if (!entry) continue
    const edit = Boolean(entry.edit)
    const view = Boolean(entry.view) || edit
    next[key] = { view, edit: view ? edit : false }
  }
  if (roleName === "super_admin") next.users = { view: true, edit: true }
  return next
}

export function canViewTab(
  user: { role_name?: string | null; effective_tab_permissions?: Partial<Record<string, Partial<TabAccess>>> | null } | null | undefined,
  tab: TabKey,
): boolean {
  if (!user) return false
  const map = user.effective_tab_permissions ?? roleTabDefaults(user.role_name)
  return Boolean(map[tab]?.view)
}

export function canEditTab(
  user: { role_name?: string | null; effective_tab_permissions?: Partial<Record<string, Partial<TabAccess>>> | null } | null | undefined,
  tab: TabKey,
): boolean {
  if (!user) return false
  const map = user.effective_tab_permissions ?? roleTabDefaults(user.role_name)
  return Boolean(map[tab]?.edit)
}

// TODO: confirm 3rd sub-tab name from Deepak's handwritten note
export const THIRD_SUB_TAB_LABEL = "Scrap"
