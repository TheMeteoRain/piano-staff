import { activeTab, openPage } from '@/shared/lib/navigation'

/** Shows a collection's page in the Collections tab, over the Collections
 * screen. */
export function openCollection(collectionId: string) {
  activeTab.value = 'collections'
  openPage('collection', 'collections', {
    props: { collectionId, frame: 'collections' },
  })
}
