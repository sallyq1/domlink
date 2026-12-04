import { createUnplugin, type UnpluginInstance } from 'unplugin'
import type { Server as HttpServer } from 'node:http'
import { tagSource } from '../tagger/index.js'
import { createDomlinkBridge, type DomlinkBridge } from '../middleware/index.js'
import { isProduction, isJsxFile, isHtmlFile } from '../utils.js'

export interface DomlinkOptions {
  /** Project root. Defaults to process.cwd() / Vite root */
  root?: string
  /** Explicitly enable/disable. Default: enabled when not production */
  enabled?: boolean
  /** File filter. Default: jsx/tsx/html */
  include?: RegExp | RegExp[]
  exclude?: RegExp | RegExp[]
}

function matches(id: string, patterns?: RegExp | RegExp[]): boolean {
  if (!patterns) return false
  const list = Array.isArray(patterns) ? patterns : [patterns]
  return list.some((re) => re.test(id))
}

let bridgeSingleton: DomlinkBridge | null = null

export function getBridge(): DomlinkBridge | null {
  return bridgeSingleton
}

export const unpluginFactory = (options: DomlinkOptions = {}) => {
  let enabled = options.enabled ?? !isProduction()
  let root = options.root ?? process.cwd()

  const filter = (id: string) => {
    if (!enabled) return false
    if (id.includes('node_modules')) return false
    if (id.includes('\0')) return false
    if (options.exclude && matches(id, options.exclude)) return false
    if (options.include) return matches(id, options.include)
    const clean = id.split('?')[0]
    return isJsxFile(clean) || isHtmlFile(clean)
  }

  return {
    name: 'unplugin-domlink',
    enforce: 'pre' as const,

    transformInclude(id: string) {
      return filter(id)
    },

    transform(code: string, id: string) {
      if (!enabled) return null
      const filename = id.split('?')[0]
      const result = tagSource({ root, filename, code })
      if (!result) return null
      return { code: result.code, map: result.map }
    },

    vite: {
      configResolved(config: { root: string; command: string }) {
        root = options.root ?? config.root
        // Never inject during `vite build` unless explicitly forced
        if (options.enabled === undefined && config.command === 'build') {
          enabled = false
        }
        if (options.enabled === undefined && config.command === 'serve') {
          enabled = true
        }
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      configureServer(server: any) {
        if (!enabled) return
        root = options.root ?? server.config.root
        bridgeSingleton = createDomlinkBridge({ root })

        server.middlewares.use(bridgeSingleton.middleware)

        const attach = () => {
          const httpServer = server.httpServer as HttpServer | null
          if (httpServer) bridgeSingleton?.attach(httpServer)
        }
        if (server.httpServer) attach()
        else {
          const check = setInterval(() => {
            if (server.httpServer) {
              clearInterval(check)
              attach()
            }
          }, 50)
          setTimeout(() => clearInterval(check), 10000)
        }
      },
      transformIndexHtml: {
        order: 'post' as const,
        handler(html: string) {
          if (!enabled) return html
          if (!bridgeSingleton) bridgeSingleton = createDomlinkBridge({ root })
          return bridgeSingleton.injectHtml(html)
        },
      },
    },

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    webpack(compiler: any) {
      if (options.enabled === undefined && compiler.options.mode === 'production') {
        enabled = false
      }
      if (!enabled) return
      root = options.root ?? compiler.options.context ?? process.cwd()
      bridgeSingleton = createDomlinkBridge({ root })
      // Webpack users should also wire middleware via their devServer.setupMiddlewares
    },
  }
}

export const unplugin: UnpluginInstance<DomlinkOptions | undefined, false> =
  createUnplugin(unpluginFactory)

export default unplugin
