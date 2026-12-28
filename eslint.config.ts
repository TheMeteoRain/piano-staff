import { globalIgnores } from 'eslint/config'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import {
  configureVueProject,
  defineConfigWithVueTs,
  vueTsConfigs,
} from '@vue/eslint-config-typescript'
import css from '@eslint/css'
import pluginVue from 'eslint-plugin-vue'
import pluginVitest from '@vitest/eslint-plugin'
import pluginOxlint from 'eslint-plugin-oxlint'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

// Feature-Sliced Design layers inside each UI app, top to bottom. A layer may
// import only the layers after it in this list (see ARCHITECTURE.md).
const LAYERS = ['app', 'pages', 'widgets', 'features', 'entities', 'shared']
const SLICED = ['pages', 'widgets', 'features', 'entities']
// Shared packages every UI layer may use.
const PACKAGES = ['core', 'engine', 'tokens']

// required, not imported: ESLint's TypeScript config loader hands back an
// empty default export for this CommonJS plugin
const boundaries = createRequire(import.meta.url)('eslint-plugin-boundaries')

const element = (type: string) => ({ element: { type } })
const anyOf = (types: string[]) => ({ element: { types: { anyOf: types } } })

// .vue files live only in apps/; scanning the repo root would walk into
// penpot/data, which belongs to the Penpot containers and isn't readable
configureVueProject({
  rootDir: fileURLToPath(new URL('./apps', import.meta.url)),
})

export default [
  ...defineConfigWithVueTs(
    {
      // everything used to ship the product: apps, packages, their tests,
      // the end-to-end tests, build and test configs and release scripts
      name: 'app/files-to-lint',
      files: [
        'apps/**/*.{ts,mts,tsx,vue}',
        'packages/**/*.{ts,mts,tsx}',
        'e2e/**/*.ts',
        '*.config.ts',
        'scripts/**/*.mjs',
      ],
    },

    globalIgnores([
      // work folders of Claude sessions, checkouts of their own
      '.claude/**',
      '**/dist/**',
      '**/dist-tauri/**',
      '**/coverage/**',
      '**/src-tauri/**',
      // NativeScript build output and native resources
      'apps/mobile/platforms/**',
      'apps/mobile/hooks/**',
      'apps/mobile/App_Resources/**',
      'penpot/**',
      '.impeccable/**',
    ]),

    pluginVue.configs['flat/essential'],
    vueTsConfigs.recommended,

    ...pluginOxlint.configs['flat/recommended'],
    skipFormatting,

    // after oxlint's set, which turns these off as if oxlint checked them
    {
      ...pluginVitest.configs.recommended,
      // e2e/ holds Playwright tests, not Vitest ones
      files: ['{apps,packages,scripts}/**/*.{test,spec}.{ts,mjs}'],
      rules: {
        ...pluginVitest.configs.recommended.rules,
        // any error at all would do otherwise, a mistyped name's too
        'vitest/require-to-throw-message': 'error',
        // the second is what a failure says
        'vitest/valid-expect': ['error', { maxArgs: 2 }],
      },
    },

    {
      rules: {
        'vue/no-unused-vars': ['error', { ignorePattern: '^_' }],
        'vue/multi-word-component-names': 'off',
        '@typescript-eslint/no-empty-object-type': 'warn',
      },
    },
    // rules for scripts and Vue files break on a stylesheet
  ).map((config) =>
    config.rules && !config.files
      ? { ...config, ignores: [...(config.ignores ?? []), '**/*.css'] }
      : config,
  ),

  {
    name: 'app/boundaries',
    files: ['apps/*/src/**/*.{ts,vue}', 'packages/*/src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: {
          project: ['apps/web/tsconfig.app.json', 'tsconfig.packages.json'],
          noWarnOnMultipleProjects: true,
        },
      },
      'boundaries/elements': [
        { type: 'core', pattern: 'packages/core' },
        { type: 'engine', pattern: 'packages/engine' },
        { type: 'tokens', pattern: 'packages/tokens' },
        {
          type: 'platform',
          pattern: 'packages/platform-*',
          capture: ['platform'],
        },
        { type: 'app', pattern: 'apps/*/src/app' },
        ...SLICED.map((layer) => ({
          type: layer,
          pattern: `apps/*/src/${layer}/*`,
          capture: ['app', 'slice'],
        })),
        { type: 'shared', pattern: 'apps/*/src/shared' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        2,
        {
          default: 'disallow',
          policies: [
            // npm packages are fine everywhere
            { allow: { to: { module: { origin: 'external' } } } },
            { from: element('engine'), allow: { to: element('core') } },
            {
              from: element('platform'),
              allow: { to: anyOf(['core', 'engine', 'platform']) },
            },
            // the composition root is the only place that picks adapters
            {
              from: element('app'),
              allow: { to: anyOf([...LAYERS, ...PACKAGES, 'platform']) },
            },
            ...LAYERS.slice(1).map((layer, i) => ({
              from: element(layer),
              allow: {
                to: anyOf([...LAYERS.slice(i + 2), ...PACKAGES]),
              },
            })),
            // other code reaches a slice only through its index.ts
            {
              disallow: {
                to: {
                  element: {
                    types: { anyOf: SLICED },
                    fileInternalPath: '!index.ts',
                  },
                },
              },
            },
            // last, so it wins: files inside one element may import each other
            { allow: { dependency: { relationship: { to: 'internal' } } } },
          ],
        },
      ],
    },
  },

  {
    name: 'app/packages-stay-out-of-apps',
    files: ['packages/*/src/**/*.ts'],
    rules: {
      // `@/` is an app's own alias; a package that uses it reaches into an app
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@/*'], message: 'Packages never import app code.' },
          ],
        },
      ],
    },
  },
  {
    name: 'site/css',
    files: ['apps/site/**/*.css'],
    plugins: { css },
    language: 'css/css',
    rules: {
      ...css.configs.recommended.rules,
      // the variables come from the tokens' own files
      'css/no-invalid-properties': ['error', { allowUnknownVariables: true }],
      // browsers without one of the newer properties go without its effect
      'css/use-baseline': 'off',
    },
  },
  {
    // NativeScript reads its webpack config as CommonJS
    files: ['**/webpack.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]
