// Entry of the mobile app. NativeScript resolves the `~` and `@` aliases and
// loads app.css from this file's folder, so it stays at the root of src/.
import { createApp, registerElement } from 'nativescript-vue'
import { AWebView } from '@nativescript-community/ui-webview'
import App from './app/App.vue'
import { adapters } from './app/adapters'
import { adaptersKey } from './shared/adapters'
import { SheetView } from './shared/ui/bottom-sheet'

// the WebView notation surfaces render in (ARCHITECTURE.md, Notation)
registerElement('AWebView', () => AWebView)
// the sheet of a BottomSheet, which a pull down closes
registerElement('SheetView', () => SheetView)

// provided on the app, so pages opened by navigation and modals get them too
createApp(App).provide(adaptersKey, adapters).start()
