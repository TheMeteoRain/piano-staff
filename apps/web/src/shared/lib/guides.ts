import { ref } from 'vue'
import { dismissGuide, mayShowGuide, type GuideId } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'

// the one guide showing in the whole app (DESIGN.md: never two at once)
const showing = ref<GuideId>()

/** The helper guides: `offer` shows one right after the action it is about
 * when the rules allow it (`busy` while the learner plays or drills),
 * `dismiss` closes it for good, `close` takes it away without remembering
 * (the page it belongs to went away). */
export function useGuides() {
  const { preferences } = useAdapters()
  return {
    showing,
    offer(id: GuideId, busy = false): boolean {
      if (!mayShowGuide(preferences, id, { showing: showing.value, busy }))
        return false
      showing.value = id
      return true
    },
    dismiss(id: GuideId) {
      dismissGuide(preferences, id)
      if (showing.value === id) showing.value = undefined
    },
    close(id: GuideId) {
      if (showing.value === id) showing.value = undefined
    },
  }
}
