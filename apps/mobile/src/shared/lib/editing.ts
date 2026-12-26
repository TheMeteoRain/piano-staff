import { ref } from 'nativescript-vue'

/** True while the score editor is open: sync waits, so nothing changes a
 * score under it. */
export const editing = ref(false)
