import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { useNavigate } from "react-router-dom"

const HOLD_MS = 1000
const FADE_MS = 520

document.documentElement.classList.remove("hold-opening", "hold-fade")

function easeInOut(value: number) {
  return value < 0.5 ? 2 * value * value : 1 - ((-2 * value + 2) ** 2) / 2
}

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
  const holding = useRef(false)
  const frame = useRef(0)
  const started = useRef(0)
  const [progress, setProgress] = useState(0)
  const [hover, setHover] = useState(false)

  function stop() {
    holding.current = false
    cancelAnimationFrame(frame.current)
    setProgress(0)
  }

  function tick(now: number) {
    const raw = Math.min(1, (now - started.current) / HOLD_MS)
    setProgress(easeInOut(raw))
    if (!holding.current) return
    if (raw < 1) {
      frame.current = requestAnimationFrame(tick)
      return
    }
    holding.current = false
    open()
  }

  function open() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      navigate(to)
      return
    }
    const veil = document.createElement("div")
    veil.setAttribute("data-hold-fade", "true")
    veil.style.position = "fixed"
    veil.style.inset = "0"
    veil.style.zIndex = "80"
    veil.style.background = "var(--canvas)"
    veil.style.opacity = "0"
    veil.style.pointerEvents = "none"
    veil.style.transition = `opacity ${FADE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
    document.body.appendChild(veil)

    const fade = (opacity: string) => new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        veil.removeEventListener("transitionend", onEnd)
        resolve()
      }
      const onEnd = (event: TransitionEvent) => {
        if (event.target === veil && event.propertyName === "opacity") finish()
      }
      veil.addEventListener("transitionend", onEnd)
      window.setTimeout(finish, FADE_MS + 80)
      void veil.offsetWidth
      requestAnimationFrame(() => {
        veil.style.opacity = opacity
      })
    })

    const path = new URL(to, window.location.origin).pathname
    const arrived = new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        document.documentElement.removeEventListener("erp-page", onPage)
        resolve()
      }
      const onPage = (event: Event) => {
        const detail = (event as CustomEvent<string>).detail
        if (detail === path) finish()
      }
      document.documentElement.addEventListener("erp-page", onPage)
      window.setTimeout(finish, 2000)
    })

    void fade("1").then(() => {
      document.documentElement.classList.add("hold-fade")
      navigate(to)
      return arrived
    }).then(() => fade("0")).finally(() => {
      veil.remove()
      document.documentElement.classList.remove("hold-fade")
    })
  }

  function begin(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target.closest("a, button, input, select, textarea")) return
    holding.current = true
    started.current = performance.now()
    event.currentTarget.setPointerCapture(event.pointerId)
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(tick)
  }

  return (
    <div
      className={className}
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <div className="relative">
        {children}
        <span
          className="pointer-events-none absolute inset-x-4 bottom-4 text-center text-[10px] font-medium uppercase tracking-[0.28em] text-[var(--ink)] transition-opacity duration-200"
          style={{ opacity: hover && progress === 0 ? 0.42 : 0 }}
        >
          Hold to open
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-3 bottom-2 h-0.5 origin-left rounded-full bg-[var(--scheme)] shadow-[0_0_10px_var(--scheme)]"
          style={{ transform: `scaleX(${progress})`, opacity: progress > 0 ? 1 : 0 }}
        />
      </div>
    </div>
  )
}
