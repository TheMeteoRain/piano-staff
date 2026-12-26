import { onUnmounted, shallowRef } from 'nativescript-vue'
import { useAdapters } from '../adapters'

/** Who is signed in, or null. */
export function useAccountUser() {
  const { account } = useAdapters()
  const user = shallowRef(account.user())
  onUnmounted(account.watch((now) => (user.value = now)))
  return user
}
