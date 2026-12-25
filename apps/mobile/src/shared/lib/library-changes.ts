import { ref } from 'nativescript-vue'

/** Goes up each time the library's pieces change (added, renamed, moved,
 * deleted) or a collection is deleted, so pages in other tabs and a collection's page read them again. */
export const libraryChanges = ref(0)
