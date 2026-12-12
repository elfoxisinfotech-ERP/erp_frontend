import { type ComponentProps, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export type BlockSize = "1x1" | "1x2" | "2x1"

const SIZE_CLASS: Record<BlockSize, string> = {
  "1x1": "bento-1x1",
  "1x2": "bento-1x2",
  "2x1": "bento-2x1",
}

/**
 * Uniform bordered block container (`1x1` horizontal, `1x2` wide, or `2x1` tall)
 * with subtle border glow when navigable/interactive.
 */
export function BentoBlock({
  size = "1x1",
  to,
  interactive = Boolean(to),
  reveal = false,
  className,
  children,
}: {
  size?: BlockSize
  to?: string
  interactive?: boolean
  reveal?: boolean
  className?: string
  children: ReactNode
}) {
  const classes = cn(
    "bento-block flex min-h-0 flex-col overflow-hidden p-5",
    SIZE_CLASS[size],
    interactive ? "bento-block-link" : "bento-block-static",
    reveal && "mask-reveal",
    className,
  )

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    )
  }

  return <section className={classes}>{children}</section>
}

/** Consistent muted section label inside a bento block. */
export function BlockLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]", className)}>
      {children}
    </p>
  )
}

/** Crossfades binary/stateful icon changes with a crisp micro-blur transition. */
export function BlurIconSwap({
  swapKey,
  children,
  className,
}: {
  swapKey: string | number | boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span key={String(swapKey)} className={cn("icon-blur-in inline-flex items-center justify-center", className)}>
      {children}
    </span>
  )
}

/** Height-auto smooth disclosure container with optional unlock hairline flash. */
export function AccordionReveal({
  open,
  flashKey,
  className,
  innerClassName,
  children,
}: {
  open: boolean
  flashKey?: string | number | boolean
  className?: string
  innerClassName?: string
  children: ReactNode
}) {
  return (
    <div className={cn("accordion-grid", className)} data-open={open}>
      <div className={cn("accordion-inner", open && flashKey ? "unlock-flash" : "", innerClassName)}>
        {children}
      </div>
    </div>
  )
}

/** Tactile button that pulses with a scheme ring and swaps briefly to confirmed state on demand. */
export function ConfirmButton({
  confirmed,
  confirmedLabel = "Saved",
  children,
  className,
  ...props
}: ComponentProps<typeof Button> & {
  confirmed?: boolean
  confirmedLabel?: string
}) {
  return (
    <Button
      className={cn(confirmed && "confirm-pulse", className)}
      {...props}
    >
      {confirmed ? (
        <span className="icon-blur-in inline-flex items-center gap-1.5">
          <Check className="size-4" />
          {confirmedLabel}
        </span>
      ) : (
        children
      )}
    </Button>
  )
}

/** Layout-matched bento skeleton to preserve <400ms perceived layout stability while loading. */
export function BentoSkeletonGrid({
  blocks,
  label = "Loading blocks",
}: {
  blocks: BlockSize[]
  label?: string
}) {
  return (
    <div className="bento-grid" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {blocks.map((size, index) => (
        <div
          key={`${size}-${index}`}
          className={cn(
            "bento-block bento-block-static flex flex-col justify-between p-5",
            SIZE_CLASS[size],
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-10" />
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-40" />
            {size === "2x1" ? <Skeleton className="h-24 w-full rounded-lg" /> : null}
          </div>
        </div>
      ))}
    </div>
  )
}
