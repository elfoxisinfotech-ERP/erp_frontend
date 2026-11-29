import { Link } from "react-router-dom"
import { Boxes, Factory, FileText, LayoutDashboard, Package, ShoppingCart } from "lucide-react"

const modules = [
  { icon: LayoutDashboard, title: "Dashboard", text: "Today’s jobs, stock, and sales in one view." },
  { icon: Factory, title: "Production", text: "Job cards, stages, and the people on each line." },
  { icon: Package, title: "Inventory", text: "Finished goods and raw material on hand." },
  { icon: ShoppingCart, title: "Purchases", text: "Orders, arrivals, and supplier payments." },
  { icon: FileText, title: "Sales", text: "Customers, invoices, and what is still unpaid." },
  { icon: Boxes, title: "Materials", text: "Grades, suppliers, and what each product uses." },
]

export function LandingPage() {
  return (
    <div className="min-h-svh bg-[var(--canvas)] text-[var(--ink)]">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--chrome)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--scheme)] text-sm font-semibold text-[var(--scheme-fg)]">S</span>
            <span className="truncate text-sm font-semibold tracking-tight text-[var(--ink)]">Sai Daya Steel</span>
          </Link>
          <Link
            to="/login"
            className="ml-auto inline-flex h-10 items-center rounded-lg bg-[var(--scheme)] px-4 text-sm font-medium text-[var(--scheme-fg)] transition-colors hover:bg-[var(--scheme-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--scheme)]"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-end gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:py-24">
          <div className="min-w-0 lg:col-span-6">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--scheme)]">Plant workspace</p>
            <h1 className="mt-3 max-w-[14ch] text-[2rem] font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              The floor, the stock, and the invoices.
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[var(--ink-muted)]">
              Sai Daya Steel keeps production, purchases, and sales in the same place the team already uses.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[var(--scheme)] px-5 text-sm font-medium text-[var(--scheme-fg)] transition-colors hover:bg-[var(--scheme-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--scheme)]"
              >
                Sign in
              </Link>
              <a
                href="#modules"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-5 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--scheme)]"
              >
                See the modules
              </a>
            </div>
          </div>

          <ul className="lg:col-span-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--line)] min-[420px]:grid-cols-2">
            {modules.slice(0, 4).map((item) => (
              <li key={item.title} className="min-w-0 bg-[var(--surface)] p-6">
                <p className="text-sm font-medium text-[var(--ink)]">{item.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="modules" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
          <h2 className="text-2xl font-semibold tracking-tight">What the workspace covers</h2>
          <div className="stagger-grid mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((item) => {
              const Icon = item.icon
              return (
                <article key={item.title} className="interactive-card group min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6">
                  <div className="grid size-9 place-items-center rounded-lg bg-[var(--scheme-soft)] text-[var(--scheme)] transition-transform duration-200 group-hover:scale-110">
                    <Icon className="size-4" />
                  </div>
                  <h3 className="mt-4 text-base font-medium text-[var(--ink)]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">{item.text}</p>
                </article>
              )
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] px-4 py-6 text-sm text-[var(--ink-soft)] sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span>Sai Daya Steel</span>
          <span>ERP</span>
        </div>
      </footer>
    </div>
  )
}
