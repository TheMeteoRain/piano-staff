import 'fake-indexeddb/auto'
import { drillResultsContract } from '@piano-staff/platform-fake'
import { indexedDbDrillResults } from '../src/drill-results'

let n = 0
// a fresh database per test keeps them independent
drillResultsContract('indexedDbDrillResults', () =>
  indexedDbDrillResults(`drills-${n++}`),
)
