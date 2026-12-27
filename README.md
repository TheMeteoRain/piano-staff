# piano-staff

An ad-free app for learning music: import a piece, read it, listen to it and practise it, with focused drills for note reading, key signatures and chords. Piano first. Runs offline as a web app (PWA), as a desktop app (Tauri) and, later, as native iOS and Android apps (NativeScript-Vue).

## Repository layout

A pnpm workspace; the import rules are in `eslint.config.ts`.

```
apps/web        the UI and the PWA (Vue, Tailwind)
apps/desktop    the desktop app (Tauri), wrapping apps/web
packages/       shared code: core, engine, platform adapters, tokens
e2e/            end-to-end tests (Playwright)
```

## Setup

Tool versions are pinned in [.tool-versions](.tool-versions) (Node.js, pnpm, Rust, Git LFS) and installed with [mise](https://mise.jdx.dev/). The piano samples are stored in Git LFS; `pnpm install` sets up its filters and hooks for the clone:

```sh
mise install
pnpm install
```

The desktop app also needs the Tauri system libraries. On Ubuntu or Debian:

```sh
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev libasound2-dev
```

End-to-end tests need the Playwright browsers once:

```sh
pnpm exec playwright install chromium webkit
```

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Web app dev server at http://localhost:5173 |
| `pnpm dev:lan` | The same over https on your network, to open it on a phone or tablet (accept the self-signed certificate once) |
| `docker compose -f dev/compose.yml up -d` | The servers the web app talks to in development: the backend, sign-in and Maestro. What they need first is in the file |
| `pnpm build` | Type-check and build the web app into `apps/web/dist` |
| `pnpm preview` | Serve the production build |
| `pnpm desktop dev` | Run the desktop app in developer mode with live reload (its own dev server on port 5174, so it runs beside `pnpm dev`) |
| `pnpm android` | Build, install and run the Android app in developer mode with live sync, on the emulator or phone `adb devices` lists |
| `pnpm desktop build` | Build the desktop app and its installers |
| `pnpm --filter desktop test:e2e` | Build the desktop app and drive it through WebDriver (needs `cargo install tauri-driver` and, on Linux, `webkit2gtk-driver`) |
| `pnpm test:unit` | Unit tests (Vitest) |
| `pnpm coverage` | Unit tests with a coverage report (`coverage/unit/index.html`) |
| `pnpm coverage:all [specs]` | Unit and end-to-end coverage merged into one report at `coverage/index.html`, with lines covered per package. The end-to-end part runs in Chromium only (WebKit has no JavaScript coverage API); files both kinds of test reach are merged by source location, so their numbers are close, not exact |
| `pnpm test:e2e` | Build, serve and run the end-to-end tests in Chromium and WebKit. The build is skipped when nothing it bundles changed since the last one (`scripts/e2e-build.mjs`), and a preview already running on the port is reused. Workers follow the machine's free memory and load (1 to 3); `E2E_WORKERS=n` sets them |
| `pnpm test:changed [ref]` | Only the unit and end-to-end tests that cover what changed since `ref` (default: uncommitted work); a change to shared code runs every spec. The spec map is `scripts/changed-specs.mjs`. End-to-end tests run in Chromium only; `E2E_ALL_BROWSERS=1` adds WebKit |
| `pnpm lint` | oxlint and ESLint (including the architecture import rules) on everything that ships the product: apps, packages, tests, configs and scripts. Fixes what it can; the git hooks and GitHub only report (`check:oxlint`, `check:eslint`) |
| `pnpm type-check` | TypeScript across the workspace |
| `pnpm format` | Prettier on the same files as lint |

### End-to-end test runs

- While working on a test, run just that test: `pnpm exec playwright test e2e/practice.spec.ts --project=chromium -g "loops between"`.
- When a change is done, run `pnpm test:changed <ref>` once (Chromium only).
- The full suite in both browsers (`pnpm test:e2e`, or `E2E_ALL_BROWSERS=1 pnpm test:changed <ref>`) runs once per merge, by whoever merges.
- Each browser starts with a setup project (`e2e/pieces.setup.ts`) that imports the stored pieces through the import UI and saves the browser storage to `e2e/.state/`; specs that `test.use(storedPieces)` open them with `openPiece` (sheet shown) or `openPieceToPlay` (piano samples loaded too, for tests that play or count sounds).
- Waits are on conditions (`expect.poll`, a state attribute) or on the page clock (`page.clock`), not fixed `waitForTimeout` seconds; short waits remain only where a test checks that nothing happens.
- Set `E2E_PORT` to a port of your own when several worktrees test at once.

## Developer tools

Developers get a Developer category in Settings, whose Developer pages row opens the developer pages (UI kit, engine, notation proof). On the web an account with the developer permission has it, in `pnpm dev` and in release builds alike (`docs/backend.md` › The developer permission). `DEVELOPMENT_TOOLS=true` shows it without an account: `pnpm desktop dev` and `pnpm android` set it, as those apps have no accounts yet. Builds leave it off unless it is set, for example `DEVELOPMENT_TOOLS=true pnpm build`. Playwright sets it for its build; the Maestro flows run against the app installed by `pnpm android`.

### Photo import captures

While you develop, every photo import you do (added, cancelled, stopped, no music or failed) is saved on this PC, to improve the music reader later:

- **Files**, through the dev server, in `.omr-captures/<start time>-<id>/` at the repo root (or `OMR_CAPTURE_DIR`): `manifest.json` (photo names and each photo's check, the reader's pages, tilt and staves, every line's tokens and confidence, the repeated lines, step timings, the device, the preview's issues, the outcome, title and composer), `photos/` as given, `crops/` (each line straightened, PNG) and `result.musicxml`.
- **Timings and attributes**, as OpenTelemetry traces (one `photo-import` trace per import) and metrics, through the dev server's `/__dev/otlp` proxy to an OpenTelemetry Collector that writes JSON lines to `.omr-captures/telemetry/`. Start it with `docker compose up -d otel-collector`; without it the files are still saved. The manifest's `traceId` and the trace's `omr.capture` attribute link the two.

  To send them to Grafana Cloud as well, fill the `GRAFANA_*` values from `.env.template` into `.env` and run `docker compose --profile grafana up -d otel-collector-grafana` instead.

It works the same from a phone through `pnpm dev:lan`: the phone posts to the dev server's own origin. Turn it off on the Developer page ("Save photo imports for training"). Release builds contain none of it and never send anything.

## Mobile app (Android)

`apps/mobile` is the NativeScript-Vue app. Java comes from `.tool-versions`; the Android SDK (command-line tools, platform-tools, platforms and build-tools) lives in `~/Android/Sdk` with the NativeScript CLI (`npm install -g nativescript`), and `ns doctor android` checks the setup. Add to `~/.bashrc`:

```sh
export ANDROID_HOME=$HOME/Android/Sdk
export ANDROID_AVD_HOME=/mnt/c/Users/<you>/.android/avd   # emulator images made in Android Studio on Windows
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
```

Under WSL the emulator runs on Windows (start the device in Android Studio); with mirrored networking, `adb devices` in WSL lists it directly. Keep WSL's platform-tools at the same version as Windows' so the two adb servers don't fight. Then:

```sh
pnpm android                         # build, install and run with live sync and the Developer tab
pnpm --filter mobile build:android   # build the debug APK only, without developer pages
pnpm --filter mobile test:e2e        # Maestro flows against the app installed by the android command
```

## Testing on a phone or tablet

Serve a production build with the developer pages to the local network (the dev server is much slower over Wi-Fi):

```sh
DEVELOPMENT_TOOLS=true pnpm build && pnpm preview --host
```

Then open `http://<this computer's IP>:4173/dev/engine` on the device, on the same Wi-Fi.

With WSL in mirrored networking mode, the Hyper-V firewall blocks other devices by default. Allow the dev and preview ports once, in an administrator PowerShell on Windows:

```powershell
New-NetFirewallHyperVRule -Name "WSL-Vite" -DisplayName "WSL Vite dev and preview" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 5173,4173
```

## Docker

Build and serve the web app with nginx from source:

```sh
docker build -f Dockerfile.local -t piano-staff .
docker run -d --name piano-staff -p 8080:80 piano-staff
```

CI builds the image from `Dockerfile` with the web app built beforehand.

### Building in Docker

Every platform except iOS builds in Docker, from `docker/build/compose.yaml`, one target at a time (each needs several GB of memory):

```sh
docker compose -f docker/build/compose.yaml run --rm web              # apps/web/dist
docker compose -f docker/build/compose.yaml run --rm desktop-linux    # binary, .deb, .rpm, AppImage
docker compose -f docker/build/compose.yaml run --rm desktop-windows  # app.exe and the NSIS installer
docker compose -f docker/build/compose.yaml run --rm android          # debug APK
```

The first run builds the image. The output lands where a local build puts it, owned by you:

| Target | Output |
|---|---|
| `web` | `apps/web/dist` |
| `desktop-linux` | `apps/desktop/src-tauri/target/release/app` and `release/bundle/{deb,rpm,appimage}` |
| `desktop-windows` | `apps/desktop/src-tauri/target/x86_64-pc-windows-msvc/release/app.exe` and `release/bundle/nsis` |
| `android` | `apps/mobile/platforms/android/app/build/outputs/apk/debug/app-debug.apk` |

Each run copies the repo into the container's own working copy (a named volume), so the host's `node_modules` are never touched. Named volumes also keep the pnpm store, the cargo registry, each platform's cargo `target`, Gradle and the Windows SDK download, so a second build is quick. `docker compose -f docker/build/compose.yaml down -v` deletes them.

- The Linux build runs on Ubuntu 22.04, so the binary runs on that and anything newer.
- The Windows build cross-compiles with `cargo-xwin`, which downloads Microsoft's Windows SDK and CRT and accepts their licence (`XWIN_ACCEPT_LICENSE=1`). Only the NSIS installer builds on Linux, not the MSI.
- The Android build is a debug APK; the project has no release signing config. Its debug key is Docker's own, so an app installed by a local build has to be uninstalled before this APK installs, and the other way round.
- iOS and the Mac desktop app can't be built in Docker: they need a Mac. The release workflow builds the Mac app on GitHub.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/); release-please uses them for versions and the changelog.

```
<type>(optional-scope): <description>

[optional body]

[optional footer(s)]
```

What learners read is separate: Settings › About › Update log, written by hand in `packages/core/src/about/update-log.ts`. Add each version there before its release.

Common types: `feat`, `fix`, `docs`, `ci`, `style`, `refactor`, `test`, `chore`. Mark a breaking change with `!` after the type (`feat!: ...`) or a `BREAKING CHANGE:` footer.
