import { useCallback, useEffect, useRef, useState } from "react"

/** Triggers a brief confirmation state after a committed write completes. */
export function useConfirmPulse(durationMs = 1250) {
  const [confirmed, setConfirmed] = useState(false)
  const timer = useRef<number | null>(null)

  const trigger = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    setConfirmed(true)
    timer.current = window.setTimeout(() => {
      setConfirmed(false)
      timer.current = null
    }, durationMs)
  }, [durationMs])

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [])

  return { confirmed, trigger }
}
