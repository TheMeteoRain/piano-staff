// Starts the built desktop app through tauri-driver (WebDriver) for one test
// file. Needs the app built first (`pnpm tauri build --no-bundle`),
// tauri-driver from cargo, and on Linux WebKitWebDriver (apt package
// webkit2gtk-driver). The app keeps its data in a fresh temporary folder, so
// a run never sees or changes the data of the app you use.
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before } from 'node:test'
import { remote } from 'webdriverio'

const application = fileURLToPath(
  new URL('../src-tauri/target/release/app', import.meta.url),
)

/** `args` are what the app is started with, as a file it is opened with is. */
export function useApp(args: string[] = []) {
  let driver: ChildProcess
  let data: string
  const app = {} as {
    browser: WebdriverIO.Browser
    /** the Downloads folder the app sees */
    downloads: string
  }

  before(async () => {
    data = mkdtempSync(join(tmpdir(), 'musical-sight-e2e-'))
    app.downloads = join(data, 'Downloads')
    mkdirSync(app.downloads)
    mkdirSync(join(data, 'config'))
    writeFileSync(
      join(data, 'config', 'user-dirs.dirs'),
      `XDG_DOWNLOAD_DIR="${app.downloads}"\n`,
    )
    driver = spawn(`${homedir()}/.cargo/bin/tauri-driver`, [], {
      stdio: 'inherit',
      env: {
        ...process.env,
        MUSICAL_SIGHT_SAVE_IN: app.downloads,
        XDG_DATA_HOME: join(data, 'data'),
        XDG_CONFIG_HOME: join(data, 'config'),
        XDG_CACHE_HOME: join(data, 'cache'),
      },
    })
    await new Promise((resolve) => setTimeout(resolve, 1000))
    app.browser = await remote({
      hostname: '127.0.0.1',
      port: 4444,
      logLevel: 'warn',
      capabilities: {
        'tauri:options': { application, args },
      } as WebdriverIO.Capabilities,
    })
  })

  after(async () => {
    await app.browser?.deleteSession()
    driver?.kill()
    rmSync(data, { recursive: true, force: true })
  })

  return app
}

/** Waits until the score just imported is in the Library's player bar, and
 * returns the bar's Open button. */
export async function imported(browser: WebdriverIO.Browser) {
  const open = await browser.$(
    '//*[@aria-label="Player"]//button[normalize-space()="Open"]',
  )
  await open.waitForExist({ timeout: 30_000 })
  return open
}

// WebKitWebDriver's getText reads '' for the Library's truncated title, so
// the title is read from the page
export const title = (browser: WebdriverIO.Browser) =>
  browser.execute(() => document.querySelector('h1')?.textContent?.trim())
