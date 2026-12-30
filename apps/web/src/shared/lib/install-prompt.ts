import { computed, ref } from 'vue'
import { appleTouch } from './apple-touch'

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** The browser's offer to install the app (Chromium's beforeinstallprompt),
 * kept from page load so Settings can show Install; undefined where the
 * browser makes no offer or the app is installed. */
export const installPrompt = ref<InstallPromptEvent>()

/** This is the installed app, in its own window. A tab becomes one when the
 * browser moves it there after installing. */
const ownWindow =
  typeof matchMedia === 'function'
    ? matchMedia(
        '(display-mode: standalone), (display-mode: window-controls-overlay)',
      )
    : undefined
export const inApp = ref(!!ownWindow?.matches)

/** The app is installed on this device, as far as the browser tells: Chrome
 * and Edge say so in a tab too (the manifest's related_applications), Safari
 * and Firefox only in the app itself. */
export const installed = ref(inApp.value)

/** A link in this tab can open the installed app: Chrome and Edge on a
 * computer do that for a link to a new window. */
export const openable = computed(
  () =>
    installed.value && !inApp.value && !/Android/.test(navigator.userAgent),
)

/** The app can be installed from here: the browser offers it, or it is an
 * iPad or iPhone, where the learner does it from the Share menu. */
export const installable = computed(
  () => !installed.value && (!!installPrompt.value || appleTouch),
)

/** Listens for the offer, and asks whether the app is installed already;
 * called once at startup, before the offer can fire. */
export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt.value = e as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = undefined
    installed.value = true
  })
  ownWindow?.addEventListener('change', () => {
    inApp.value = ownWindow.matches
    if (inApp.value) installed.value = true
  })
  const { getInstalledRelatedApps } = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<unknown[]>
  }
  getInstalledRelatedApps?.call(navigator).then(
    (apps) => {
      if (apps.length) installed.value = true
    },
    () => {}, // not told: Install stays where the browser offers it
  )
}

/** Shows the browser's install dialog. */
export async function install() {
  const offer = installPrompt.value
  if (!offer) return
  await offer.prompt()
  if ((await offer.userChoice).outcome === 'accepted')
    installPrompt.value = undefined
}
