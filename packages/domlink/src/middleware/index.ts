import type { IncomingMessage, ServerResponse, Server as HttpServer } from 'node:http'
import type { Duplex } from 'node:stream'
import fs from 'node:fs'
import path from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import launchEditor from 'launch-editor'
import {
  DOMLINK_PREFIX,
  isProduction,
  resolveLoc,
  writePortFile,
  normalizeLocKey,
} from '../utils.js'
import { revealInIde } from '../ide-bridge.js'

export interface DomlinkMiddlewareOptions {
  root: string
  /** Base URL path prefix, default /__domlink */
  prefix?: string
}

export interface DomlinkBridge {
  middleware: (req: IncomingMessage, res: ServerResponse, next: () => void) => void
  attach: (server: HttpServer) => void
  broadcast: (msg: unknown) => void
  flash: (loc: string) => void
  getClientScript: () => string
  injectHtml: (html: string) => string
}

function findClientScriptPath(): string | null {
  const candidates = [
    path.join(process.cwd(), 'node_modules/@domlink/domlink/dist/client.iife.js'),
    path.join(process.cwd(), '../packages/domlink/dist/client.iife.js'),
    path.join(process.cwd(), 'packages/domlink/dist/client.iife.js'),
    path.join(process.cwd(), 'dist/client.iife.js'),
  ]

  for (const c of candidates) {
    try {
      const resolved = path.resolve(c)
      if (fs.existsSync(resolved)) return resolved
    } catch {
      // ignore
    }
  }
  return null
}

function loadClientScript(): string {
  // Don't cache forever — rebuilds should show up after refresh
  const scriptPath = findClientScriptPath()
  if (scriptPath && scriptPath.endsWith('.js')) {
    return fs.readFileSync(scriptPath, 'utf8')
  }
  return getInlineClientFallback()
}

export function createDomlinkBridge(options: DomlinkMiddlewareOptions): DomlinkBridge {
  const root = options.root
  const prefix = options.prefix ?? DOMLINK_PREFIX
  const wsClients = new Set<WebSocket>()
  const sseClients = new Set<ServerResponse>()
  let wss: WebSocketServer | null = null

  function broadcast(msg: unknown) {
    const data = JSON.stringify(msg)

    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) client.send(data)
    }

    // SSE is the reliable channel (Vite HMR often steals WebSocket upgrades)
    const chunk = `data: ${data}\n\n`
    for (const res of sseClients) {
      try {
        res.write(chunk)
      } catch {
        sseClients.delete(res)
      }
    }
  }

  function flash(loc: string) {
    const normalized = normalizeLocKey(loc)
    broadcast({ type: 'flash', loc: normalized })
    // Also broadcast path variants so IDE workspace-relative paths match Vite tags
    for (const variant of locVariants(normalized, root)) {
      if (variant !== normalized) broadcast({ type: 'flash', loc: variant })
    }
  }

  function getClientScript() {
    return loadClientScript()
  }

  function injectHtml(html: string): string {
    if (isProduction()) return html
    if (html.includes('/__domlink/client.js') || html.includes('__domlink-styles')) return html
    const tag = `<script src="${prefix}/client.js" defer></script>`
    if (html.includes('</body>')) {
      return html.replace('</body>', `${tag}\n</body>`)
    }
    return html + tag
  }

  function sendJson(res: ServerResponse, status: number, body: unknown) {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.end(JSON.stringify(body))
  }

  function middleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (isProduction()) return next()

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    if (!url.pathname.startsWith(prefix)) return next()

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
      res.end()
      return
    }

    if (url.pathname === `${prefix}/client.js`) {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(getClientScript())
      return
    }

    // Server-Sent Events — primary flash channel
    if (url.pathname === `${prefix}/events`) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      })
      res.write(`data: ${JSON.stringify({ type: 'connected', version: '0.1.0' })}\n\n`)
      sseClients.add(res)
      const keepAlive = setInterval(() => {
        try {
          res.write(': ping\n\n')
        } catch {
          clearInterval(keepAlive)
          sseClients.delete(res)
        }
      }, 15000)
      req.on('close', () => {
        clearInterval(keepAlive)
        sseClients.delete(res)
      })
      return
    }

    if (url.pathname === `${prefix}/open`) {
      const loc = url.searchParams.get('loc')
      if (!loc) return sendJson(res, 400, { ok: false, error: 'Missing loc' })
      try {
        const { file, line, column } = resolveLoc(loc, root)
        if (!fs.existsSync(file)) {
          return sendJson(res, 404, { ok: false, error: `File not found: ${file}` })
        }
        void revealInIde(file, line, column, root).then((handled) => {
          if (!handled) launchEditor(`${file}:${line}:${column}`)
        })
        return sendJson(res, 200, { ok: true, file, line, column })
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: String(err) })
      }
    }

    if (url.pathname === `${prefix}/flash`) {
      const loc = url.searchParams.get('loc')
      if (!loc) return sendJson(res, 400, { ok: false, error: 'Missing loc' })
      flash(loc)
      return sendJson(res, 200, {
        ok: true,
        loc,
        clients: wsClients.size + sseClients.size,
        sse: sseClients.size,
        ws: wsClients.size,
      })
    }

    if (url.pathname === `${prefix}/health`) {
      return sendJson(res, 200, {
        ok: true,
        clients: wsClients.size + sseClients.size,
        sse: sseClients.size,
        ws: wsClients.size,
      })
    }

    next()
  }

  function attach(server: HttpServer) {
    if (isProduction()) return

    wss = new WebSocketServer({ noServer: true })

    server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
      if (url.pathname !== `${prefix}/ws`) return

      wss!.handleUpgrade(req, socket, head, (ws) => {
        wsClients.add(ws)
        ws.on('close', () => wsClients.delete(ws))
        ws.send(JSON.stringify({ type: 'connected', version: '0.1.0' }))
      })
    })

    const tryWritePort = () => {
      const addr = server.address()
      if (addr && typeof addr === 'object' && addr.port) {
        writePortFile(addr.port, root)
      }
    }
    if (server.listening) tryWritePort()
    else server.once('listening', tryWritePort)
  }

  return { middleware, attach, broadcast, flash, getClientScript, injectHtml }
}

