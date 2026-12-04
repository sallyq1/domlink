export { tagSource, tagHtml } from './tagger/index.js'
export { createDomlinkBridge, type DomlinkBridge, type DomlinkMiddlewareOptions } from './middleware/index.js'
export { unplugin, unpluginFactory, getBridge, type DomlinkOptions } from './plugin/unplugin.js'
export {
  DOMLINK_ATTR,
  DOMLINK_PREFIX,
  isProduction,
  resolveLoc,
  normalizeLocKey,
  readPortFile,
  writePortFile,
} from './utils.js'

import domlinkVite from './vite.js'
export { domlinkVite }
export default domlinkVite
