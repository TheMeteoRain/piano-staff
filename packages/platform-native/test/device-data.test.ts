import { expect, it } from 'vitest'
import { deviceDataContract } from '@piano-staff/platform-fake'
import { sqlCollectionStore } from '../src/collection-store'
import { sqlDeviceData, storageGate } from '../src/device-data'
import { sqlDrillResults } from '../src/drill-results'
import { sqlPracticeRecords } from '../src/practice-records'
import { sqlReadingStore } from '../src/reading-store'
import { sqlScoreStore } from '../src/score-store'
import { memoryVault } from './memory-vault'
import { sqlJsDatabase } from './sql-js'

deviceDataContract('sqlDeviceData', () => {
  const db = sqlJsDatabase()
  const [files, photos] = [memoryVault(), memoryVault()]
  let gate = storageGate()
  return {
    data: {
      clear: () => sqlDeviceData(gate, db, [files, photos], () => {}).clear(),
      restart: () => {},
    },
    open() {
      // each start of the app has a gate of its own
      gate = storageGate()
      const guarded = gate.guard(db)
      return {
        scores: sqlScoreStore(guarded, gate.guard(files)),
        collections: sqlCollectionStore(guarded),
        drillResults: sqlDrillResults(guarded),
        practice: sqlPracticeRecords(guarded),
        readings: sqlReadingStore(guarded, gate.guard(photos)),
      }
    },
  }
})

it('lets a transaction already running end, then shuts', async () => {
  const gate = storageGate()
  const db = gate.guard(sqlJsDatabase())
  await db.execute('CREATE TABLE a (n)')
  let shut: Promise<void> | undefined
  await db.transaction(async () => {
    await db.execute('INSERT INTO a VALUES (1)')
    shut = gate.shut()
    await db.execute('INSERT INTO a VALUES (2)')
  })
  await shut
  const late = db.select('SELECT n FROM a').then(() => 'ran')
  expect(await Promise.race([late, new Promise((r) => setTimeout(r, 20, 'waits'))])).toBe('waits')
  gate.open()
  expect(await db.select('SELECT n FROM a')).toHaveLength(2)
})
