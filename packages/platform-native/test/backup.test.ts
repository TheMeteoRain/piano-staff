import { expect, it } from 'vitest'
import { openBackup, makeBackup, restoreBackup } from '@piano-staff/core'
import {
  backupContract,
  fileBytes,
  filledDevice,
  memoryPreferences,
} from '@piano-staff/platform-fake'
import { sqlCollectionStore } from '../src/collection-store'
import { sqlDrillResults } from '../src/drill-results'
import { sqlPracticeRecords } from '../src/practice-records'
import { sqlScoreStore } from '../src/score-store'
import { memoryVault } from './memory-vault'
import { sqlJsDatabase } from './sql-js'

const device = (db = sqlJsDatabase()) => ({
  scores: sqlScoreStore(db, memoryVault()),
  collections: sqlCollectionStore(db),
  drillResults: sqlDrillResults(db),
  practice: sqlPracticeRecords(db),
  preferences: memoryPreferences(),
})
backupContract('SQL', () => device())

it('a restore cut short leaves no half piece', async () => {
  const from = device()
  const { a } = await filledDevice(from)
  const first = await openBackup(await fileBytes((await makeBackup(from)).file))
  await from.scores.update(a.id, { title: 'Later', patch: [] })
  const second = await openBackup(await fileBytes((await makeBackup(from)).file))

  const db = sqlJsDatabase()
  const to = device(db)
  await restoreBackup(first, to)
  const before = [await to.scores.get(a.id), await to.scores.patches(a.id)]
  // the app ends as the piece's record is written
  const { execute } = db
  db.execute = async (sql, params) => {
    if (sql.includes('INTO pieces')) throw new Error('stopped')
    return execute(sql, params)
  }
  await expect(restoreBackup(second, to)).rejects.toThrow('stopped')
  db.execute = execute
  expect([await to.scores.get(a.id), await to.scores.patches(a.id)]).toEqual(before)
  // the next restore carries on
  await restoreBackup(second, to)
  expect((await to.scores.get(a.id))!.title).toBe('Later')
  expect(await to.scores.patches(a.id)).toHaveLength(3)
})
