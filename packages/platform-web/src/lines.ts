/** The connection dropped, or the other end is busy: worth another try. */
export class Dropped extends Error {}

/** The lines of an answer the backend goes on writing, as they come, without
 * the empty ones that only show it is alive. Throws Dropped when it breaks
 * off, or after `silence` ms without a word. */
export async function* linesOf(body: ReadableStream<Uint8Array>, silence: number): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const silent = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('silent')), silence)
    })
    const { done, value } = await Promise.race([reader.read(), silent])
      .catch(() => {
        void reader.cancel().catch(() => {})
        throw new Dropped('the connection dropped')
      })
      .finally(() => clearTimeout(timer))
    if (done) return
    const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
    rest = lines.pop()!
    for (const line of lines) if (line) yield line
  }
}
