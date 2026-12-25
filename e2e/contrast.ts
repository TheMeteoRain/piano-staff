// WCAG contrast between two CSS colours as getComputedStyle reports them:
// "rgb(27, 35, 51)", "#eef2f8", or "color(srgb 0.36 0.44 0.84)".
function luminance(css: string): number {
  const hex = css.match(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i)
  const m = css.match(/(rgba?|srgb)\(?\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/)
  const channels = hex
    ? hex.slice(1).map((v) => parseInt(v, 16) / 255)
    : [m![2], m![3], m![4]].map((v) =>
        m![1] === 'srgb' ? Number(v) : Number(v) / 255,
      )
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}
