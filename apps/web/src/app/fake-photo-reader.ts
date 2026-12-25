import type { PhotoReader } from '@piano-staff/core'
import { fakePhotoReader } from '@piano-staff/platform-fake'
import { standIns } from '@/shared/lib/development-tools'

/** localStorage key of the development switch: JSON FakePhotoReaderOptions
 * (`{}` for the defaults). e2e/import-photos.spec.ts sets it. */
export const FAKE_PHOTO_READER_KEY = 'dev:fake-photo-reader'

/** Where stand-ins are allowed and with the switch set, the fake photo reader
 * (packages/platform-fake), so the photo screens run without the model. */
export function switchedPhotoReader(): PhotoReader | undefined {
  if (!standIns) return undefined
  try {
    const options = localStorage.getItem(FAKE_PHOTO_READER_KEY)
    return options === null ? undefined : fakePhotoReader(JSON.parse(options))
  } catch {
    return undefined
  }
}
