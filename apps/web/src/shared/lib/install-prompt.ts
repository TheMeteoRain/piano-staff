import { ref } from 'vue'

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** The browser's offer to install the app (Chromium's beforeinstallprompt),
 * kept from page load so Settings can show Install; undefined where the
 * browser makes no offer or the app is installed. */
export const installPrompt = ref<InstallPromptEvent>()

/** The app runs installed, in its own window. */
export const installed = ref(
  typeof matchMedia === 'function' &&
    matchMedia('(display-mode: standalone)').matches,
)

/** Listens for the offer; called once at startup, before it can fire. */
export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt.value = e as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = undefined
    installed.value = true
  })
}

/** Shows the browser's install dialog. */
export async function install() {
  const offer = installPrompt.value
  if (!offer) return
  await offer.prompt()
  if ((await offer.userChoice).outcome === 'accepted')
    installPrompt.value = undefined
}
