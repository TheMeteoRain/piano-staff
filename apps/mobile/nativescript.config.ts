import { NativeScriptConfig } from '@nativescript/core'

export default {
  id: 'fi.akash.piano.mobile',
  appPath: 'src',
  appResourcesPath: 'App_Resources',
  cli: {
    // pnpm workspace: ns must not add --preserve-symlinks or call npm install
    packageManager: 'pnpm',
  },
  android: {
    v8Flags: '--expose_gc',
    markingMode: 'none',
  },
} as NativeScriptConfig
