import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] shadow-none transition-all outline-none focus-visible:border-[var(--scheme)] focus-visible:ring-2 focus-visible:ring-[var(--scheme)]/20 disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Input }
