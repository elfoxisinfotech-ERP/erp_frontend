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

import { canSeePrices, roleCan } from "@/lib/access"

type NavChild = { to: string; label: string }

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
  show: (role: string | null | undefined) => boolean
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
    show: () => true,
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
    show: (role) => roleCan(role, "view_reports"),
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
    show: (role) => canSeePrices(role),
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
    show: (role) => roleCan(role, "view_assigned_work"),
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
    show: (role) => role === "staff",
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
    show: (role) => roleCan(role, "edit_inventory"),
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
    show: (role) => roleCan(role, "view_inventory"),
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
    show: (role) => roleCan(role, "view_inventory"),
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
    show: (role) => roleCan(role, "manage_purchasing") || role === "staff",
  },
  {
    to: "/sales",
    label: "Sales & Dispatch",
    shortLabel: "Sales",
    icon: FileText,
    iconColor: "text-white",
    iconBg: "bg-emerald-600",
    bar: "border-l-emerald-600",
    activeBorder: "border-l-emerald-600",
    dot: "bg-emerald-600",
    section: "COMMERCE",
    show: (role) => roleCan(role, "manage_sales"),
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
    show: (role) => roleCan(role, "manage_sales"),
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
    show: (role) => roleCan(role, "view_suppliers"),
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
    show: (role) => roleCan(role, "approve_jobs"),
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
    show: (role) => roleCan(role, "view_reports"),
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
    show: (role) => roleCan(role, "manage_staff_users"),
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
    show: (role) => roleCan(role, "manage_company"),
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

export function navForPath(pathname: string): NavMatch | undefined {
  for (const item of NAV) {
    const child = item.children?.find((entry) => pathname === entry.to || pathname.startsWith(`${entry.to}/`))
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
