import { parse } from '@babel/parser'
import _traverse from '@babel/traverse'
import MagicString from 'magic-string'
import path from 'node:path'
import { DOMLINK_ATTR, toPosix } from '../utils.js'

// CJS/ESM interop for @babel/traverse
const traverse = typeof _traverse === 'function'
  ? _traverse
  : ((_traverse as unknown as { default: typeof _traverse }).default)

export interface TagOptions {
  root: string
  filename: string
  code: string
}

const PARSER_PLUGINS = [
  'jsx',
  'typescript',
  'classProperties',
  'decorators-legacy',
  'dynamicImport',
  'importMeta',
  'topLevelAwait',
] as const

/**
 * Inject data-domlink="relative/path:line" onto JSX opening tags.
 * Preserves source maps via magic-string.
 */
export function tagSource(options: TagOptions): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  const { root, filename, code } = options
  const relative = toPosix(path.relative(root, filename))

  // Skip node_modules and already-tagged files
  if (relative.startsWith('node_modules') || relative.includes('node_modules/')) {
    return null
  }

  // Only process files that look like they contain JSX
  if (!/[.<]?\w/.test(code) || (!code.includes('<') && !code.includes('jsx'))) {
    // Still try if extension suggests JSX
    if (!/\.[jt]sx$/.test(filename)) return null
  }

  let ast
  try {
    ast = parse(code, {
      sourceType: 'module',
      plugins: [...PARSER_PLUGINS],
      errorRecovery: true,
      ranges: true,
    })
  } catch {
    return null
  }

  const s = new MagicString(code)
  let mutated = false

  traverse(ast, {
    JSXOpeningElement(nodePath) {
      const node = nodePath.node
      if (!node.loc) return

      // Skip if already has data-domlink
      const hasAttr = node.attributes.some(
        (attr) =>
          attr.type === 'JSXAttribute' &&
          attr.name.type === 'JSXIdentifier' &&
          attr.name.name === DOMLINK_ATTR,
      )
      if (hasAttr) return

      // Skip React.Fragment / Fragment
      if (node.name.type === 'JSXIdentifier' && node.name.name === 'Fragment') return
      if (
        node.name.type === 'JSXMemberExpression' &&
        node.name.property.type === 'JSXIdentifier' &&
        node.name.property.name === 'Fragment'
      ) {
        return
      }

      const line = node.loc.start.line
      const locValue = `${relative}:${line}`

      // Find insertion point: after the tag name
      const nameEnd = node.name.end
      if (nameEnd == null) return

      s.appendLeft(nameEnd, ` ${DOMLINK_ATTR}="${locValue}"`)
      mutated = true
    },
  })

  // Also tag plain HTML files (simple regex for opening tags)
  if (!mutated && /\.html?$/.test(filename)) {
    return tagHtml(code, relative)
  }

  if (!mutated) return null

  return {
    code: s.toString(),
    map: s.generateMap({
      source: filename,
      includeContent: true,
      hires: true,
    }),
  }
}

/**
 * Lightweight HTML tagger for plain .html files.
 */
export function tagHtml(
  code: string,
  relative: string,
): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  const skip = new Set([
    'html', 'head', 'body', 'script', 'style', 'meta', 'link', 'title',
    'noscript', 'base', 'template', '!doctype',
  ])

  const s = new MagicString(code)
  let mutated = false
  const openTagRe = /<([A-Za-z][\w-]*)(\s[^>]*?)?(\/?)>/g
  let m: RegExpExecArray | null
  while ((m = openTagRe.exec(code)) !== null) {
    const tagName = m[1].toLowerCase()
    if (skip.has(tagName)) continue
    const attrs = m[2] ?? ''
    if (attrs.includes(DOMLINK_ATTR)) continue

    const before = code.slice(0, m.index)
    const lineNum = before.split(/\r?\n/).length
    const insertAt = m.index + 1 + m[1].length
    s.appendLeft(insertAt, ` ${DOMLINK_ATTR}="${relative}:${lineNum}"`)
    mutated = true
  }

  if (!mutated) return null

  return {
    code: s.toString(),
    map: s.generateMap({ source: relative, includeContent: true, hires: true }),
  }
}
