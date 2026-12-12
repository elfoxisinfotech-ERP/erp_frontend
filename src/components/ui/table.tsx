"use client"
import * as React from "react"
import { cn } from "cn"

function Table({ className, bare = false, ...props }: React.ComponentProps<"table"> & { bare?: boolean }) {
  const table = <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props} />
  if (bare) return table
  return (
    <div data-slot="table-container" className="relative w-full max-w-full overflow-hidden touch-scroll rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-xs dark:shadow-none">
      {table}
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:border-[var(--line)] bg-[var(--surface-2)]", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0 divide-y divide-[var(--line)]", className)} {...props} />
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-[var(--line)] transition-colors hover:bg-[var(--hover)] text-[var(--ink)] active:bg-[var(--surface-2)]",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-11 px-4 text-left align-middle font-medium whitespace-nowrap text-[11px] uppercase tracking-[0.4px] text-[var(--ink-soft)]",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("px-4 py-3 align-middle whitespace-nowrap text-[var(--ink)] text-[13px]", className)}
      {...props}
    />
  )
}

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell }
