import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { splitVerovio } from './verovio-wasm'

// the installed Verovio, from the package that bundles it
const require = createRequire(new URL('../../../packages/platform-web/package.json', import.meta.url))
const module = readFileSync(require.resolve('verovio/wasm'), 'utf8')

describe('splitVerovio', () => {
  it('takes the WebAssembly out and has the loader stream it from the URL', () => {
    const { wasm, code } = splitVerovio(module, '"/verovio.wasm"')
    expect(Buffer.from(wasm.subarray(0, 4)).toString('latin1')).toBe('\0asm')
    expect(wasm.length).toBeGreaterThan(5_000_000)
    expect(code.length).toBeLessThan(200_000)
    expect(code).toContain('function findWasmBinary(){return "/verovio.wasm"}')
    expect(code).toContain('WebAssembly.instantiateStreaming(fetch(binaryFile')
  })

  it('refuses a loader it does not know', () => {
    expect(() => splitVerovio('export default 1', '""')).toThrow(/expected loader/)
  })
})
