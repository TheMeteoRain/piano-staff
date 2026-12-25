import vm from 'node:vm'
import type { Plugin } from 'vite'

// Verovio's npm build carries its WebAssembly inside the JavaScript as an
// encoded string, so the notation worker was an 8 MB script the browser
// parsed, decoded and only then compiled. In builds this plugin writes the
// WebAssembly out as its own file next to the worker, and the worker
// compiles it with WebAssembly.instantiateStreaming while it downloads. The
// service worker precaches it and the desktop build bundles it like every
// other file in dist. The development server keeps the package as it is.

const BINARY_START = "function findWasmBinary(){return binaryDecode("
const BINARY_END = ")}function getBinarySync("
const INSTANTIATE =
  'async function instantiateAsync(binary,binaryFile,imports){return instantiateArrayBuffer(binaryFile,imports)}'
// a server that sends the file with another type than application/wasm makes
// the streaming compile fail; the bytes are then fetched (from the HTTP or
// service worker cache) and compiled the plain way
const STREAMING =
  'async function instantiateAsync(binary,binaryFile,imports){' +
  'try{return await WebAssembly.instantiateStreaming(fetch(binaryFile,{credentials:"same-origin"}),imports)}' +
  'catch(reason){err(`wasm streaming compile failed: ${reason}`);' +
  'var r=await fetch(binaryFile,{credentials:"same-origin"});' +
  'return WebAssembly.instantiate(await r.arrayBuffer(),imports)}}'

// the package's own decoder (binaryDecode in verovio-module.mjs)
function decode(text: string): Uint8Array {
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    out[i] = (~c >> 8) & c
  }
  return out
}

/** Splits `code` (verovio-module.mjs) into its WebAssembly and the loader that fetches it from `url`. */
export function splitVerovio(code: string, url: string): { wasm: Uint8Array; code: string } {
  const start = code.indexOf(BINARY_START)
  const end = code.indexOf(BINARY_END, start)
  // a new Verovio release that loads differently fails the build here
  // instead of shipping a worker that can't start
  if (start < 0 || end < 0 || code.split(INSTANTIATE).length !== 2)
    throw new Error('verovio-wasm: verovio-module.mjs no longer has the expected loader')
  const literal = code.slice(start + BINARY_START.length, end)
  const wasm = decode(vm.runInNewContext(literal) as string)
  // the WebAssembly magic number, \0asm
  if (Buffer.from(wasm.subarray(0, 4)).toString('latin1') !== '\0asm')
    throw new Error('verovio-wasm: the decoded binary is not WebAssembly')
  return {
    wasm,
    code:
      code.slice(0, start) +
      `function findWasmBinary(){return ${url}` +
      code.slice(end + 1).replace(INSTANTIATE, STREAMING),
  }
}

/** For the workers' builds (`worker.plugins`). */
export function verovioWasm(): Plugin {
  return {
    name: 'verovio-wasm',
    apply: 'build',
    transform: {
      filter: { id: /verovio[\\/]dist[\\/]verovio-module\.mjs$/ },
      handler(code) {
        const split = splitVerovio(code, 'import.meta.ROLLUP_FILE_URL_REF')
        const ref = this.emitFile({ type: 'asset', name: 'verovio.wasm', source: split.wasm })
        return {
          code: split.code.replace('ROLLUP_FILE_URL_REF', `ROLLUP_FILE_URL_${ref}`),
          // the package ships no source map; this says nothing maps to it
          map: { mappings: '' },
        }
      },
    },
  }
}
