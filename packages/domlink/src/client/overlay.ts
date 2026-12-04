/**
 * domlink client overlay — invisible until Alt/Option is held.
 * Injected only in development mode. Bundled as IIFE by tsup.
 */

const ATTR = 'data-domlink'
const WS_PATH = '/__domlink/ws'
const SSE_PATH = '/__domlink/events'
const OPEN_PATH = '/__domlink/open'
const STYLE_ID = '__domlink-styles'
const HIGHLIGHT_CLASS = '__domlink-highlight'
const FLASH_CLASS = '__domlink-flash'
const TOOLTIP_ID = '__domlink-tooltip'
const FLASH_MS = 1500

declare global {
  interface Window {
    __domlinkInstalled?: boolean
    __domlinkFlash?: (loc: string) => void
  }
}

if (!window.__domlinkInstalled) {
  window.__domlinkInstalled = true
  initDomlinkOverlay()
}

function initDomlinkOverlay() {
  let altHeld = false
  let currentEl: Element | null = null
  let tooltip: HTMLDivElement | null = null
  let ws: WebSocket | null = null
  let es: EventSource | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
.${HIGHLIGHT_CLASS} {
  outline: 2px solid rgba(56, 189, 248, 0.9) !important;
  outline-offset: 2px !important;
  cursor: alias !important;
}
.${FLASH_CLASS} {
  outline: 2px solid rgba(52, 211, 153, 0.95) !important;
  outline-offset: 3px !important;
  animation: __domlink-pulse 1.5s ease-out;
}
@keyframes __domlink-pulse {
  0% { outline-color: rgba(52, 211, 153, 1); outline-offset: 6px; }
  40% { outline-color: rgba(52, 211, 153, 0.95); outline-offset: 3px; }
  100% { outline-color: rgba(52, 211, 153, 0); outline-offset: 0; }
}
#${TOOLTIP_ID} {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  background: rgba(15, 23, 42, 0.92);
  color: #e2e8f0;
  font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  padding: 4px 8px;
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.25);
  max-width: min(90vw, 480px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: none;
}
`
    document.head.appendChild(style)
  }

  function ensureTooltip() {
    if (tooltip) return tooltip
    tooltip = document.createElement('div')
    tooltip.id = TOOLTIP_ID
    document.documentElement.appendChild(tooltip)
    return tooltip
  }

  function findTagged(el: EventTarget | null): Element | null {
    if (!(el instanceof Element)) return null
    return el.closest(`[${ATTR}]`)
  }

  function clearHighlight() {
    if (currentEl) {
      currentEl.classList.remove(HIGHLIGHT_CLASS)
      currentEl = null
    }
    if (tooltip) tooltip.style.display = 'none'
  }

  function showHighlight(el: Element, clientX: number, clientY: number) {
    ensureStyles()
    if (currentEl !== el) {
      clearHighlight()
      currentEl = el
      el.classList.add(HIGHLIGHT_CLASS)
    }
    const loc = el.getAttribute(ATTR) || ''
    const tip = ensureTooltip()
    tip.textContent = loc
    tip.style.display = 'block'
    const pad = 12
    let x = clientX + pad
    let y = clientY + pad
    requestAnimationFrame(() => {
      const rect = tip.getBoundingClientRect()
      if (x + rect.width > window.innerWidth - 8) x = clientX - rect.width - pad
      if (y + rect.height > window.innerHeight - 8) y = clientY - rect.height - pad
      tip.style.left = `${Math.max(8, x)}px`
      tip.style.top = `${Math.max(8, y)}px`
    })
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Alt') {
      altHeld = true
      ensureStyles()
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    if (e.key === 'Alt') {
      altHeld = false
      clearHighlight()
    }
  }

  function onBlur() {
    altHeld = false
    clearHighlight()
  }

  function onMouseMove(e: MouseEvent) {
    if (!altHeld && !e.altKey) {
      if (currentEl) clearHighlight()
      return
    }
    altHeld = true
    const el = findTagged(e.target)
    if (el) showHighlight(el, e.clientX, e.clientY)
    else clearHighlight()
  }

  function onClick(e: MouseEvent) {
    if (!e.altKey) return
    const el = findTagged(e.target)
    if (!el) return

    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()

    const loc = el.getAttribute(ATTR)
    if (!loc) return

    fetch(`${OPEN_PATH}?loc=${encodeURIComponent(loc)}`).catch(() => {})
  }

  function normalizeAttr(value: string): string {
    return value.replace(/\\/g, '/').replace(/:(\d+):\d+$/, ':$1')
  }

  function flashLoc(loc: string) {
    ensureStyles()
    const want = normalizeAttr(loc)
    const wantFile = want.replace(/:\d+$/, '')
    const wantLine = want.slice(wantFile.length + 1)

    const all = Array.from(document.querySelectorAll(`[${ATTR}]`))
    const targets = all.filter((el) => {
      const v = normalizeAttr(el.getAttribute(ATTR) || '')
      if (v === want) return true
      const vFile = v.replace(/:\d+$/, '')
      const vLine = v.slice(vFile.length + 1)
      if (vLine !== wantLine) return false
      return (
        vFile === wantFile ||
        vFile.endsWith('/' + wantFile) ||
        wantFile.endsWith('/' + vFile) ||
        vFile.split('/').pop() === wantFile.split('/').pop()
      )
    })

    if (!targets.length) return

    targets[0].scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })

    for (const el of targets) {
      el.classList.remove(FLASH_CLASS)
      void (el as HTMLElement).offsetWidth
      el.classList.add(FLASH_CLASS)
      window.setTimeout(() => el.classList.remove(FLASH_CLASS), FLASH_MS)
    }
  }

  function handleBridgeMessage(raw: string) {
    try {
      const msg = JSON.parse(raw) as { type?: string; loc?: string }
      if (msg.type === 'flash' && msg.loc) flashLoc(msg.loc)
    } catch {
      // ignore
    }
  }

  function connectSse() {
    if (es) {
      try {
        es.close()
      } catch {
        /* ignore */
      }
    }
    try {
      es = new EventSource(SSE_PATH)
    } catch {
      scheduleReconnect()
      return
    }
    es.onmessage = (ev) => handleBridgeMessage(String(ev.data))
    es.onerror = () => {
      try {
        es?.close()
      } catch {
        /* ignore */
      }
      es = null
      scheduleReconnect()
    }
  }

  function connectWs() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${proto}//${location.host}${WS_PATH}`

    try {
      ws = new WebSocket(url)
    } catch {
      return
    }

    ws.addEventListener('message', (ev) => handleBridgeMessage(String(ev.data)))
    ws.addEventListener('close', () => {
      ws = null
    })
    ws.addEventListener('error', () => {
      try {
        ws?.close()
      } catch {
        /* ignore */
      }
    })
  }

  function scheduleReconnect() {
    if (reconnectTimer) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connectSse()
      connectWs()
    }, 2000)
  }

  window.addEventListener('message', (ev) => {
    if (ev.data?.type === 'domlink:flash' && ev.data.loc) flashLoc(ev.data.loc)
  })

  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('keyup', onKeyUp, true)
  window.addEventListener('blur', onBlur)
  document.addEventListener('mousemove', onMouseMove, true)
  document.addEventListener('click', onClick, true)

  connectSse()
  connectWs()
  window.__domlinkFlash = flashLoc
}
