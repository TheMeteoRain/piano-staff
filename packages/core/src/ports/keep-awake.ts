/** Keeps the screen on while music plays, so the score stays in sight on the
 * music stand. */
export interface KeepAwake {
  /** Keeps the screen on until release(); calling it again is harmless. */
  hold(): void
  release(): void
}
