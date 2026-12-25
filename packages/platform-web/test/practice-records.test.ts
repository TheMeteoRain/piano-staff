import 'fake-indexeddb/auto'
import { practiceRecordsContract } from '@piano-staff/platform-fake'
import { indexedDbPracticeRecords } from '../src/practice-records'

let n = 0
// a fresh database per test keeps them independent
practiceRecordsContract('indexedDbPracticeRecords', () =>
  indexedDbPracticeRecords(`practice-${n++}`),
)
