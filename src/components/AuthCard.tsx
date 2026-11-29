import type { ReactNode } from "react"
import { Link } from "react-router-dom"

export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <main className="flex min-h-svh flex-col bg-[var(--canvas)] text-[var(--ink)]">
      <header className="flex h-16 items-center border-b border-[var(--line)] px-4 sm:px-8">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--scheme)] text-sm font-semibold text-[var(--scheme-fg)]">S</span>
          <span className="truncate text-sm font-semibold tracking-tight text-[var(--ink)]">Sai Daya Steel</span>
        </Link>
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-center gap-8 px-4 py-10 sm:px-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--scheme)]">Plant Workspace</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--ink-muted)]">{description}</p>
        </div>
        <div className="lg:col-span-7">
          <div className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
            {children}
            {footer ? <div className="mt-5 border-t border-[var(--line)] pt-4 text-sm">{footer}</div> : null}
          </div>
        </div>
      </div>
    </main>
  )
}
