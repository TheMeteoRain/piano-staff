import { NativeScriptConfig } from '@nativescript/core'

export default {
  // play.sh builds under the name of the app on Google Play
  id: process.env.APP_ID ?? 'fi.akash.piano.mobile',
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
