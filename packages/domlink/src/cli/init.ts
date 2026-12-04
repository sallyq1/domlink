import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { detectProject, type Framework } from './detect.js'

const VSCODE_SETTINGS = {
  'editor.multiCursorModifier': 'ctrlCmd',
}

const VSCODE_KEYBINDINGS = [
  {
    key: 'alt+btn1',
    command: 'domlink.flashLine',
    when: 'editorTextFocus',
  },
  {
    key: 'alt+f',
    command: 'domlink.flashLine',
    when: 'editorTextFocus',
  },
]

const VSCODE_TASKS = {
  version: '2.0.0',
  tasks: [
    {
      label: 'domlink: flash line',
      type: 'shell',
      command:
        'npx @domlink/domlink flash "${relativeFile}:${lineNumber}"',
      problemMatcher: [],
      presentation: {
        reveal: 'silent',
        echo: false,
        focus: false,
        panel: 'shared',
        showReuseMessage: false,
        clear: false,
      },
    },
  ],
}

function log(msg: string) {
  console.log(`  ${msg}`)
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true })
}

function writeJsonMerge(file: string, patch: Record<string, unknown>) {
  let existing: Record<string, unknown> = {}
  if (fs.existsSync(file)) {
    try {
      existing = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    } catch {
      existing = {}
    }
  }
  const merged = { ...existing, ...patch }
  ensureDir(path.dirname(file))
  fs.writeFileSync(file, JSON.stringify(merged, null, 2) + '\n', 'utf8')
}

