/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
/// <reference types="vite-plugin-pwa/vue" />

/** the version this build was released as (vite.config.ts) */
declare const __APP_VERSION__: string

interface ImportMetaCustomEnv {
  readonly VITE_FARO_ACTIVE: string
  readonly VITE_FARO_URL: string
  readonly VITE_FARO_APP_NAME: string
  /** the sync account: the backend's address on the app's own origin (/api)
   */
  readonly VITE_ACCOUNT_API?: string
  /** "true" adds the developer pages and the Developer nav entry */
  readonly DEVELOPMENT_TOOLS?: string
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface ImportMetaEnv extends ImportMetaCustomEnv {}

// the photo import capture module, or an empty one outside DEVELOPMENT_TOOLS
// builds (vite.config.ts)
declare module 'virtual:import-capture' {
  export * from '@/features/import-score/model/capture'
}

// the developer's sample scores to import, or none outside DEVELOPMENT_TOOLS
// builds (vite.config.ts)
declare module 'virtual:sample-scores' {
  export * from '@/features/import-score/model/sample-scores'
}

// the developer pages' routes, or none outside DEVELOPMENT_TOOLS builds
// (vite.config.ts)
declare module 'virtual:dev-routes' {
  export * from '@/app/dev-routes'
}

// the composition root of the build: web.ts, or tauri.ts in the desktop
// build (vite.config.ts)
declare module 'virtual:adapters' {
  export * from '@/app/web'
}
