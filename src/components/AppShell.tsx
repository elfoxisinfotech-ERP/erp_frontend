import { useEffect, useRef, useState, type ReactNode } from "react"
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom"
import { Bell, ChevronDown, LogOut, Menu, Moon, PanelLeft, Sun, X } from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { AccessNoticeDialog } from "@/components/AccessNoticeDialog"
import { DemoWatermark } from "@/components/DemoWatermark"
import { api, prefetch } from "@/lib/api"
import { isDemo } from "@/lib/demo"
import { NAV, navChildActive, type NavItem } from "@/lib/nav"
import { canViewTab } from "@/lib/tabPermissions"
import { PageChromeProvider, usePageChrome } from "@/lib/page-chrome"
import { roleLabel } from "@/lib/roles"
import { cn } from "@/lib/utils"

const STORAGE_KEY = "erp.sidebar.collapsed"
const NAV_KEY = "erp.sidebar.mode"
const THEME_KEY = "erp.theme"

type Notice = {
  id: string
  title: string
  body: string
  kind?: string
  link: string | null
  read_at: string | null
  created_at?: string
}

function HeaderIdentity({ company }: { company: string }) {
  const chromeApi = usePageChrome()
  const chrome = chromeApi?.scrolled ? chromeApi.chrome : null
  const Icon = chrome?.icon
  return (
    <>
      <div className={cn("flex min-w-0 items-center gap-2.5", chrome && "hidden sm:flex")}>
        <span className="truncate text-sm font-semibold tracking-tight text-[var(--ink)]">{company}</span>
        <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-[var(--ink-muted)]">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--money-up)] opacity-75" />
            <span className="relative inline-flex size-1.5 rounded-full bg-[var(--money-up)]" />
          </span>
          {isDemo() ? "DEMO" : "Plant live"}
        </span>
      </div>
      {chrome && Icon ? (
        <div className="flex min-w-0 items-center gap-2">
          <div className={cn("grid size-7 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)]")}>
            <Icon className="size-3.5" />
          </div>
          <span className="truncate text-sm font-semibold tracking-tight text-[var(--ink)]">{chrome.title}</span>
        </div>
      ) : null}
    </>
  )
}

