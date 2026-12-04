import { unplugin, type DomlinkOptions } from './plugin/unplugin.js'

export type { DomlinkOptions }

/**
 * Webpack plugin via unplugin.
 * Also add domlink middleware in webpack-dev-server setupMiddlewares.
 */
export default function domlink(options?: DomlinkOptions) {
  return unplugin.webpack(options)
}
