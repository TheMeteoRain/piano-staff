import { openPage, showTab } from '@/shared/lib/navigation'

/** Shows a collection's page in the Collections tab, over the Collections
 * screen. */
export function openCollection(collectionId: string) {
  showTab('collections')
  openPage('collection', 'collections', {
    props: { collectionId, frame: 'collections' },
  })
}
