import { practiceRecordsContract } from '@piano-staff/platform-fake'
import { sqlPracticeRecords } from '../src/practice-records'
import { sqlJsDatabase } from './sql-js'

practiceRecordsContract('sqlPracticeRecords', () =>
  sqlPracticeRecords(sqlJsDatabase()),
)
