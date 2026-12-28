/** Where the app is with its next version. */
export type UpdateState =
  | { kind: 'checking' | 'current' }
  | { kind: 'getting'; version: string }
  /** `version` when it could be read */
  | { kind: 'ready'; version?: string }
  /** `version` when a new one was found but couldn't be got or installed */
  | { kind: 'failed'; version?: string | null }

/** An installed app that gets its own new versions in the background and
 * installs them when it closes. */
export interface AppUpdates {
  /** Gives the state now and at every change, undefined when this copy
   * doesn't update itself. Returns how to stop. */
  watch(onState: (state: UpdateState | undefined) => void): () => void
  /** Installs the ready version now and opens the app again. */
  restart(): void
}

/** What Settings › About says of it. */
export function updateLine(state: UpdateState): string {
  switch (state.kind) {
    case 'checking':
      return 'Checking for a new version…'
    case 'current':
      return 'Up to date'
    case 'getting':
      return `Getting version ${state.version}…`
    case 'ready':
      return `${state.version ? `Version ${state.version}` : 'A new version'} is ready and installs when you close the app`
    case 'failed':
      return state.version
        ? `Version ${state.version} couldn’t be installed. The app tries again the next time it opens.`
        : 'Couldn’t check for a new version. The app tries again the next time it opens.'
  }
}
