const fs = require('fs')
const path = require('path')
const webpack = require('@nativescript/webpack')

// The score WebView page (engine and Verovio, see platform-native) is bundled
// into src/assets, which NativeScript copies into the app as is.
const SCORE_WEBVIEW = path.resolve(__dirname, 'src/assets/score-webview')
// the package folders the score WebView's bundle holds, for the licences
const webViewPackages = new Set()
let scoreWebView
const buildScoreWebView = () =>
  (scoreWebView ??= (async () => {
    const { build } = await import('rolldown')
    const { packageDir } = await import('../../scripts/licences.ts')
    const page = (file) =>
      require.resolve(`@piano-staff/platform-native/score-webview/${file}`)
    const { output } = await build({
      input: page('page.ts'),
      output: {
        file: path.join(SCORE_WEBVIEW, 'score.js'),
        format: 'iife',
        minify: true,
      },
      // Verovio's Node branch, never taken in the WebView
      external: ['node:module'],
      transform: { define: { 'import.meta.url': 'undefined' } },
    })
    for (const chunk of output)
      for (const id of chunk.moduleIds ?? []) {
        const dir = packageDir(id)
        if (dir) webViewPackages.add(dir)
      }
    fs.copyFileSync(page('index.html'), path.join(SCORE_WEBVIEW, 'index.html'))
    fs.copyFileSync(
      require.resolve('@piano-staff/tokens/tokens.css'),
      path.join(SCORE_WEBVIEW, 'tokens.css'),
    )
    // Liberation Serif for the score's text, Figtree for bar numbers
    fs.cpSync(
      path.dirname(page('fonts/LiberationSerif-OFL.txt')),
      path.join(SCORE_WEBVIEW, 'fonts'),
      { recursive: true },
    )
    for (const weight of ['Medium', 'SemiBold'])
      fs.copyFileSync(
        path.resolve(__dirname, `src/fonts/Figtree-${weight}.ttf`),
        path.join(SCORE_WEBVIEW, `fonts/Figtree-${weight}.ttf`),
      )
    // the piano samples play inside the WebView, from the app's own files
    fs.cpSync(
      path.resolve(__dirname, '../web/public/piano/splendid-grand-piano'),
      path.join(SCORE_WEBVIEW, 'piano'),
      { recursive: true },
    )
    await buildAtWorkWebView(build)
    // the score editor, the web's own (apps/web/src/app/phone.ts)
    require('child_process').execFileSync(
      'pnpm',
      ['--filter', 'web', 'exec', 'vite', 'build', '--mode', 'phone', '--logLevel', 'warn'],
      { cwd: __dirname, stdio: 'inherit' },
    )
  })())

// Maestro at work's WebView page (platform-native, at-work-webview): the
// stack of papers drawn as web draws it, from core's timeline.
const AT_WORK_WEBVIEW = path.resolve(__dirname, 'src/assets/at-work-webview')
async function buildAtWorkWebView(build) {
  const page = (file) =>
    require.resolve(`@piano-staff/platform-native/at-work-webview/${file}`)
  await build({
    input: page('page.ts'),
    output: {
      file: path.join(AT_WORK_WEBVIEW, 'at-work.js'),
      format: 'iife',
      minify: true,
    },
  })
  fs.copyFileSync(page('index.html'), path.join(AT_WORK_WEBVIEW, 'index.html'))
  fs.copyFileSync(
    require.resolve('@piano-staff/tokens/tokens.css'),
    path.join(AT_WORK_WEBVIEW, 'tokens.css'),
  )
}


// DEVELOPMENT_TOOLS=true adds the Developer tab and its pages
const DEVELOPMENT_TOOLS = process.env.DEVELOPMENT_TOOLS === 'true'

// Settings › About: the release version (the repository's, as web shows it)
// and the commit the app was built from
const APP_VERSION = require('../../package.json').version
let APP_BUILD = 'local'
try {
  APP_BUILD = require('child_process')
    .execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: __dirname })
    .toString()
    .trim()
} catch {
  // no git: the build shows as local
}

// Settings › About › Open-source licences: every open-source part the app
// ships (the packages its bundle and the score WebView's bundle hold, and
// the fonts and samples in licences/parts.json), written to licences.json
// in the app with the list maker both apps share (scripts/licences.ts)
class Licences {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('Licences', (compilation) => {
      compilation.hooks.processAssets.tapPromise(
        {
          name: 'Licences',
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
        },
        async () => {
          const { licenceParts, packageDir } =
            await import('../../scripts/licences.ts')
          const dirs = new Set(webViewPackages)
          for (const module of compilation.modules) {
            const dir = module.resource && packageDir(module.resource)
            if (dir) dirs.add(dir)
          }
          const partsFile = path.resolve(__dirname, 'licences/parts.json')
          const parts = licenceParts(
            dirs,
            JSON.parse(fs.readFileSync(partsFile, 'utf8')),
            path.dirname(partsFile),
          )
          // and those the editor's own build lists
          const editor = path.resolve(
            __dirname,
            'src/assets/editor-webview/licences.json',
          )
          const named = ({ name, version }) => `${name} ${version}`
          const listed = new Set(parts.map(named))
          for (const part of JSON.parse(fs.readFileSync(editor, 'utf8')))
            if (!listed.has(named(part))) parts.push(part)
          parts.sort((a, b) => a.name.localeCompare(b.name))
          compilation.emitAsset(
            'licences.json',
            new compiler.webpack.sources.RawSource(JSON.stringify(parts)),
          )
        },
      )
    })
  }
}

module.exports = (env) => {
  webpack.init(env)

  // Learn how to customize:
  // https://docs.nativescript.org/webpack

  // pnpm keeps @nativescript/webpack's loaders (ts-loader, vue-loader, ...) next to it, not in this app's node_modules
  webpack.chainWebpack((config) => {
    config.resolveLoader.modules.add(
      path.resolve(
        require.resolve('@nativescript/webpack/package.json'),
        '../../..',
      ),
    )
    config.plugin('ScoreWebView').use(
      class {
        apply(compiler) {
          compiler.hooks.beforeCompile.tapPromise(
            'ScoreWebView',
            buildScoreWebView,
          )
        }
      },
    )
    config.plugin('Licences').use(Licences)
    config.plugin('DefinePlugin').tap((args) => {
      args[0].__DEVELOPMENT_TOOLS__ = DEVELOPMENT_TOOLS
      args[0].__APP_VERSION__ = JSON.stringify(APP_VERSION)
      args[0].__APP_BUILD__ = JSON.stringify(APP_BUILD)
      return args
    })
  })

  // Template comments compile away. Kept, a comment beside a component's
  // root element makes its root a fragment, and a release build's Vue then
  // drops the attributes the parent sets on it (row, visibility), which only
  // a development build's Vue forgives. Ordered after nativescript-vue's own
  // chain, which sets the compiler options.
  webpack.chainWebpack(
    (config) => {
      config.module
        .rule('vue')
        .use('vue-loader')
        .tap((options) => ({
          ...options,
          compilerOptions: { ...options?.compilerOptions, comments: false },
        }))
    },
    { order: 10 },
  )

  // developer pages read the engine's test scores from the app bundle
  if (DEVELOPMENT_TOOLS) {
    webpack.Utils.addCopyRule({
      from: path.resolve(
        __dirname,
        '../../packages/engine/test/fixtures/*.+(mxl|musicxml)',
      ),
      to: 'dev-fixtures/[name][ext]',
    })
  }

  return webpack.resolveConfig()
}
