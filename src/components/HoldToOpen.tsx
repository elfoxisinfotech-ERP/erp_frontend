import type { MouseEvent as ReactMouseEvent, ReactNode } from "react"
import { useNavigate } from "react-router-dom"

export function HoldToOpen({
  to,
  children,
  className,
}: {
  to: string
  children: ReactNode
  className?: string
}) {
  const navigate = useNavigate()

  function open(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target.closest("a, button, input, select, textarea")) return
    navigate(to)
  }

  return (
    <div className={["cursor-pointer", className].filter(Boolean).join(" ")} onClick={open}>
      {children}
    </div>
  )
}
