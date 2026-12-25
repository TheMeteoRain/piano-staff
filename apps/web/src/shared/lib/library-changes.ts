import { ref } from 'vue'

/** Goes up each time a piece is added to the library or sync brings changes
 * from another device, so views that show the library read it again. */
export const libraryChanges = ref(0)
