// Task Board: local SQLite task manager for Orca's right sidebar.
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  MESSAGES,
  SUPPORTED_LOCALES,
  normalizeLanguageSetting,
  resolveLocale,
  t
} from './i18n.mjs'

const DEFAULT_AREAS = Object.freeze(['General', 'Frontend', 'Backend', 'Docs', 'Ops'])
const VALID_STATUSES = new Set(['open', 'in_progress', 'waiting', 'done'])

const require = createRequire(import.meta.url)
let DatabaseSync = null
let sqliteLoadError = null
let sqliteLoadErrorInfo = null

try {
  const sqliteModule = require('node:sqlite')
  if (typeof sqliteModule?.DatabaseSync === 'function') {
    DatabaseSync = sqliteModule.DatabaseSync
  } else {
    sqliteLoadErrorInfo = { key: 'sqliteNoExport' }
    sqliteLoadError = t('en', 'sqliteNoExport')
  }
} catch (error) {
  sqliteLoadErrorInfo = {
    key: 'sqliteLoadError',
    vars: { version: process.version, error: error?.message ?? error }
  }
  sqliteLoadError = t('en', sqliteLoadErrorInfo.key, sqliteLoadErrorInfo.vars)
}

function getSqliteLoadError(locale) {
  if (!sqliteLoadErrorInfo) return ''
  return t(locale, sqliteLoadErrorInfo.key, sqliteLoadErrorInfo.vars)
}

const nowSec = () => Math.floor(Date.now() / 1000)

function defaultDataDir() {
  if (process.platform === 'win32') {
    const base = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')
    return join(base, 'orca', 'plugins-data', 'tablero')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'orca', 'plugins-data', 'tablero')
  }
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  return join(base, 'orca', 'plugins-data', 'tablero')
}

function defaultDbPath() {
  return join(defaultDataDir(), 'tasks.db')
}

function expandHome(input) {
  const value = String(input ?? '').trim()
  if (!value) return ''
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return join(homedir(), value.slice(2))
  }
  return value
}

function parseAreas(raw) {
  const text = typeof raw === 'string' ? raw : ''
  const seen = new Set()
  const list = []
  for (const part of text.split(',')) {
    const item = part.trim()
    if (!item) continue
    const key = item.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    list.push(item.slice(0, 48))
  }
  return list.length ? list : [...DEFAULT_AREAS]
}

function normalizeConfig(raw) {
  const configuredPath = expandHome(raw?.dbPath)
  const envPath = expandHome(process.env.TASK_BOARD_DB)
  const chosenPath = configuredPath || envPath || defaultDbPath()
  const language = normalizeLanguageSetting(raw?.language)
  return {
    dbPath: resolve(chosenPath),
    isCustomPath: Boolean(configuredPath || envPath),
    areas: parseAreas(raw?.areas),
    language,
    locale: resolveLocale(language)
  }
}

function normalizeStatus(value, fallback = 'open') {
  const status = String(value ?? '').trim().toLowerCase()
  return VALID_STATUSES.has(status) ? status : fallback
}

function normalizePriority(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return Math.max(0, Math.min(2, Math.round(num)))
}

function normalizeDueDate(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const date = new Date(text + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null
}

function normalizeArea(value, areas) {
  const text = String(value ?? '').trim().slice(0, 48)
  if (text) return text
  return areas[0] || 'General'
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT 'General',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'waiting', 'done')),
  priority INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_area ON tasks(area);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_task_id ON notes(task_id);
`

const TASK_SELECT = `
  SELECT
    t.id,
    t.title,
    t.description,
    t.area,
    t.status,
    t.priority,
    t.due_date AS dueDate,
    t.created_at AS createdAt,
    t.updated_at AS updatedAt,
    (SELECT COUNT(*) FROM notes n WHERE n.task_id = t.id) AS noteCount
  FROM tasks t
