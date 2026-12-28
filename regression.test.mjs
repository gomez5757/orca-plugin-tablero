import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import activate from './main.mjs'

const dir = mkdtempSync(join(tmpdir(), 'board-test-'))
const fallback = join(dir, 'fallback.db')
const custom = join(dir, 'custom.db')
const previous = process.env.TASK_BOARD_DB
process.env.TASK_BOARD_DB = fallback
let dbPath = fallback
const handlers = {}
try {
  await activate({
    settings: { get: async () => { if (!dbPath) throw Error('offline'); return { dbPath } } },
    panels: { handle: (name, fn) => { handlers[name] = fn } }
  })
  for (const path of [fallback, custom]) {
    dbPath = path
    assert.equal((await handlers.create({ dbPath, title: path, dueDate: '2028-02-29' })).id, 1)
    assert.equal((await handlers.create({ dbPath, title: 'bad', dueDate: '2026-02-31' })).ok, false)
  }
  assert.equal((await handlers.delete({ dbPath: fallback, id: 1 })).ok, false)
  dbPath = null
  assert.equal((await handlers.updateTask({ dbPath: custom, id: 1, title: 'wrong' })).ok, false)
  for (const path of [fallback, custom]) {
    dbPath = path
    assert.deepEqual((await handlers.list()).tasks.map(t => t.title), [path])
  }
} finally {
  if (previous === undefined) delete process.env.TASK_BOARD_DB
  else process.env.TASK_BOARD_DB = previous
  for (const f of readdirSync(dir)) unlinkSync(join(dir, f))
  rmdirSync(dir)
}
