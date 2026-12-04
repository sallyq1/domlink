import { readPortFile } from '../utils.js'

const COMMON_PORTS = [5173, 5174, 3000, 3001, 4173, 8080, 4200, 8000]

async function tryFlash(host: string, port: number, loc: string): Promise<boolean> {
  // Prefer hostname forms that resolve to whatever Vite bound (::1 or 127.0.0.1)
  const url = `http://${host}:${port}/__domlink/flash?loc=${encodeURIComponent(loc)}`
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) })
    if (!res.ok) return false
    const data = (await res.json()) as { ok?: boolean }
    return Boolean(data.ok)
  } catch {
    return false
  }
}

export async function runFlash(loc: string, opts: { port?: number; host?: string; cwd?: string } = {}) {
  if (!loc) {
    console.error('Usage: npx @domlink/domlink flash <file:line>')
    process.exitCode = 1
    return
  }

  // Normalize Windows paths that may include drive letters: C:\foo\bar.tsx:12
  // Prefer last :digits as line number
  let normalized = loc
  const lineMatch = loc.match(/^(.*):(\d+)(?::(\d+))?$/)
  if (lineMatch) {
    normalized = `${lineMatch[1].replace(/\\/g, '/')}:${lineMatch[2]}${lineMatch[3] ? ':' + lineMatch[3] : ''}`
  }

  const host = opts.host ?? 'localhost'

  if (opts.port) {
    const ok = await tryFlash(host, opts.port, normalized)
    if (ok) {
      console.log(`⚡ Flashed ${normalized} via :${opts.port}`)
      return
    }
    console.error(`No domlink server at ${host}:${opts.port}`)
    process.exitCode = 1
    return
  }

  const saved = readPortFile(opts.cwd)
  const ports: number[] = []
  if (saved?.port) ports.push(saved.port)
  for (const p of COMMON_PORTS) {
    if (!ports.includes(p)) ports.push(p)
  }

  for (const port of ports) {
    const ok = await tryFlash(saved?.host ?? host, port, normalized)
    if (ok) {
      console.log(`⚡ Flashed ${normalized} via :${port}`)
      return
    }
  }

  console.error(
    `Could not reach a domlink server.\n` +
      `Make sure your app is running with the domlink plugin, then retry.\n` +
      `Tip: npx @domlink/domlink flash ${normalized} --port 5173`,
  )
  process.exitCode = 1
}
