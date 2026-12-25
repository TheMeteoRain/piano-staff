export interface MidiNoteEvent {
  type: 'on' | 'off'
  pitch: number
  velocity: number
}

/** Notes played on a connected MIDI keyboard. */
export interface MidiInput {
  /** False where the platform offers no MIDI at all. */
  readonly supported: boolean
  /** Listens for notes, and with `onDevices` for keyboards that connect or
   * go away. */
  start(
    onNote: (event: MidiNoteEvent) => void,
    onDevices?: () => void,
  ): Promise<void>
  stop(): void
  /** Names of the connected input devices. */
  devices(): string[]
}