`

const NOTE_SELECT = `
  SELECT
    id,
    task_id AS taskId,
    body,
    created_at AS createdAt
  FROM notes
`

function mapTask(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description,
    area: row.area,
    status: row.status,
    priority: Number(row.priority || 0),
    dueDate: row.dueDate || '',
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
    noteCount: Number(row.noteCount || 0)
  }
}

function mapNote(row) {
  if (!row) return null
  return {
    id: Number(row.id),
    taskId: Number(row.taskId),
    body: row.body,
    createdAt: Number(row.createdAt)
  }
}

function sqliteUnavailableResult(locale) {
  const detail = getSqliteLoadError(locale)
  return {
    ok: false,
    sqliteAvailable: false,
    error: t(locale, 'sqliteUnavailable', { detail }).trim()
  }
}

let initializedPaths = new Set()

function ensureDatabase(dbPath) {
  const dir = dirname(dbPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  const db = new DatabaseSync(dbPath, { timeout: 4000 })
  try {
    db.exec('PRAGMA foreign_keys = ON;')
    if (!initializedPaths.has(dbPath) || !existsSync(dbPath)) {
      db.exec('PRAGMA journal_mode = WAL;')
      db.exec(SCHEMA_SQL)
      initializedPaths.add(dbPath)
    } else {
      // Ensure schema exists even if an external process replaced the file.
      db.exec(SCHEMA_SQL)
    }
    return db
  } catch (error) {
    try { db.close() } catch {}
    throw error
  }
}

function withDb(dbPath, locale, fn) {
  if (!DatabaseSync) {
    return sqliteUnavailableResult(locale)
  }
  let db
  try {
    db = ensureDatabase(dbPath)
    return fn(db)
  } catch (error) {
    return {
      ok: false,
      sqliteAvailable: true,
      error: t(locale, 'dbError', { error: error?.message ?? error })
    }
  } finally {
    if (db) {
      try { db.close() } catch {}
    }
  }
}

function withTransaction(dbPath, locale, fn) {
  return withDb(dbPath, locale, (db) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn(db)
      db.exec('COMMIT')
      return result
    } catch (error) {
      try { db.exec('ROLLBACK') } catch {}
      throw error
    }
  })
}

function mergeAreas(configured, dbRows) {
  const seen = new Set()
  const out = []
  for (const name of [...configured, ...dbRows]) {
    const trimmed = String(name ?? '').trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

function getCounts(db) {
  const counts = { all: 0, open: 0, in_progress: 0, waiting: 0, done: 0 }
  const rows = db.prepare('SELECT status, COUNT(*) AS total FROM tasks GROUP BY status').all()
  for (const row of rows) {
    const total = Number(row.total || 0)
    if (row.status in counts) counts[row.status] = total
    counts.all += total
  }
  return counts
}

let disposables = []

export default async function activate(orca) {
  async function readConfig() {
    try {
      const raw = await orca.settings.get()
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return normalizeConfig(raw)
    } catch { /* Do not switch databases on temporary settings failures. */ }
    return null
  }

  orca.panels.handle('getConfig', async () => {
    const config = await readConfig()
    if (!config) return { ok: false, error: t('en', 'dbUnavailable') }
    return {
      ok: true,
      dbPath: config.dbPath,
      isCustomPath: config.isCustomPath,
      areas: config.areas,
      language: config.language,
      locale: config.locale,
      supportedLocales: SUPPORTED_LOCALES,
      messages: MESSAGES,
      sqliteAvailable: Boolean(DatabaseSync),
      sqliteError: getSqliteLoadError(config.locale) || sqliteLoadError,
      nodeVersion: process.version
    }
  })

  orca.panels.handle('list', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config) return { ok: false, error: t(locale, 'dbUnavailable') }
    return withDb(config.dbPath, locale, (db) => {
      const statusFilter = String(input?.status ?? 'all').trim().toLowerCase()
      const areaFilter = String(input?.area ?? 'all').trim()
      const search = String(input?.search ?? '').trim().toLowerCase()
      const taskId = Number(input?.taskId || 0)

      const clauses = []
      const params = []

      if (statusFilter && statusFilter !== 'all' && VALID_STATUSES.has(statusFilter)) {
        clauses.push('t.status = ?')
        params.push(statusFilter)
      }
      if (areaFilter && areaFilter.toLowerCase() !== 'all') {
        clauses.push('LOWER(t.area) = LOWER(?)')
        params.push(areaFilter)
      }
      if (search) {
        clauses.push('(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ?)')
        const pattern = `%${search}%`
        params.push(pattern, pattern)
      }

      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
      const orderBy = `
        ORDER BY
          CASE t.status
            WHEN 'in_progress' THEN 0
            WHEN 'open' THEN 1
            WHEN 'waiting' THEN 2
            ELSE 3
          END,
          t.priority DESC,
          CASE WHEN t.due_date = '' THEN 1 ELSE 0 END,
          t.due_date ASC,
          t.updated_at DESC,
          t.id DESC
      `

      const tasks = db.prepare(`${TASK_SELECT} ${where} ${orderBy}`).all(...params).map(mapTask)
      const existingAreas = db.prepare('SELECT DISTINCT area FROM tasks ORDER BY area ASC').all().map((r) => r.area)
      const areas = mergeAreas(config.areas, existingAreas)
      const counts = getCounts(db)

      const payload = {
        ok: true,
        sqliteAvailable: true,
        dbPath: config.dbPath,
        language: config.language,
        locale,
        areas,
        configuredAreas: config.areas,
        counts,
        tasks
      }

      if (taskId > 0) {
        const taskRow = db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(taskId)
        if (taskRow) {
          payload.task = mapTask(taskRow)
          payload.notes = db
            .prepare(`${NOTE_SELECT} WHERE task_id = ? ORDER BY created_at ASC, id ASC`)
            .all(taskId)
            .map(mapNote)
        } else {
          payload.task = null
          payload.notes = []
        }
      }

      return payload
    })
  })

  orca.panels.handle('create', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const title = String(input?.title ?? '').trim()
    if (!title) {
      return { ok: false, error: t(locale, 'errTitleRequired') }
    }
    const description = String(input?.description ?? '').trim()
    const area = normalizeArea(input?.area, config.areas)
    const status = normalizeStatus(input?.status, 'open')
    const priority = normalizePriority(input?.priority)
    const dueDate = normalizeDueDate(input?.dueDate)
    if (dueDate === null) return { ok: false, error: t(locale, 'invalidDate') }

    return withTransaction(config.dbPath, locale, (db) => {
      const ts = nowSec()
      const info = db
        .prepare(
          'INSERT INTO tasks (title, description, area, status, priority, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(title.slice(0, 200), description, area, status, priority, dueDate, ts, ts)
      const id = Number(info.lastInsertRowid)
      const task = mapTask(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id))
      return { ok: true, id, task, counts: getCounts(db) }
    })
  })

  orca.panels.handle('updateStatus', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const id = Number(input?.id || 0)
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: t(locale, 'errInvalidTaskId') }
    }
    const rawStatus = String(input?.status ?? '').trim().toLowerCase()
    if (!VALID_STATUSES.has(rawStatus)) {
      return { ok: false, error: t(locale, 'errInvalidStatus') }
    }

    return withTransaction(config.dbPath, locale, (db) => {
      const existing = db.prepare('SELECT id FROM tasks WHERE id = ?').get(id)
      if (!existing) {
        return { ok: false, error: t(locale, 'errTaskNotFound') }
      }
      db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?').run(rawStatus, nowSec(), id)
      const task = mapTask(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id))
      return { ok: true, task, counts: getCounts(db) }
    })
  })

  orca.panels.handle('updateTask', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const id = Number(input?.id || 0)
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: t(locale, 'errInvalidTaskId') }
    }

    return withTransaction(config.dbPath, locale, (db) => {
      const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
      if (!current) {
        return { ok: false, error: t(locale, 'errTaskNotFound') }
      }

      const title = input?.title !== undefined ? String(input.title).trim().slice(0, 200) : current.title
      if (!title) {
        return { ok: false, error: t(locale, 'errTitleEmpty') }
      }
      const description =
        input?.description !== undefined ? String(input.description).trim() : current.description
      const area =
        input?.area !== undefined ? normalizeArea(input.area, config.areas) : current.area
      const status =
        input?.status !== undefined ? normalizeStatus(input.status, current.status) : current.status
      const priority =
        input?.priority !== undefined ? normalizePriority(input.priority) : Number(current.priority || 0)
      const dueDate =
        input?.dueDate !== undefined ? normalizeDueDate(input.dueDate) : current.due_date
      if (dueDate === null) return { ok: false, error: t(locale, 'invalidDate') }

      db.prepare(
        'UPDATE tasks SET title = ?, description = ?, area = ?, status = ?, priority = ?, due_date = ?, updated_at = ? WHERE id = ?'
      ).run(title, description, area, status, priority, dueDate, nowSec(), id)

      const task = mapTask(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id))
      return { ok: true, task, counts: getCounts(db) }
    })
  })

  orca.panels.handle('delete', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const id = Number(input?.id || 0)
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: t(locale, 'errInvalidTaskId') }
    }

    return withTransaction(config.dbPath, locale, (db) => {
      const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
      if (!result.changes) {
        return { ok: false, error: t(locale, 'errTaskNotFound') }
      }
      return { ok: true, deletedId: id, counts: getCounts(db) }
    })
  })

  orca.panels.handle('addNote', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const taskId = Number(input?.taskId || 0)
    const body = String(input?.body ?? '').trim()
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return { ok: false, error: t(locale, 'errInvalidTaskId') }
    }
    if (!body) {
      return { ok: false, error: t(locale, 'errNoteRequired') }
    }

    return withTransaction(config.dbPath, locale, (db) => {
      const exists = db.prepare('SELECT id FROM tasks WHERE id = ?').get(taskId)
      if (!exists) {
        return { ok: false, error: t(locale, 'errTaskNotFound') }
      }
      const ts = nowSec()
      const info = db
        .prepare('INSERT INTO notes (task_id, body, created_at) VALUES (?, ?, ?)')
        .run(taskId, body, ts)
      db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(ts, taskId)
      const note = mapNote(db.prepare(`${NOTE_SELECT} WHERE id = ?`).get(Number(info.lastInsertRowid)))
      const task = mapTask(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(taskId))
      return { ok: true, note, task }
    })
  })

  orca.panels.handle('deleteNote', async (input = {}) => {
    const config = await readConfig()
    const locale = resolveLocale(config?.language, input?.locale)
    if (!config || input.dbPath !== config.dbPath) return { ok: false, error: t(locale, 'dbUnavailable') }
    const id = Number(input?.id || 0)
    if (!Number.isInteger(id) || id <= 0) {
      return { ok: false, error: t(locale, 'errInvalidNoteId') }
    }

    return withTransaction(config.dbPath, locale, (db) => {
      const noteRow = db.prepare('SELECT id, task_id FROM notes WHERE id = ?').get(id)
      if (!noteRow) {
        return { ok: false, error: t(locale, 'errNoteNotFound') }
      }
      db.prepare('DELETE FROM notes WHERE id = ?').run(id)
      db.prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(nowSec(), Number(noteRow.task_id))
      const task = mapTask(db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(Number(noteRow.task_id)))
      return { ok: true, deletedId: id, taskId: Number(noteRow.task_id), task }
    })
  })
}

export function deactivate() {
  for (const item of disposables) {
    try {
      item.dispose()
    } catch {
      // Ignore disposal errors during shutdown.
    }
  }
  disposables = []
  initializedPaths = new Set()
}