/** Expand IDE/workspace paths into Vite-relative tags (and vice versa). */
function locVariants(loc: string, root: string): string[] {
  const match = loc.match(/^(.+):(\d+)$/)
  if (!match) return [loc]
  const [, file, line] = match
  const variants = new Set<string>([loc])

  const parts = file.split('/')
  // playground/src/App.tsx → src/App.tsx
  if (parts.length > 1) {
    variants.add(`${parts.slice(1).join('/')}:${line}`)
  }
  // basename
  variants.add(`${parts[parts.length - 1]}:${line}`)

  // absolute → relative to vite root
  if (path.isAbsolute(file)) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (rel && !rel.startsWith('..')) variants.add(`${rel}:${line}`)
  }

  return [...variants]
}

function getInlineClientFallback(): string {
  return `(()=>{const A="data-domlink",P="/__domlink/open",E="/__domlink/events",HC="__domlink-highlight",FC="__domlink-flash",TID="__domlink-tooltip";let alt=false,cur=null,tip=null;function styles(){if(document.getElementById("__domlink-styles"))return;const s=document.createElement("style");s.id="__domlink-styles";s.textContent=\`.\${HC}{outline:2px solid rgba(56,189,248,.9)!important;outline-offset:2px!important;cursor:alias!important}.\${FC}{outline:2px solid rgba(52,211,153,.95)!important;outline-offset:3px!important;animation:__domlink-pulse 1.5s ease-out}@keyframes __domlink-pulse{0%{outline-offset:6px}40%{outline-offset:3px}100%{outline-color:transparent;outline-offset:0}}#\${TID}{position:fixed;z-index:2147483647;pointer-events:none;background:rgba(15,23,42,.92);color:#e2e8f0;font:12px/1.4 ui-monospace,monospace;padding:4px 8px;border-radius:4px;display:none}\`;document.head.appendChild(s)}function flash(loc){styles();const want=String(loc).replace(/\\\\/g,"/").replace(/:(\\\\d+):\\\\d+$/,":$1");const wf=want.replace(/:\\\\d+$/,"");const wl=want.slice(wf.length+1);const targets=[...document.querySelectorAll("["+A+"]")].filter(el=>{const v=(el.getAttribute(A)||"").replace(/\\\\/g,"/").replace(/:(\\\\d+):\\\\d+$/,":$1");const vf=v.replace(/:\\\\d+$/,"");const vl=v.slice(vf.length+1);return vl===wl&&(v===want||vf===wf||vf.endsWith("/"+wf)||wf.endsWith("/"+vf)||vf.split("/").pop()===wf.split("/").pop())});if(!targets.length)return;targets[0].scrollIntoView({behavior:"smooth",block:"center"});for(const el of targets){el.classList.remove(FC);void el.offsetWidth;el.classList.add(FC);setTimeout(()=>el.classList.remove(FC),1500)}}function connect(){try{const es=new EventSource(E);es.onmessage=(ev)=>{try{const m=JSON.parse(ev.data);if(m.type==="flash"&&m.loc)flash(m.loc)}catch{}};es.onerror=()=>{es.close();setTimeout(connect,2000)}}catch{setTimeout(connect,2000)}}document.addEventListener("keydown",e=>{if(e.key==="Alt")alt=true},true);document.addEventListener("keyup",e=>{if(e.key==="Alt"){alt=false;if(cur){cur.classList.remove(HC);cur=null}}},true);document.addEventListener("mousemove",e=>{if(!alt&&!e.altKey)return;alt=true;const el=e.target instanceof Element?e.target.closest("["+A+"]"):null;if(!el)return;styles();if(cur&&cur!==el)cur.classList.remove(HC);cur=el;el.classList.add(HC)},true);document.addEventListener("click",e=>{if(!e.altKey)return;const el=e.target instanceof Element?e.target.closest("["+A+"]"):null;if(!el)return;e.preventDefault();e.stopPropagation();const loc=el.getAttribute(A);if(loc)fetch(P+"?loc="+encodeURIComponent(loc)).catch(()=>{})},true);connect();window.__domlinkFlash=flash})();`
}
