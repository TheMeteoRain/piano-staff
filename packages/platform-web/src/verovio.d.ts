// Runtime entry points of the verovio npm package, which ships no types.
declare module 'verovio/wasm' {
  export default function createVerovioModule(): Promise<unknown>
}
declare module 'verovio/esm' {
  import type { VerovioToolkit as Toolkit } from '@piano-staff/engine'
  export const VerovioToolkit: new (module: unknown) => Toolkit
}
