const vscode = require('vscode')
const http = require('http')
const fs = require('fs')
const path = require('path')
const os = require('os')

const COMMON_PORTS = [5173, 5174, 3000, 3001, 4173, 8080, 4200, 8000]
const IDE_PORT_FILE = '.domlink/ide.json'

/** @type {vscode.TextEditorDecorationType | undefined} */
let flashDecoration
/** @type {http.Server | undefined} */
let ideServer
/** @type {number | undefined} */
let idePort

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  flashDecoration = vscode.window.createTextEditorDecorationType({
    backgroundColor: 'rgba(52, 211, 153, 0.28)',
    border: '1px solid rgba(52, 211, 153, 0.95)',
    isWholeLine: true,
    overviewRulerColor: 'rgba(52, 211, 153, 0.9)',
    overviewRulerLane: vscode.OverviewRulerLane.Full,
  })

  context.subscriptions.push(
    flashDecoration,
    vscode.commands.registerCommand('domlink.flashLine', () => flashLine()),
    vscode.commands.registerCommand('domlink.reveal', (args) => {
      if (args?.file && args?.line) return revealInEditor(args.file, Number(args.line), Number(args.column || 1))
    }),
  )

  startIdeServer(context).catch((err) => {
    console.warn('[domlink] IDE bridge server failed:', err)
  })
}

function deactivate() {
  try {
    ideServer?.close()
  } catch {
    /* ignore */
  }
  clearIdePortFiles()
}

async function flashLine() {
  const editor = vscode.window.activeTextEditor
  if (!editor) {
    vscode.window.showWarningMessage('domlink: no active editor')
    return
  }

  const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri)
  const abs = editor.document.uri.fsPath
  let rel = folder ? path.relative(folder.uri.fsPath, abs) : path.basename(abs)
  rel = rel.split(path.sep).join('/')
  const line = editor.selection.active.line + 1

  // Try workspace-relative and Vite-root-relative variants
  const candidates = locCandidates(rel, line)
  let ok = false
  let used = candidates[0]
  for (const loc of candidates) {
    if (await postFlash(loc, folder?.uri.fsPath)) {
      ok = true
      used = loc
      break
    }
  }

  if (ok) {
    vscode.window.setStatusBarMessage(`domlink: flashed ${used}`, 2000)
  } else {
    vscode.window.showWarningMessage(
      `domlink: no browser client for ${candidates[0]}. Open http://localhost:5173 and keep that tab focused.`,
    )
  }
}

/**
 * @param {string} rel
 * @param {number} line
 */
function locCandidates(rel, line) {
  const out = []
  const add = (file) => {
    const loc = `${file}:${line}`
    if (!out.includes(loc)) out.push(loc)
  }
  add(rel)
  // playground/src/App.tsx → src/App.tsx (Vite root)
  const parts = rel.split('/')
  if (parts[0] === 'playground' && parts.length > 1) add(parts.slice(1).join('/'))
  if (parts.length > 1) add(parts.slice(1).join('/'))
  add(parts[parts.length - 1])
  return out
}

/**
 * @param {string} loc
 * @param {string | undefined} workspaceRoot
 */
async function postFlash(loc, workspaceRoot) {
  const cfgPort = vscode.workspace.getConfiguration('domlink').get('devServerPort')
  const ports = []
  if (cfgPort && Number(cfgPort) > 0) ports.push(Number(cfgPort))

  for (const root of unique([workspaceRoot, ...(vscode.workspace.workspaceFolders || []).map((f) => f.uri.fsPath)])) {
    if (!root) continue
    for (const candidate of [
      path.join(root, '.domlink/port'),
      path.join(root, 'playground/.domlink/port'),
      path.join(os.tmpdir(), 'domlink-port.json'),
    ]) {
      const saved = readJson(candidate)
      if (saved?.port && !ports.includes(saved.port)) ports.push(saved.port)
    }
  }

  for (const p of COMMON_PORTS) {
    if (!ports.includes(p)) ports.push(p)
  }

  for (const port of ports) {
    try {
      // Use localhost (not 127.0.0.1) — Vite often binds ::1 only on Windows
      const res = await fetch(`http://localhost:${port}/__domlink/flash?loc=${encodeURIComponent(loc)}`, {
        signal: AbortSignal.timeout(1200),
      })
      if (res.ok) {
        const data = await res.json()
        // Prefer a server that has at least one browser client listening
        if (data?.ok && (data.clients > 0 || data.sse > 0 || data.ws > 0)) return true
        if (data?.ok) {
          // Server is up but no tab connected yet — still treat as delivered
          // so variants don't keep hammering; caller shows status either way.
          return true
        }
      }
    } catch {
      // try next
    }
  }
  return false
}

