import { useEffect } from "react"

const MARK_ID = "erp-demo-watermark"
const MARK_STYLE = [
  "position:fixed",
  "inset:0",
  "z-index:2147483646",
  "display:flex",
  "align-items:center",
  "justify-content:center",
  "overflow:hidden",
  "pointer-events:none",
  "user-select:none",
  "font-size:22vw",
  "font-weight:700",
  "letter-spacing:0.18em",
  "line-height:1",
  "white-space:nowrap",
  "color:var(--ink)",
  "opacity:0.08",
  "transform:rotate(-28deg)",
].join(";")

function paintMark() {
  let node = document.getElementById(MARK_ID)
  if (!node) {
    node = document.createElement("div")
    node.id = MARK_ID
    node.setAttribute("aria-hidden", "true")
    document.documentElement.appendChild(node)
  }
  if (node.textContent !== "DEMO") node.textContent = "DEMO"
  if (node.getAttribute("style") !== MARK_STYLE) node.setAttribute("style", MARK_STYLE)
}

export function DemoWatermark() {
  useEffect(() => {
    document.documentElement.dataset.demo = "true"
    paintMark()
    const node = document.getElementById(MARK_ID)
    const observer = new MutationObserver(() => {
      const current = document.getElementById(MARK_ID)
      if (!current || current.textContent !== "DEMO" || current.getAttribute("style") !== MARK_STYLE) {
        paintMark()
      }
    })
    observer.observe(document.documentElement, { childList: true })
    if (node) observer.observe(node, { attributes: true, characterData: true, subtree: true, attributeFilter: ["style", "class", "hidden"] })
    return () => {
      observer.disconnect()
      delete document.documentElement.dataset.demo
      document.getElementById(MARK_ID)?.remove()
    }
  }, [])
  return null
}