function NavBranch({
  item,
  collapsed,
  pathname,
  search,
  onNavigate,
}: {
  item: NavItem
  collapsed: boolean
  pathname: string
  search: string
  onNavigate: () => void
}) {
  const Icon = item.icon
  const { user } = useAuth()
  const children = item.children?.filter((child) => !child.tab || canViewTab(user, child.tab)) ?? []
  const childActive = children.some((child) => navChildActive(pathname, search, child.to))
  const [open, setOpen] = useState(childActive)
  useEffect(() => {
    if (childActive) setOpen(true)
  }, [childActive])

  if (!children.length) {
    return (
      <NavLink
        to={item.to}
        title={item.label}
        onClick={onNavigate}
        className={({ isActive }) => cn(
          "nav-item group flex items-center gap-3 rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-all duration-150",
          collapsed ? "lg:justify-center lg:px-1.5" : "hover:translate-x-0.5",
          isActive
            ? "border-[var(--scheme)]/25 bg-[var(--scheme-soft)] text-[var(--scheme)]"
            : "border-transparent text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
        )}
      >
        {({ isActive }) => (
          <>
            <div className={cn(
              "grid size-8 shrink-0 place-items-center rounded-md",
              isActive ? "text-[var(--scheme)]" : "text-[var(--ink-soft)]"
            )}>
              <Icon className="size-4" />
            </div>
            {!collapsed && (
              <span className={cn("truncate flex-1 tracking-tight", isActive ? "font-medium text-[var(--scheme)]" : "text-[var(--ink)]")}>
                {item.label}
              </span>
            )}
          </>
        )}
      </NavLink>
    )
  }

  return (
    <div>
      {collapsed ? (
        <NavLink
          to={children[0].to}
          title={item.label}
          onClick={onNavigate}
          className={() => cn(
            "group flex items-center justify-center rounded-md px-1.5 py-2.5 text-[13px] font-medium transition-colors",
            childActive ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink-muted)] hover:bg-[var(--hover)]"
          )}
        >
          <Icon className="size-4" />
        </NavLink>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          title={item.label}
          onClick={() => setOpen((current) => !current)}
          className={cn(
            "group flex w-full items-center gap-3 rounded-md px-2.5 py-2.5 text-left text-[13px] font-medium transition-colors",
            childActive ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink-muted)] hover:bg-[var(--hover)]"
          )}
        >
          <div className={cn("grid size-8 shrink-0 place-items-center rounded-md", childActive ? "text-[var(--scheme)]" : "text-[var(--ink-soft)]")}>
            <Icon className="size-4" />
          </div>
          <span className={cn("truncate flex-1 tracking-tight", childActive ? "font-medium text-[var(--scheme)]" : "text-[var(--ink)]")}>
            {item.label}
          </span>
          <ChevronDown className={cn("size-3.5 shrink-0 transition", open && "rotate-180")} />
        </button>
      )}
      {!collapsed && open ? (
        <div className="mt-1 space-y-1 pl-8">
          {children.map((child) => {
            const active = navChildActive(pathname, search, child.to)
            return (
            <NavLink
              key={child.to}
              to={child.to}
              onClick={onNavigate}
              className={() => cn(
                "block rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors",
                active ? "bg-[var(--scheme-soft)] text-[var(--scheme)]" : "text-[var(--ink-muted)] hover:bg-[var(--hover)]"
              )}
            >
              {child.label}
            </NavLink>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function AppShell() {
  const { user, setUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const outlet = useOutlet()
  const pages = useRef(new Map<string, ReactNode>())
  if (outlet && !pages.current.has(location.pathname)) {
    pages.current.set(location.pathname, outlet)
  }

  useEffect(() => {
    if (!document.querySelector("[role='dialog']")) return
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    )
  }, [location.pathname])
  const [collapsed, setCollapsed] = useState(() => window.localStorage.getItem(STORAGE_KEY) === "1")
  const [navMode, setNavMode] = useState<"drawer" | "dock">(() => window.localStorage.getItem(NAV_KEY) === "drawer" ? "drawer" : "dock")
  const [mobileOpen, setMobileOpen] = useState(false)
  const docked = navMode === "dock"
  const [company, setCompany] = useState("Sai Daya Steel")
  const [notices, setNotices] = useState<Notice[]>([])
  const [unread, setUnread] = useState(0)
  const [bellOpen, setBellOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  const onColourPaletter = location.pathname === "/settings/colour-paletter"
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    CORE: true,
    OPERATIONS: true,
    INVENTORY: true,
    COMMERCE: true,
    ADMINISTRATION: true,
  })

  function anchorPage() {
    const stage = document.querySelector<HTMLElement>(".app-shell-stage")
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    const x = rect.width * 0.78
    const y = window.innerHeight / 2 - rect.top
    stage.style.transformOrigin = `${x}px ${y}px`
  }

  function toggleTheme() {
    if (onColourPaletter) return
    const next = !document.documentElement.classList.contains("dark")
    document.documentElement.classList.toggle("dark", next)
    window.localStorage.setItem(THEME_KEY, next ? "dark" : "light")
    setDark(next)
  }

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0")
  }, [collapsed])

  useEffect(() => {
    window.localStorage.setItem(NAV_KEY, navMode)
  }, [navMode])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    api<{ company_name: string }>("/api/company")
      .then((row) => setCompany(row.company_name || "Sai Daya Steel"))
      .catch(() => {})
    const timer = window.setTimeout(() => {
      prefetch([
        "/api/dashboard",
        "/api/sales/orders",
        "/api/customers/?page=1&page_size=100",
        "/api/products?page=1&page_size=100&brief=true",
        "/api/products?page=1&page_size=100&q=",
        "/api/products?page=1&page_size=500&brief=true",
        "/api/users/options",
        "/api/raw-materials/?page=1&page_size=100&q=",
        "/api/raw-materials/?page=1&page_size=100&brief=true",
        "/api/raw-materials/?page=1&page_size=500&brief=true",
        "/api/suppliers?page=1&page_size=100",
        "/api/suppliers?page=1&page_size=500",
        "/api/production-jobs/?page=1&page_size=50",
        "/api/purchase-orders",
        "/api/measurement-units?page=1&page_size=100",
        "/api/product-categories?page=1&page_size=100",
        "/api/raw-materials/categories?page=1&page_size=100",
        "/api/operations?page=1&page_size=100",
        "/api/reports/sales",
        "/api/reports/production",
        "/api/reports/inventory",
        "/api/company",
      ])
    }, 250)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      const [items, count] = await Promise.all([
        api<Notice[]>("/api/notifications"),
        api<{ count: number }>("/api/notifications/unread-count"),
      ])
      if (!alive) return
      setNotices(items)
      setUnread(count.count)
    }
    void load().catch(() => {})
    const t = window.setInterval(() => void load().catch(() => {}), 30000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {})
    setUser(null)
    navigate("/")
  }

  async function openNotice(item: Notice) {
    if (!item.read_at) {
      await api(`/api/notifications/${item.id}/read`, { method: "POST" }).catch(() => {})
      setUnread((n) => Math.max(0, n - 1))
    }
    setBellOpen(false)
    if (item.link) navigate(item.link)
  }

  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ")
  const links = NAV.filter((item) => item.show(user))
  const initials = [user?.first_name?.[0], user?.last_name?.[0]].filter(Boolean).join("").toUpperCase() || "U"

  // Group links by section for visual structure
  const sections = ["CORE", "OPERATIONS", "INVENTORY", "COMMERCE", "ADMINISTRATION"]

  return (
    <PageChromeProvider scrolled={scrolled}>
    <div className="app-root min-h-svh overflow-x-hidden bg-[var(--canvas)] text-[var(--ink)]" data-nav={navMode} data-drawer={mobileOpen ? "open" : "closed"}>
      {isDemo() ? <DemoWatermark /> : null}

      {/* ── Mobile slide-over backdrop ─────────────────────── */}
      <button
        type="button"
        aria-label="Close navigation"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        className={cn(
          "fixed inset-0 z-40 bg-transparent transition-opacity duration-500 ease-[cubic-bezier(0.4,0,0.2,1)]",
          docked && "hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setMobileOpen(false)}
      />

      {/* ── Sidebar (desktop + mobile slide-over) ─────────── */}
      <aside
        className={cn(
          "app-sidebar fixed inset-y-0 left-0 z-50 flex origin-left flex-col border-r border-[var(--line)] bg-[var(--sidebar)]",
          "transition-[width,transform,translate,scale] duration-500 ease-[cubic-bezier(0.4,0,0.2,1)]",
          docked ? "w-64 max-w-[85vw]" : "w-72 max-w-[85vw]",
          docked && (collapsed ? "lg:w-16" : "lg:w-64"),
          docked || mobileOpen
            ? "pointer-events-auto translate-x-0 scale-x-100"
            : "pointer-events-none -translate-x-full scale-x-90",
        )}
      >
        <div className={cn(
          "flex h-16 items-center gap-3 border-b border-[var(--line)] shrink-0",
          collapsed ? "lg:justify-center px-2" : "px-4"
        )}>
          <div className="relative shrink-0">
            <div className="mark-in grid size-9 place-items-center rounded-xl bg-[var(--scheme)] text-[15px] font-semibold tracking-tight text-[var(--scheme-fg)]">
              S
            </div>
          </div>

          {!collapsed && (
            <div className="min-w-0 flex-1 animate-slide-in">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">{company}</p>
              </div>
              <p className="text-[11px] font-medium text-[var(--ink-soft)]">Plant Workspace</p>
            </div>
          )}

          {/* Mobile close */}
          {!collapsed ? (
            <button
              type="button"
              className="ml-auto grid size-8 place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
              title={docked ? "Open the navigation from the side" : "Pin the navigation on the left"}
              aria-label={docked ? "Open the navigation from the side" : "Pin the navigation on the left"}
              onClick={() => {
                setNavMode(docked ? "drawer" : "dock")
                setMobileOpen(false)
              }}
            >
              <PanelLeft className="size-4" />
            </button>
          ) : null}
          {!docked ? (
            <button
              type="button"
              className="grid size-8 place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>

        {/* Nav links with colorful icon boxes and section groups */}
        <nav className="custom-scroll touch-scroll flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {sections.map((sec) => {
            const secLinks = links.filter((item) => item.section === sec)
            if (secLinks.length === 0) return null
            const open = openSections[sec] !== false

            return (
              <div key={sec} className="space-y-1">
                {!collapsed && (
                  <button
                    type="button"
                    aria-expanded={open}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-[var(--hover)]"
                    onClick={() => setOpenSections((current) => ({ ...current, [sec]: !open }))}
                  >
                    <span className="text-[11px] font-medium tracking-[0.4px] text-[var(--ink-soft)]">
                      {sec.charAt(0) + sec.slice(1).toLowerCase()}
                    </span>
                    <ChevronDown className={cn("size-3.5 text-[var(--ink-soft)] transition", open && "rotate-180")} />
                  </button>
                )}
                {(collapsed || open) && secLinks.map((item) => (
                  <NavBranch
                    key={item.to}
                    item={item}
                    collapsed={collapsed}
                    pathname={location.pathname}
                    search={location.search}
                    onNavigate={() => setMobileOpen(false)}
                  />
                ))}
              </div>
            )
          })}
        </nav>

        <div className="border-t border-[var(--line)] p-3 shrink-0">
          <div className={cn(
            "flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5",
            collapsed ? "lg:justify-center lg:border-transparent lg:bg-transparent lg:p-0" : ""
          )}>
            <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--scheme)] text-[11px] font-semibold text-[var(--scheme-fg)]">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--ink)] tracking-tight">{name}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-[11px] font-medium text-[var(--ink-soft)]">
                    {roleLabel(user?.role_name)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className={cn(
              "mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] transition-colors",
              collapsed ? "lg:justify-center px-0" : ""
            )}
          >
            <LogOut className="size-3.5 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* ── Main content area ─────────────────────────────── */}
      <div className={cn(
        "app-shell-stage flex min-h-svh flex-col min-w-0 w-full max-w-full overflow-x-hidden",
        docked && (collapsed ? "pl-16 lg:pl-16" : "pl-64"),
      )}>

        <header
          className={cn(
            "app-header fixed top-0 right-0 z-30 flex h-16 items-center gap-2 sm:gap-3 px-4 sm:px-6 transition-[left] duration-200 ease-out",
            docked ? (collapsed ? "left-16" : "left-64") : "left-0",
            scrolled
              ? "border-b border-[var(--line)] bg-[var(--chrome)]"
              : "border-b border-[var(--line)] bg-[var(--chrome)]",
          )}
        >

          {/* Mobile hamburger */}
          <button
            type="button"
            className={cn(
              "grid size-9 place-items-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] transition-colors",
              docked && "hidden",
            )}
            onClick={() => {
              anchorPage()
              setMobileOpen(true)
            }}
          >
            <Menu className="size-4.5" />
          </button>

          {/* Desktop sidebar toggle */}
          <button
            type="button"
            className={cn(
              "size-9 place-items-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] transition-colors",
              docked ? "hidden lg:grid" : "hidden",
            )}
            onClick={() => setCollapsed((c) => !c)}
          >
            <PanelLeft className="size-4.5" />
          </button>

          <HeaderIdentity company={company} />

          {/* Right actions */}
          <div className="relative ml-auto flex items-center gap-2.5">
            <div id="header-range" className="flex items-center" />
            <AccessNoticeDialog />
            {/* Notification bell */}
            <button
              type="button"
              className="relative grid size-9 place-items-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)] transition-colors"
              onClick={() => setBellOpen((o) => !o)}
            >
              <Bell className="size-4.5" />
              {unread > 0 && (
                <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-rose-400" />
              )}
            </button>

            {/* Notification dropdown */}
            {bellOpen && (
              <div className="pop-grow absolute right-0 top-full z-40 mt-2 w-80 origin-top-right overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] shadow-xl dark:shadow-none">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
                  <p className="text-[13px] font-semibold tracking-tight text-[var(--ink)]">Notifications</p>
                  {unread > 0 && (
                    <span className="rounded-full bg-[var(--scheme-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--scheme)]">
                      {unread} new
                    </span>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto custom-scroll divide-y divide-[var(--line)]">
                  {notices.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px] text-[var(--ink-soft)]">All caught up</p>
                  ) : notices.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={cn(
                        "block w-full px-4 py-2.5 text-left hover:bg-[var(--hover)] transition-colors",
                        !item.read_at && "bg-[var(--scheme-soft)] border-l-2 border-l-[var(--scheme)]"
                      )}
                      onClick={() => void openNotice(item)}
                    >
                      <div className="flex items-start gap-2">
                        {!item.read_at && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--scheme)]" />}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--ink)] truncate">{item.title}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] line-clamp-2">{item.body}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={onColourPaletter}
              aria-disabled={onColourPaletter}
              title={onColourPaletter ? "Dark/light mode is disabled on Colour Paletter" : undefined}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={dark}
              className={cn(
                "grid size-9 place-items-center rounded-lg text-[var(--ink-muted)] transition-colors",
                onColourPaletter
                  ? "cursor-not-allowed opacity-35"
                  : "hover:bg-[var(--hover)] hover:text-[var(--ink)]",
              )}
              onClick={toggleTheme}
            >
              {dark ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
            </button>

            {/* Avatar / profile link */}
            <NavLink
              to="/profile"
              className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-[var(--hover)]"
            >
              <div className="grid size-7 place-items-center rounded-lg bg-[var(--scheme)] text-[10px] font-semibold text-[var(--scheme-fg)]">
                {initials}
              </div>
              <span className="hidden md:block text-xs font-semibold text-[var(--ink)]">{name}</span>
            </NavLink>
          </div>
        </header>

        {/* ── Page content ── */}
        <main className="mx-auto flex-1 min-w-0 w-full max-w-[1440px] p-4 pt-20 sm:p-6 sm:pt-24 lg:p-8 lg:pt-24 overflow-x-hidden">
          {[...pages.current.entries()].map(([path, node]) => (
            <div key={path} data-page={path} className={path === location.pathname ? "page-live min-w-0" : "hidden"}>
              {node}
            </div>
          ))}
        </main>
      </div>
    </div>
    </PageChromeProvider>
  )
}