function injectViteConfig(root: string, configRel: string | null): string {
  const configFile = configRel
    ? path.join(root, configRel)
    : path.join(root, 'vite.config.ts')

  if (!fs.existsSync(configFile)) {
    const content = `import { defineConfig } from 'vite'
import domlink from '@domlink/domlink/vite'

export default defineConfig({
  plugins: [domlink()],
})
`
    fs.writeFileSync(configFile, content, 'utf8')
    return path.relative(root, configFile)
  }

  let src = fs.readFileSync(configFile, 'utf8')
  if (src.includes('domlink')) {
    log(`Plugin already present in ${configRel}`)
    return configRel!
  }

  // Add import
  if (
    !src.includes("from '@domlink/domlink/vite'") &&
    !src.includes('from "@domlink/domlink/vite"')
  ) {
    const importLine = `import domlink from '@domlink/domlink/vite'\n`
    if (/^import\s/m.test(src)) {
      // After last import
      const lines = src.split('\n')
      let lastImport = 0
      for (let i = 0; i < lines.length; i++) {
        if (/^import\s/.test(lines[i]) || /^const\s.*=\s*require\(/.test(lines[i])) {
          lastImport = i
        }
      }
      lines.splice(lastImport + 1, 0, importLine.trimEnd())
      src = lines.join('\n')
    } else {
      src = importLine + src
    }
  }

  // Inject at the front of plugins so we run before framework JSX transforms
  if (/plugins\s*:\s*\[/.test(src)) {
    if (!/plugins\s*:\s*\[\s*domlink\s*\(/.test(src)) {
      src = src.replace(/plugins\s*:\s*\[/, 'plugins: [domlink(), ')
    }
  } else if (/defineConfig\s*\(\s*\{/.test(src)) {
    src = src.replace(
      /defineConfig\s*\(\s*\{/,
      'defineConfig({\n  plugins: [domlink()],',
    )
  } else if (/export\s+default\s*\{/.test(src)) {
    src = src.replace(
      /export\s+default\s*\{/,
      'export default {\n  plugins: [domlink()],',
    )
  } else {
    log('Could not auto-inject plugins array — please add domlink() before other plugins.')
    fs.writeFileSync(configFile, src, 'utf8')
    return path.relative(root, configFile)
  }

  fs.writeFileSync(configFile, src, 'utf8')
  return path.relative(root, configFile)
}

function injectNextConfig(root: string, configRel: string | null): string {
  const configFile = configRel
    ? path.join(root, configRel)
    : path.join(root, 'next.config.mjs')

  const note = `
/*
 * domlink: For Next.js, install and add the webpack plugin via unplugin:
 *
 *   // next.config.js
 *   const domlink = require('@domlink/domlink/webpack')
 *   module.exports = {
 *     webpack(config, { dev }) {
 *       if (dev) config.plugins.push(domlink())
 *       return config
 *     },
 *   }
 *
 * Or use the Vite-based Next experimental setup with @domlink/domlink/vite.
 */
`
  if (!fs.existsSync(configFile)) {
    fs.writeFileSync(
      configFile,
      `/** @type {import('next').NextConfig} */\nconst nextConfig = {}\nexport default nextConfig\n${note}`,
      'utf8',
    )
  } else {
    let src = fs.readFileSync(configFile, 'utf8')
    if (!src.includes('domlink')) {
      src = note + src
      fs.writeFileSync(configFile, src, 'utf8')
    }
  }
  return path.relative(root, configFile)
}

function injectNuxtConfig(root: string, configRel: string | null): string {
  const configFile = configRel
    ? path.join(root, configRel)
    : path.join(root, 'nuxt.config.ts')

  if (!fs.existsSync(configFile)) {
    fs.writeFileSync(
      configFile,
      `import domlink from '@domlink/domlink/nuxt'

export default defineNuxtConfig({
  // @ts-expect-error unplugin nuxt integration
  modules: [domlink()],
})
`,
      'utf8',
    )
    return path.relative(root, configFile)
  }

  let src = fs.readFileSync(configFile, 'utf8')
  if (src.includes('domlink')) {
    log(`Plugin already referenced in ${configRel}`)
    return configRel!
  }

  if (!src.includes("from '@domlink/domlink/nuxt'")) {
    src = `import domlink from '@domlink/domlink/nuxt'\n` + src
  }
  if (/modules\s*:\s*\[/.test(src)) {
    src = src.replace(/modules\s*:\s*\[/, 'modules: [domlink(), ')
  } else {
    log('Add domlink() to your Nuxt modules array manually.')
  }
  fs.writeFileSync(configFile, src, 'utf8')
  return path.relative(root, configFile)
}

function injectHtmlFallback(root: string, htmlRel: string | null): string {
  const htmlFile = htmlRel
    ? path.join(root, htmlRel)
    : path.join(root, 'index.html')

  if (!fs.existsSync(htmlFile)) {
    ensureDir(path.dirname(htmlFile))
    fs.writeFileSync(
      htmlFile,
      `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>domlink</title>
</head>
<body>
  <script src="/__domlink/client.js"></script>
</body>
</html>
`,
      'utf8',
    )
    return path.relative(root, htmlFile)
  }

  let src = fs.readFileSync(htmlFile, 'utf8')
  if (!src.includes('/__domlink/client.js')) {
    const tag = '<script src="/__domlink/client.js"></script>'
    if (src.includes('</body>')) {
      src = src.replace('</body>', `  ${tag}\n</body>`)
    } else {
      src += `\n${tag}\n`
    }
    fs.writeFileSync(htmlFile, src, 'utf8')
  }
  return path.relative(root, htmlFile)
}

function findExtensionSource(): string | null {
  const candidates = [
    // Monorepo checkout
    path.resolve(process.cwd(), 'packages/domlink-vscode'),
    path.resolve(process.cwd(), '../packages/domlink-vscode'),
    path.resolve(process.cwd(), '../../packages/domlink-vscode'),
  ]
  try {
    const here = path.dirname(fileURLToPath(import.meta.url))
    candidates.push(path.resolve(here, '../../domlink-vscode'))
    candidates.push(path.resolve(here, '../../../domlink-vscode'))
  } catch {
    // ignore
  }
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'package.json')) && fs.existsSync(path.join(c, 'extension.js'))) {
      return c
    }
  }
  return null
}

function installCompanionExtension() {
  const source = findExtensionSource()
  if (!source) {
    log('Companion extension source not found — Alt+Click in IDE needs packages/domlink-vscode')
    return false
  }

  const home = os.homedir()
  let version = '0.1.1'
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8')) as {
      version?: string
    }
    if (pkg.version) version = pkg.version
  } catch {
    // keep default
  }
  const targets = [
    path.join(home, '.cursor', 'extensions', `domlink.domlink-${version}`),
    path.join(home, '.vscode', 'extensions', `domlink.domlink-${version}`),
  ]

  for (const target of targets) {
    try {
      ensureDir(path.dirname(target))
      fs.rmSync(target, { recursive: true, force: true })
      fs.cpSync(source, target, { recursive: true })
      log(`Installed companion extension → ${target}`)
    } catch (err) {
      log(`Could not install extension to ${target}: ${String(err)}`)
    }
  }
  return true
}

function setupIde(root: string) {
  const vscodeDir = path.join(root, '.vscode')
  ensureDir(vscodeDir)

  // settings.json — free Alt+Click from multi-cursor
  const settingsPath = path.join(vscodeDir, 'settings.json')
  writeJsonMerge(settingsPath, VSCODE_SETTINGS)
  log('Updated .vscode/settings.json (editor.multiCursorModifier → ctrlCmd)')

  // tasks.json (CLI fallback)
  const tasksPath = path.join(vscodeDir, 'tasks.json')
  if (!fs.existsSync(tasksPath)) {
    fs.writeFileSync(tasksPath, JSON.stringify(VSCODE_TASKS, null, 2) + '\n', 'utf8')
    log('Created .vscode/tasks.json (domlink: flash line)')
  } else {
    try {
      const tasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8')) as {
        tasks?: Array<{ label?: string }>
      }
      const has = tasks.tasks?.some((t) => t.label === 'domlink: flash line')
      if (!has) {
        tasks.tasks = [...(tasks.tasks || []), ...VSCODE_TASKS.tasks]
        fs.writeFileSync(tasksPath, JSON.stringify(tasks, null, 2) + '\n', 'utf8')
        log('Added flash task to .vscode/tasks.json')
      } else {
        log('Flash task already in .vscode/tasks.json')
      }
    } catch {
      log('Could not merge tasks.json — leaving as-is')
    }
  }

  fs.writeFileSync(
    path.join(vscodeDir, 'extensions.json'),
    JSON.stringify({ recommendations: ['domlink.domlink'] }, null, 2) + '\n',
    'utf8',
  )

  const hintPath = path.join(vscodeDir, 'domlink.keybindings.json')
  fs.writeFileSync(
    hintPath,
    JSON.stringify(
      {
        _comment:
          'These bindings are provided by the domlink companion extension (Alt+F). Reload the window after init if the shortcut does nothing.',
        keybindings: VSCODE_KEYBINDINGS,
      },
      null,
      2,
    ) + '\n',
    'utf8',
  )

  const installed = installCompanionExtension()
  if (installed) {
    log('Reload Cursor/VS Code window to activate Alt+Click → browser flash')
  }
}

function ensureDependency(root: string) {
  const pkgPath = path.join(root, 'package.json')
  if (!fs.existsSync(pkgPath)) return
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }
  const all = { ...pkg.dependencies, ...pkg.devDependencies }
  if (all['@domlink/domlink']) {
    log('@domlink/domlink already in package.json')
    return
  }
  pkg.devDependencies = {
    ...(pkg.devDependencies || {}),
    '@domlink/domlink': '^0.1.0',
  }
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
  log('Added @domlink/domlink to devDependencies — run npm install')
}

export async function runInit(cwd = process.cwd()) {
  console.log('\n⚓ domlink init\n')

  const detected = detectProject(cwd)
  log(`Detected: ${detected.framework}${detected.configFile ? ` (${detected.configFile})` : ''}`)

  ensureDependency(cwd)

  let touched: string
  const fw: Framework = detected.framework

  switch (fw) {
    case 'vite':
      touched = injectViteConfig(cwd, detected.configFile)
      log(`Injected domlink() into ${touched}`)
      break
    case 'next':
      touched = injectNextConfig(cwd, detected.configFile)
      log(`Annotated ${touched} with Next.js setup notes`)
      break
    case 'nuxt':
      touched = injectNuxtConfig(cwd, detected.configFile)
      log(`Configured ${touched}`)
      break
    case 'webpack':
      log('Webpack detected — add @domlink/domlink/webpack to your plugins and wire /__domlink middleware in devServer.setupMiddlewares. See README.')
      touched = detected.configFile || 'webpack.config.js'
      break
    case 'html':
      touched = injectHtmlFallback(cwd, detected.configFile)
      log(`Injected client script into ${touched}`)
      break
    default:
      // Default to Vite scaffold hint
      touched = injectViteConfig(cwd, null)
      log(`Created ${touched} with domlink() (fallback)`)
  }

  setupIde(cwd)

  console.log(`
Done. Next steps:

  1. npm install                 # if @domlink/domlink was just added
  2. Reload the Cursor/VS Code window  (Cmd/Ctrl+Shift+P → "Reload Window")
  3. Restart your dev server
  4. Browser: Alt+Click a UI element → jumps to code with a line flash
  5. IDE: Alt+F on a source line → flashes the matching DOM in the browser

Multi-cursor is now Ctrl/Cmd+Click so Alt+Click is free in the browser.

`)
}
