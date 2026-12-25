import '@nativescript/types'

declare global {
  /** DEVELOPMENT_TOOLS=true at build time (webpack.config.js) */
  const __DEVELOPMENT_TOOLS__: boolean
  /** the release version and the commit built from (webpack.config.js) */
  const __APP_VERSION__: string
  const __APP_BUILD__: string
}