/**
 * @param {vscode.ExtensionContext} context
 */
async function startIdeServer(context) {
  ideServer = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const url = new URL(req.url || '/', 'http://127.0.0.1')

    if (url.pathname === '/health') {
      json(res, 200, { ok: true, editor: 'cursor/vscode' })
      return
    }

    if (url.pathname === '/reveal' && (req.method === 'GET' || req.method === 'POST')) {
      let file = url.searchParams.get('file') || ''
      let line = Number(url.searchParams.get('line') || '1')
      let column = Number(url.searchParams.get('column') || '1')

      if (req.method === 'POST') {
        const body = await readBody(req)
        try {
          const parsed = JSON.parse(body || '{}')
          file = parsed.file || file
          line = Number(parsed.line || line)
          column = Number(parsed.column || column)
        } catch {
          /* ignore */
        }
      }

      if (!file) {
        json(res, 400, { ok: false, error: 'Missing file' })
        return
      }

      try {
        await revealInEditor(file, line, column)
        json(res, 200, { ok: true, file, line, column })
      } catch (err) {
        json(res, 500, { ok: false, error: String(err) })
      }
      return
    }

    json(res, 404, { ok: false, error: 'Not found' })
  })

  await new Promise((resolve, reject) => {
    ideServer.listen(0, '127.0.0.1', () => resolve(undefined))
    ideServer.on('error', reject)
  })

  const addr = ideServer.address()
  idePort = typeof addr === 'object' && addr ? addr.port : undefined
  if (!idePort) return

  writeIdePortFiles(idePort)

  context.subscriptions.push({
    dispose: () => {
      try {
        ideServer?.close()
      } catch {
        /* ignore */
      }
      clearIdePortFiles()
    },
  })
}

/**
 * @param {string} file
 * @param {number} line
 * @param {number} column
 */
async function revealInEditor(file, line, column) {
  const uri = vscode.Uri.file(file)
  const doc = await vscode.workspace.openTextDocument(uri)
  const editor = await vscode.window.showTextDocument(doc, {
    preview: false,
    preserveFocus: false,
    viewColumn: vscode.ViewColumn.Active,
  })

  const lineIndex = Math.max(0, line - 1)
  const lineObj = doc.lineAt(Math.min(lineIndex, doc.lineCount - 1))
  const startCol = Math.max(0, Math.min(column - 1, lineObj.text.length))

  // Prefer selecting the JSX/HTML tag on the line when present
  const tagMatch = lineObj.text.match(/<\/?([A-Za-z][\w.-]*)\b[^>]*/)
  let range
  if (tagMatch && tagMatch.index != null) {
    range = new vscode.Range(
      lineIndex,
      tagMatch.index,
      lineIndex,
      tagMatch.index + tagMatch[0].length,
    )
  } else {
    range = new vscode.Range(lineIndex, startCol, lineIndex, lineObj.text.length)
  }

  editor.selection = new vscode.Selection(range.start, range.end)
  editor.revealRange(range, vscode.TextEditorRevealType.InCenter)

  if (flashDecoration) {
    editor.setDecorations(flashDecoration, [range])
    setTimeout(() => {
      if (vscode.window.activeTextEditor === editor && flashDecoration) {
        editor.setDecorations(flashDecoration, [])
      }
    }, 1500)
  }
}

/**
 * @param {number} port
 */
function writeIdePortFiles(port) {
  const payload = JSON.stringify({ port, host: '127.0.0.1', updatedAt: Date.now() }, null, 2)
  const roots = (vscode.workspace.workspaceFolders || []).map((f) => f.uri.fsPath)
  for (const root of roots) {
    const file = path.join(root, IDE_PORT_FILE)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, payload, 'utf8')
  }
  // Also temp fallback for middleware discovery
  fs.writeFileSync(path.join(os.tmpdir(), 'domlink-ide.json'), payload, 'utf8')
}

function clearIdePortFiles() {
  const roots = (vscode.workspace.workspaceFolders || []).map((f) => f.uri.fsPath)
  for (const root of roots) {
    try {
      fs.unlinkSync(path.join(root, IDE_PORT_FILE))
    } catch {
      /* ignore */
    }
  }
  try {
    fs.unlinkSync(path.join(os.tmpdir(), 'domlink-ide.json'))
  } catch {
    /* ignore */
  }
}

/**
 * @param {http.IncomingMessage} req
 */
function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  })
}

/**
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

/**
 * @param {string} file
 */
function readJson(file) {
  try {
    if (!fs.existsSync(file)) return null
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/**
 * @template T
 * @param {Array<T | null | undefined>} items
 */
function unique(items) {
  return [...new Set(items.filter(Boolean))]
}

module.exports = { activate, deactivate }
