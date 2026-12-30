import { fileURLToPath, URL } from 'node:url'
import { realpathSync } from 'node:fs'
import { defineConfig, loadEnv, PluginOption } from 'vite'
import vue from '@vitejs/plugin-vue'
import basicSsl from '@vitejs/plugin-basic-ssl'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'
import faroUploader from '@grafana/faro-rollup-plugin'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'fs'
import { layerFiles } from '@piano-staff/engine/samples'
import { importCapture } from './dev-server/import-capture.ts'
import { sharedScores } from './dev-server/shared-scores.ts'
import { licences } from './build/licences.ts'
import { privacyPage } from './build/privacy-page.ts'
import { verovioWasm } from './build/verovio-wasm.ts'

// The web app manifest is authored as a standalone file for readability, then
// generated into the build and injected by vite-plugin-pwa under its default
// name (manifest.webmanifest). It lives outside public/ so it isn't also copied
// verbatim into the output; nginx mirrors it at the manifest.json URL too.
const manifest = JSON.parse(
  fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf-8'),
)

// https://vite.dev/config/
// the version of this build, written at release
const { version } = JSON.parse(
  fs.readFileSync(new URL('./public/version.json', import.meta.url), 'utf-8'),
)

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)))
  const developmentTools =
    loadEnv(
      mode,
      fileURLToPath(new URL('.', import.meta.url)),
      'DEVELOPMENT_TOOLS',
    ).DEVELOPMENT_TOOLS === 'true'
  // what only works, or may only be, on the developer's own machine: the
  // import captures and the sample scores
  const ownMachine =
    developmentTools || (command === 'serve' && !process.env.VITEST)
  // Settings › About › Open-source licences: every open-source part the
  // build bundles, written to licences.json (build/licences.ts)
  const openSource = licences({
    partsFile: fileURLToPath(new URL('./licences/parts.json', import.meta.url)),
    cargo:
      mode === 'tauri'
        ? fileURLToPath(
            new URL('../desktop/src-tauri/Cargo.toml', import.meta.url),
          )
        : undefined,
    imports: [
      fileURLToPath(new URL('./src/app/style.css', import.meta.url)),
      ...(mode === 'tauri'
        ? []
        : [
            fileURLToPath(
              new URL('./src/app/service-worker.ts', import.meta.url),
            ),
          ]),
    ],
  })
  // the dev server's app is another one than the site's: a tab finds the one
  // installed from the same address
  if (command === 'serve') {
    const here = `${mode === 'lan' ? 'https' : 'http'}://localhost:5173`
    for (const app of manifest.related_applications) {
      app.url = app.url.replace('https://piano.akash.fi', here)
      app.id = app.id.replace('https://piano.akash.fi', here)
    }
  }
  const plugins: PluginOption[] = [
    vue(),
    openSource.app,
    vueDevTools(),
    tailwindcss(),
    VitePWA({
      // a new version waits until the learner takes it (app/pwa.ts)
      registerType: 'prompt',
      strategies: 'injectManifest',
      srcDir: 'src/app',
      filename: 'service-worker.ts',
      // the desktop app bundles every file itself and needs no service worker
      disable: mode === 'tauri' || mode === 'phone',
      manifest,
      injectManifest: {
        // the app shell, the notation worker and its WebAssembly (Verovio,
        // about 6 MB, apps/web/build/verovio-wasm.ts), PDF.js
        // (about 2 MB with its worker) and one piano layer, so
        // notation, PDF import and sound work offline from the first visit;
        // the other piano layers are cached in the background after the
        // first screen (app/warm-piano.ts, stored by service-worker.ts)
        globPatterns: [
          '**/*.{js,wasm,css,html,json,webp,woff2}',
          ...layerFiles('MF').map((f) => `piano/splendid-grand-piano/${f}`),
        ],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globDirectory: 'dist', // default is `dist`, override if needed
        // Keep release- and Play-related files out of the precache so the
        // service worker never pins an installed app to a stale copy (see the
        // routes in service-worker.ts):
        //   version.json         — names the deployed release
        //   manifest.webmanifest — app/store metadata, changes every release
        //                          (manifest.json is nginx-mirrored from it)
        //   assetlinks.json      — TWA Digital Asset Links, must reflect current
        //                          signing-key fingerprints (already skipped as
        //                          a dotfile; listed here to make intent explicit)
        //   reader/              — a licence text, named by licences.json
        //   dev-*, developer-*   — the developer pages
        //   html2canvas, purify, index.es (canvg) — jsPDF's optional parts
        //                          for HTML and canvas input, which Export
        //                          never loads
        //   telemetry-*          — the reporter, loaded only while Help improve
        //                          Musical Sight is on (app/reports.ts)
        globIgnores: [
          'assets/telemetry-*.js',
          'reader/**',
          'assets/dev-*',
          'assets/developer-*',
          'assets/html2canvas-*',
          'assets/purify.es-*',
          'assets/index.es-*',
          'version.json',
          'manifest.webmanifest',
          'manifest.json',
          '.well-known/assetlinks.json',
        ],
        sourcemap: false,
      },
      injectRegister: null,
      mode: mode === 'production' ? 'production' : 'development',
      devOptions: {
        enabled: mode !== 'production',
        type: 'module',
      },
    }),
  ]

  // `pnpm dev:lan`: other devices on the network open the dev server over
  // https (a self-signed certificate), since the browser gives a plain-http
  // page at an IP address no crypto, MIDI or service worker
  if (mode === 'lan') plugins.push(basicSsl())

  // source maps hold the source: made only for Faro, which uploads and then
  // removes them, so no app or site gives them out
  const faro = mode === 'production' && env.VITE_FARO_ACTIVE === 'true'
  if (mode === 'production') plugins.push(privacyPage(faro))
  // the built page runs only the app's own scripts, whatever a file brings
  if (command === 'build')
    plugins.push({
      name: 'own-scripts-only',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content:
              "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'",
          },
          injectTo: 'head-prepend',
        },
      ],
    })
  if (faro) {
    plugins.push(
      faroUploader({
        appName: env.VITE_FARO_APP_NAME,
        endpoint: env.VITE_FARO_ENDPOINT,
        appId: env.VITE_FARO_APP_ID,
        stackId: env.VITE_FARO_STACK_ID,
        apiKey: env.VITE_FARO_API_KEY,
        gzipContents: true,
        keepSourcemaps: false,
        verbose: true,
      }),
    )
  }

  // Development server only: photo import captures for training the reader
  // (README, Photo import captures). Each import's files go to
  // OMR_CAPTURE_DIR; its telemetry goes through /__dev/otlp to the
  // OpenTelemetry Collector (docker compose up -d otel-collector), on the
  // page's own origin so the phone's https page (dev:lan) reaches it too.
  plugins.push({
    name: 'omr-import-capture',
    apply: 'serve',
    configureServer(server) {
      const dir =
        process.env.OMR_CAPTURE_DIR ??
        fileURLToPath(new URL('../../.omr-captures/', import.meta.url))
      server.middlewares.use(importCapture(dir))
    },
  })

  plugins.push({
    name: 'shared-scores',
    configurePreviewServer(server) {
      server.middlewares.use(
        sharedScores(
          fileURLToPath(new URL('../../data/shared/', import.meta.url)),
        ),
      )
    },
  })

  // the page preloads its font from where the dev server's styles fetch it: the
  // file pnpm links to. A build gives both the same address by itself.
  plugins.push({
    name: 'font-preload-address',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(
          /href="\/(node_modules\/@fontsource-variable\/[^"]+)"/,
          (_, file: string) =>
            `href="/@fs${realpathSync(fileURLToPath(new URL(file, import.meta.url)))}"`,
        ),
    },
  })

  // the score editor in the phone app (src/app/phone.ts): files beside each
  // other in the app, with nothing from public/
  const phone = mode === 'phone'
  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    ...(phone && { base: './', publicDir: false as const }),
    // DEVELOPMENT_TOOLS=true shows the developer pages to everyone
    envPrefix: ['VITE_', 'DEVELOPMENT_TOOLS'],
    plugins,
    // a WebView can't fetch a file beside the page, so on the phone Verovio's
    // WebAssembly stays inside the worker's script
    worker: { plugins: () => [openSource.worker, !phone && verovioWasm()] },
    // pre-bundled at dev-server start: found on first use instead, they would
    // reload the page in the middle of an import
    optimizeDeps: {
      include: ownMachine
        ? [
            '@opentelemetry/api',
            '@opentelemetry/exporter-metrics-otlp-http',
            '@opentelemetry/exporter-trace-otlp-http',
            '@opentelemetry/resources',
            '@opentelemetry/sdk-metrics',
            '@opentelemetry/sdk-trace-web',
            '@opentelemetry/semantic-conventions',
          ]
        : [],
    },
    server: {
      proxy: {
        // the backend (apps/api), same-origin so an https dev page may call it
        '/__dev/api': {
          target: process.env.API_URL ?? 'http://127.0.0.1:8787',
          rewrite: (path) => path.replace(/^\/__dev\/api/, ''),
        },
        // and at the address it has in production
        '/api': {
          target: process.env.API_URL ?? 'http://127.0.0.1:8787',
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
        '/__dev/otlp': {
          target: process.env.OTEL_COLLECTOR_URL ?? 'http://localhost:4318',
          rewrite: (path) => path.replace(/^\/__dev\/otlp/, ''),
        },
      },
    },
    resolve: {
      alias: [
        // the photo import captures exist only on the developer's machine;
        // other builds get an empty module, so no capture code (and no
        // OpenTelemetry) is even emitted
        {
          find: 'virtual:import-capture',
          replacement: fileURLToPath(
            new URL(
              `./src/features/import-score/model/${ownMachine ? 'capture' : 'capture-off'}.ts`,
              import.meta.url,
            ),
          ),
        },
        // likewise the sample scores to import (dev-scores/) and their images
        {
          find: 'virtual:sample-scores',
          replacement: fileURLToPath(
            new URL(
              `./src/features/import-score/model/${ownMachine ? 'sample-scores' : 'sample-scores-off'}.ts`,
              import.meta.url,
            ),
          ),
        },
        // the composition root, imported with the app's first files so
        // mounting doesn't wait for a second round trip
        {
          find: 'virtual:adapters',
          replacement: fileURLToPath(
            new URL(
              `./src/app/${mode === 'tauri' ? 'tauri' : 'web'}.ts`,
              import.meta.url,
            ),
          ),
        },
        // and the developer pages
        {
          find: 'virtual:dev-routes',
          replacement: fileURLToPath(
            new URL(
              `./src/app/${developmentTools || mode !== 'tauri' ? 'dev-routes' : 'dev-routes-off'}.ts`,
              import.meta.url,
            ),
          ),
        },
        // Verovio's Node branch, never taken in a browser; unit tests run in
        // Node and use the real module
        ...(process.env.VITEST
          ? []
          : [
              {
                find: 'node:module',
                replacement: fileURLToPath(
                  new URL('./build/no-node-module.ts', import.meta.url),
                ),
              },
            ]),
        {
          find: '@',
          replacement: fileURLToPath(new URL('./src', import.meta.url)),
        },
      ],
    },
    build: {
      sourcemap: faro,
      // the phone app holds these files: nothing is downloaded
      ...(phone && { chunkSizeWarningLimit: Infinity }),
      // the desktop build gets its own folder so it never mixes with the PWA build
      outDir: mode === 'tauri' ? 'dist-tauri' : phone ? '../mobile/src/assets/editor-webview' : 'dist',
      ...(phone && { emptyOutDir: true }),
      rollupOptions: {
        ...(phone && { input: 'phone.html' }),
        output: {
          // PDF.js's worker is an .mjs file; web servers know scripts as .js
          // (nginx has no type for .mjs, and browsers then refuse it)
          assetFileNames: ({ names }) =>
            names[0]?.endsWith('.mjs')
              ? 'assets/[name]-[hash].js'
              : 'assets/[name]-[hash][extname]',
        },
      },
    },
  }
})
