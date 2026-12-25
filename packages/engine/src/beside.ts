// How far in from the sheet's edge a hint is kept when neither side fits
const INSET = 8

/** Where a hint beside a line on the sheet starts (its left edge): `gap`
 * to the right of the line, or the same distance to its left when the right
 * would cross the sheet's edge, or clamped 8px inside the edge when neither
 * side fits. `sheet` is the visible sheet's left and right edges. */
export function besideLine(
  line: number,
  width: number,
  gap: number,
  sheet: { left: number; right: number },
): number {
  const min = sheet.left + INSET
  const max = sheet.right - INSET - width
  const right = line + gap
  const left = line - gap - width
  if (right >= min && right <= max) return right
  if (left >= min && left <= max) return left
  return Math.max(min, Math.min(max, right))
}
