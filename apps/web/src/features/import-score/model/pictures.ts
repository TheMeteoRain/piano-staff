/** Files to import as photos: pictures, and an iPhone's HEIC, whose type
 * browsers on Windows and Linux leave empty. */
export const isPicture = (file: File) =>
  file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name)

/** Whether this browser can open a picture. JPEG, PNG and WebP are known by
 * their first bytes, whatever the name says; others are tried. */
export async function opens(file: Blob): Promise<boolean> {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (/^(\xff\xd8\xff|\x89PNG|RIFF.{4}WEBP)/s.test(start)) return true
  try {
    ;(await createImageBitmap(file)).close()
    return true
  } catch {
    return false
  }
}
