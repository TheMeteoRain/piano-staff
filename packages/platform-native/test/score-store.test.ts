import { expect, it } from 'vitest'
import { scoreStoreContract } from '@piano-staff/platform-fake'
import { sqlScoreStore } from '../src/score-store'
import { memoryVault } from './memory-vault'
import { sqlJsDatabase } from './sql-js'

scoreStoreContract('sqlScoreStore', () =>
  sqlScoreStore(sqlJsDatabase(), memoryVault()),
)

it('names score files by their SHA-256 hash', async () => {
  const vault = memoryVault()
  const piece = await sqlScoreStore(sqlJsDatabase(), vault).add(
    new TextEncoder().encode('abc').buffer,
    { title: 'A', composer: '', bars: '1', source: 'file' },
  )
  expect(piece.scoreHash).toBe(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  expect(await vault.exists(piece.scoreHash)).toBe(true)
})
