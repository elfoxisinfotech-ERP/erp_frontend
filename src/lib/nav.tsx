import {
  BarChart3,
  Boxes,
  Building2,
  Factory,
  FileText,
  LayoutDashboard,
  Package,
  History,
  Receipt,
  Wallet,
  Settings,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react"

import { canViewTab, type TabKey } from "@/lib/tabPermissions"
import type { UserProfile } from "@/lib/api"

type NavChild = { to: string; label: string; tab?: TabKey }

export type NavItem = {
  to: string
  label: string
  shortLabel: string
  icon: LucideIcon
  iconColor: string
  iconBg: string
  bar: string
  activeBorder: string
  dot: string
  section: string
  tab: TabKey
  show: (user: UserProfile | null | undefined) => boolean
  children?: NavChild[]
}

export const NAV: NavItem[] = [
  {
    to: "/dashboard",
    label: "Dashboard",
    shortLabel: "Home",
    icon: LayoutDashboard,
    iconColor: "text-white",
    iconBg: "bg-emerald-600",
    bar: "border-l-emerald-600",
    activeBorder: "border-l-emerald-600",
    dot: "bg-emerald-600",
    section: "CORE",
    tab: "dashboard",
    show: (user) => canViewTab(user, "dashboard"),
  },
  {
    to: "/reports",
    label: "Analytics & Reports",
    shortLabel: "Reports",
    icon: BarChart3,
    iconColor: "text-white",
    iconBg: "bg-indigo-600",
    bar: "border-l-indigo-600",
    activeBorder: "border-l-indigo-600",
    dot: "bg-indigo-600",
    section: "CORE",
    tab: "reports",
    show: (user) => canViewTab(user, "reports"),
  },
  {
    to: "/payments",
    label: "Payments",
    shortLabel: "Payments",
    icon: Wallet,
    iconColor: "text-white",
    iconBg: "bg-[var(--scheme)]",
    bar: "border-l-[var(--scheme)]",
    activeBorder: "border-l-[var(--scheme)]",
    dot: "bg-[var(--scheme)]",
    section: "CORE",
    tab: "payments",
    show: (user) => canViewTab(user, "payments"),
  },
  {
    to: "/production",
    label: "Production Floor",
    shortLabel: "Floor",
    icon: Factory,
    iconColor: "text-white",
    iconBg: "bg-cyan-600",
    bar: "border-l-cyan-600",
    activeBorder: "border-l-cyan-600",
    dot: "bg-cyan-600",
    section: "OPERATIONS",
    tab: "production",
    show: (user) => canViewTab(user, "production"),
  },
  {
    to: "/staff",
    label: "Operator Station",
    shortLabel: "Station",
    icon: Wrench,
    iconColor: "text-white",
    iconBg: "bg-amber-600",
    bar: "border-l-amber-600",
    activeBorder: "border-l-amber-600",
    dot: "bg-amber-600",
    section: "OPERATIONS",
    tab: "staff",
    show: (user) => canViewTab(user, "staff"),
  },
  {
    to: "/departments",
    label: "Departments",
    shortLabel: "Depts",
    icon: Building2,
    iconColor: "text-white",
    iconBg: "bg-sky-600",
    bar: "border-l-sky-600",
    activeBorder: "border-l-sky-600",
    dot: "bg-sky-600",
    section: "OPERATIONS",
    tab: "departments",
    show: (user) => canViewTab(user, "departments"),
  },
  {
    to: "/products",
    label: "Products Catalog",
    shortLabel: "Products",
    icon: Package,
    iconColor: "text-white",
    iconBg: "bg-blue-600",
    bar: "border-l-blue-600",
    activeBorder: "border-l-blue-600",
    dot: "bg-blue-600",
    section: "INVENTORY",
    tab: "products",
    show: (user) => canViewTab(user, "products"),
  },
  {
    to: "/materials",
    label: "Raw Materials",
    shortLabel: "Stock",
    icon: Boxes,
    iconColor: "text-white",
    iconBg: "bg-teal-600",
    bar: "border-l-teal-600",
    activeBorder: "border-l-teal-600",
    dot: "bg-teal-600",
    section: "INVENTORY",
    tab: "materials",
    show: (user) => canViewTab(user, "materials"),
    children: [
      { to: "/materials", label: "Raw Materials" },
      { to: "/materials?class=PART", label: "Parts" },
      { to: "/materials?class=SCRAP", label: "Scrap" },
    ],
  },
  {
    to: "/purchases",
    label: "Purchase Orders",
    shortLabel: "Orders",
    icon: ShoppingCart,
    iconColor: "text-white",
    iconBg: "bg-rose-600",
    bar: "border-l-rose-600",
    activeBorder: "border-l-rose-600",
    dot: "bg-rose-600",
    section: "COMMERCE",
    tab: "purchases",
    show: (user) => canViewTab(user, "purchases"),
  },
  {
    to: "/sales",
    label: "Sales and Dispatch",
    shortLabel: "Sales",
    icon: FileText,
    iconColor: "text-white",
    iconBg: "bg-emerald-600",
    bar: "border-l-emerald-600",
    activeBorder: "border-l-emerald-600",
    dot: "bg-emerald-600",
    section: "COMMERCE",
    tab: "sales",
    show: (user) => canViewTab(user, "sales") || canViewTab(user, "dispatch"),
    children: [
      { to: "/sales", label: "Sales", tab: "sales" },
      { to: "/dispatch", label: "Dispatch", tab: "dispatch" },
    ],
  },
  {
    to: "/customers",
    label: "Customer Clients",
    shortLabel: "Clients",
    icon: UserRound,
    iconColor: "text-white",
    iconBg: "bg-fuchsia-600",
    bar: "border-l-fuchsia-600",
    activeBorder: "border-l-fuchsia-600",
    dot: "bg-fuchsia-600",
    section: "COMMERCE",
    tab: "customers",
    show: (user) => canViewTab(user, "customers"),
  },
  {
    to: "/suppliers",
    label: "Supplier Vendors",
    shortLabel: "Vendors",
    icon: Truck,
    iconColor: "text-white",
    iconBg: "bg-lime-600",
    bar: "border-l-lime-600",
    activeBorder: "border-l-lime-600",
    dot: "bg-lime-600",
    section: "COMMERCE",
    tab: "suppliers",
    show: (user) => canViewTab(user, "suppliers"),
  },
  {
    to: "/accountant",
    label: "Approval Queue",
    shortLabel: "Approvals",
    icon: Receipt,
    iconColor: "text-white",
    iconBg: "bg-orange-600",
    bar: "border-l-orange-600",
    activeBorder: "border-l-orange-600",
    dot: "bg-orange-600",
    section: "ADMINISTRATION",
    tab: "accountant",
    show: (user) => canViewTab(user, "accountant"),
    children: [
      { to: "/accountant/jobs", label: "Job approval" },
      { to: "/accountant/payments", label: "Payment approval" },
    ],
  },
  {
    to: "/activity",
    label: "Activity log",
    shortLabel: "Activity",
    icon: History,
    iconColor: "text-white",
    iconBg: "bg-neutral-700",
    bar: "border-l-black",
    activeBorder: "border-l-black",
    dot: "bg-neutral-700",
    section: "ADMINISTRATION",
    tab: "activity",
    show: (user) => canViewTab(user, "activity"),
  },
  {
    to: "/users",
    label: "Personnel & Access",
    shortLabel: "Staff",
    icon: Users,
    iconColor: "text-white",
    iconBg: "bg-purple-600",
    bar: "border-l-purple-600",
    activeBorder: "border-l-purple-600",
    dot: "bg-purple-600",
    section: "ADMINISTRATION",
    tab: "users",
    show: (user) => canViewTab(user, "users"),
  },
  {
    to: "/settings",
    label: "Company Profile",
    shortLabel: "Settings",
    icon: Settings,
    iconColor: "text-white",
    iconBg: "bg-neutral-800",
    bar: "border-l-black",
    activeBorder: "border-l-black",
    dot: "bg-black",
    section: "ADMINISTRATION",
    tab: "settings",
    show: (user) => canViewTab(user, "settings"),
    children: [
      { to: "/settings/company", label: "Company details" },
      { to: "/settings/colour-paletter", label: "Colour Paletter" },
    ],
  },
]

export type NavMatch = NavItem & { sectionLabel?: string; sectionTo?: string }

function sectionTarget(to: string): string | undefined {
  if (to === "/accountant" || to === "/settings" || to === "/admin" || to === "/bom") return undefined
  return to
}

export function navChildActive(pathname: string, search: string, to: string) {
  const url = new URL(to, "http://local")
  if (pathname !== url.pathname && !pathname.startsWith(`${url.pathname}/`)) return false
  if (!url.search) return search === "" || search === "?"
  return search === url.search
}

export function navForPath(pathname: string, search = ""): NavMatch | undefined {
  for (const item of NAV) {
    const child = item.children?.find((entry) => navChildActive(pathname, search, entry.to))
    if (child) {
      return {
        ...item,
        to: child.to,
        label: child.label,
        shortLabel: child.label,
        sectionLabel: item.label,
        sectionTo: sectionTarget(item.to),
      }
    }
    if (!item.children && (pathname === item.to || pathname.startsWith(`${item.to}/`))) return item
    if (pathname === item.to) return item
  }
}
