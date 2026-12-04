import { unplugin, type DomlinkOptions } from './plugin/unplugin.js'

export type { DomlinkOptions }
export { getBridge } from './plugin/unplugin.js'

/**
 * Vite plugin: domlink()
 *
 * @example
 * ```ts
 * import { defineConfig } from 'vite'
 * import domlink from '@domlink/domlink/vite'
 *
 * export default defineConfig({
 *   plugins: [domlink()],
 * })
 * ```
 */
export default function domlink(options?: DomlinkOptions) {
  return unplugin.vite(options)
}
