import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const DOMLINK_ATTR = 'data-domlink'
export const DOMLINK_PREFIX = '/__domlink'
export const PORT_FILE = '.domlink/port'

export function isProduction(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.DOMLINK === '0' ||
    process.env.DOMLINK === 'false'
  )
}

export function toPosix(p: string): string {
  return p.split(path.sep).join('/')
}

export function resolveLoc(loc: string, root: string): { file: string; line: number; column: number } {
  const match = loc.match(/^(.+?):(\d+)(?::(\d+))?$/)
  if (!match) {
    throw new Error(`Invalid loc format: ${loc}. Expected file:line or file:line:column`)
  }
  const [, filePart, lineStr, colStr] = match
  const file = path.isAbsolute(filePart)
    ? filePart
    : path.resolve(root, filePart)
  return {
    file,
    line: Number(lineStr),
    column: colStr ? Number(colStr) : 1,
  }
}

export function getPortFilePath(root?: string): string {
  const base = root ?? process.cwd()
  return path.join(base, PORT_FILE)
}

export function writePortFile(port: number, root: string): void {
  const payload = JSON.stringify(
    { port, host: 'localhost', pid: process.pid, updatedAt: Date.now() },
    null,
    0,
  )
  const targets = [
    getPortFilePath(root),
    // Parent folder (monorepo root when Vite root is playground/)
    getPortFilePath(path.resolve(root, '..')),
    path.join(os.tmpdir(), 'domlink-port.json'),
  ]
  for (const file of targets) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, payload, 'utf8')
    } catch {
      // ignore individual write failures
    }
  }
}

export function readPortFile(root?: string): { port: number; host: string } | null {
  const candidates = [
    getPortFilePath(root),
    getPortFilePath(process.cwd()),
    path.join(os.tmpdir(), 'domlink-port.json'),
  ]
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const data = JSON.parse(fs.readFileSync(file, 'utf8')) as { port: number; host?: string }
        if (data.port) return { port: data.port, host: data.host ?? 'localhost' }
      }
    } catch {
      // ignore
    }
  }
  return null
}

export function normalizeLocKey(loc: string): string {
  // Strip column if present for matching: file:line
  const match = loc.match(/^(.+?):(\d+)(?::\d+)?$/)
  if (!match) return loc.replace(/\\/g, '/')
  return `${match[1].replace(/\\/g, '/')}:${match[2]}`
}

export function isJsxFile(id: string): boolean {
  return /\.[jt]sx$/.test(id) || /\.vue$/.test(id) || /\.svelte$/.test(id)
}

export function isHtmlFile(id: string): boolean {
  return /\.html?$/.test(id)
}
