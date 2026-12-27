import '@nativescript/types'

declare global {
  /** DEVELOPMENT_TOOLS=true at build time (webpack.config.js) */
  const __DEVELOPMENT_TOOLS__: boolean
  /** the release version (webpack.config.js) */
  const __APP_VERSION__: string
}
