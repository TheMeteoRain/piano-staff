import 'fake-indexeddb/auto'
import { collectionStoreContract } from '@piano-staff/platform-fake'
import { indexedDbCollectionStore } from '../src/collection-store'

let n = 0
// a fresh database per test keeps them independent
collectionStoreContract('indexedDbCollectionStore', () =>
  indexedDbCollectionStore(`collections-${n++}`),
)
