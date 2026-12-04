import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export interface IdeBridgeInfo {
  port: number
  host: string
}

/**
 * Discover the domlink Cursor/VS Code companion extension HTTP bridge.
 */
export function readIdeBridge(root?: string): IdeBridgeInfo | null {
  const candidates = [
    root ? path.join(root, '.domlink/ide.json') : null,
    path.join(process.cwd(), '.domlink/ide.json'),
    path.join(process.cwd(), '../.domlink/ide.json'),
    path.join(os.tmpdir(), 'domlink-ide.json'),
  ].filter(Boolean) as string[]

  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue
      const data = JSON.parse(fs.readFileSync(file, 'utf8')) as { port?: number; host?: string }
      if (data.port) return { port: data.port, host: data.host ?? '127.0.0.1' }
    } catch {
      // ignore
    }
  }
  return null
}

/**
 * Ask the IDE companion to open + highlight a location.
 * Returns true if the companion handled it.
 */
export async function revealInIde(
  file: string,
  line: number,
  column: number,
  root?: string,
): Promise<boolean> {
  const ide = readIdeBridge(root)
  if (!ide) return false

  const hosts = Array.from(new Set([ide.host, 'localhost', '127.0.0.1']))

  for (const host of hosts) {
    const url =
      `http://${host}:${ide.port}/reveal` +
      `?file=${encodeURIComponent(file)}` +
      `&line=${encodeURIComponent(String(line))}` +
      `&column=${encodeURIComponent(String(column))}`
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (!res.ok) continue
      const data = (await res.json()) as { ok?: boolean }
      if (data.ok) return true
    } catch {
      // try next host
    }
  }
  return false
}
