import { collectionStoreContract } from '@piano-staff/platform-fake'
import { sqlCollectionStore } from '../src/collection-store'
import { sqlJsDatabase } from './sql-js'

collectionStoreContract('sqlCollectionStore', () =>
  sqlCollectionStore(sqlJsDatabase()),
)
