import * as React from "react"

let popX = 0
let popY = 0
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (event) => {
    popX = event.clientX
    popY = event.clientY
  }, true)
}
import { cn } from "cn"
import { Dialog as DialogPrimitive } from "radix-ui"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}
function DialogTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}
function DialogPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}
function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-sm duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & { showCloseButton?: boolean }) {
  const clean = className ? className.replace(/\b(relative|fixed)\b/g, "").trim() : ""
  const hasMaxW = clean && /\b(sm:|md:|lg:)?max-w-/.test(clean)
  const contentRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const node = contentRef.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    node.style.transformOrigin = `${popX - rect.left}px ${popY - rect.top}px`
  }, [])

  return (
    <DialogPortal>
      <DialogOverlay />
      {/* Full-screen scroll container — critical for mobile */}
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto pointer-events-none">
        <DialogPrimitive.Content
          ref={contentRef}
          data-slot="dialog-content"
          className={cn(
            // Mobile: slide up from bottom, full width, rounded top corners only
            "pointer-events-auto relative w-full max-h-[90vh] sm:max-h-[88vh]",
            "flex flex-col gap-4 overflow-y-auto",
            "rounded-t-2xl sm:rounded-xl",
            "border border-[var(--line-strong)] bg-[var(--surface)] p-5 sm:p-6",
            "text-sm text-[var(--ink)] shadow-xl dark:shadow-none",
            "outline-none form-scroll",
            "pop-grow",
            !hasMaxW && "sm:max-w-xl",
            clean
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-4 right-4 text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--hover)]"
              >
                <XIcon className="size-4" />
                <span className="sr-only">Close</span>
              </Button>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </div>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("flex flex-col gap-1.5", className)} {...props} />
}

function DialogFooter({ className, showCloseButton = false, children, ...props }: React.ComponentProps<"div"> & { showCloseButton?: boolean }) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-4 border-t border-[var(--line)]", className)}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-base font-medium text-[var(--ink)] tracking-tight leading-snug", className)}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-[var(--ink-soft)]", className)}
      {...props}
    />
  )
}

export { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger }
