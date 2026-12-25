import 'fake-indexeddb/auto'
import { scoreStoreContract } from '@piano-staff/platform-fake'
import { indexedDbScoreStore } from '../src/score-store'

let n = 0
// a fresh database per test keeps them independent
scoreStoreContract('indexedDbScoreStore', () =>
  indexedDbScoreStore(`test-${n++}`),
)
