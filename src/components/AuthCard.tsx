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
      <header className="flex h-14 items-center border-b border-[var(--line)] px-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--scheme)] text-sm font-semibold text-white">S</span>
          <span className="truncate text-sm font-semibold tracking-tight">Sai Daya Steel</span>
        </Link>
      </header>

      <div className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:px-6 sm:py-12">
        <div className="w-full max-w-[24rem] min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{description}</p>
          <div className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6">
            {children}
            {footer ? <div className="mt-4 border-t border-[var(--line)] pt-4 text-sm">{footer}</div> : null}
          </div>
        </div>
      </div>
    </main>
  )
}
