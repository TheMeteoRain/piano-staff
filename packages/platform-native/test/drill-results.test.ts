import { drillResultsContract } from '@piano-staff/platform-fake'
import { sqlDrillResults } from '../src/drill-results'
import { sqlJsDatabase } from './sql-js'

drillResultsContract('sqlDrillResults', () => sqlDrillResults(sqlJsDatabase()))
