import { unplugin, type DomlinkOptions } from './plugin/unplugin.js'

export type { DomlinkOptions }

/**
 * Nuxt module-style helper using unplugin's Vite/Webpack hooks.
 * Add to `modules` or `vite.plugins` / `webpack.plugins` as documented.
 */
export default function domlink(options?: DomlinkOptions) {
  const instance = unplugin as typeof unplugin & {
    nuxt?: (options?: DomlinkOptions) => unknown
  }
  if (typeof instance.nuxt === 'function') {
    return instance.nuxt(options)
  }
  return unplugin.vite(options)
}
