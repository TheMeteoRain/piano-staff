/** Which speakers or headphones the sound goes to, by name. */
export interface SoundOutputs {
  /** Where the name takes the learner's permission (a browser's microphone),
   * it is asked for only once they turn it on; none where the app may ask the
   * system. */
  permission?: {
    /** whether this browser can tell the name at all, once allowed */
    offered(): Promise<boolean>
    /** the microphone is let go of at once */
    ask(): Promise<'allowed' | 'refused'>
  }
  /** the output in use, or undefined when it can't be told */
  current(): Promise<string | undefined>
  /** runs when the output may have changed; returns how to stop */
  onChange(run: () => void): () => void
}
