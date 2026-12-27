import { $navigateBack, $navigateTo, ref } from 'nativescript-vue'
import type { Component } from 'nativescript-vue'
import { Frame } from '@nativescript/core'

// Pages may not import each other, so they navigate by name; the app layer
// registers which page each name opens.
const pages = new Map<string, Component>()

export function registerPages(entries: Record<string, Component>) {
  for (const [name, page] of Object.entries(entries)) pages.set(name, page)
}

/** Opens a page on top of the tab's stack. With `passing`, the page leaves
 * the stack once another one opens over it, so back skips it (a drill and
 * its results go back to Exercises). `still`: without the system's motion,
 * for a page that stands beside the one it opens over. */
export function openPage(
  name: string,
  frame: string,
  {
    props,
    passing = false,
    still = false,
  }: { props?: object; passing?: boolean; still?: boolean } = {},
) {
  const page = pages.get(name)
  if (!page) throw new Error(`No page registered as "${name}"`)
  $navigateTo(page, { frame, props, backstackVisible: !passing, animated: !still })
}

export function goBack(frame: string) {
  $navigateBack({ frame })
}

/** Goes back to the tab's first page, past every page opened over it. */
export function backToRoot(frame: string) {
  const tab = Frame.getFrameById(frame)
  const root = tab?.backStack[0]
  if (root) tab.goBack(root)
}

/** True while a full-screen page (a drill, its results) shows: the shell
 * hides the tab bar. Pages set it when they are navigated to. */
export const fullScreen = ref(false)

/** The tab with something open that no message may interrupt: a score, a
 * round, a deck, the settings, or scores being chosen. The page sets it. */
export const taskIn = ref<string>()

/** The tab showing now. Tab pages stay alive when another tab shows, so a
 * page that must refresh on return watches this. */
export const activeTab = ref('library')

/** Shows a tab at its first page, as a link to that place does on web: what
 * was open in the tab left closes, unseen, so it is not there on return. */
export function showTab(id: string) {
  const left = activeTab.value
  activeTab.value = id
  backToRoot(left)
}
