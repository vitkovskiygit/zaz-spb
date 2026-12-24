// migrate.js — идемпотентная схема БД (SQLite via better-sqlite3)
// Запуск: node migrate.js   (создаёт data/zazspb.db, таблицы, bootstrap admin+user)
// Секреты НЕ в коде: TRIPS_ADMIN_PASSWORD / TRIPS_USER_PASSWORD из env или .env.trips-password
// Идемпотентно: CREATE TABLE IF NOT EXISTS, INSERT OR IGNORE для bootstrap.

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const Database = require('better-sqlite3')

const DB_FILE = path.join(__dirname, 'data', 'zazspb.db')
const ENV_FILE = path.join(__dirname, '.env.trips-password')

// .env.trips-password — формат KEY=VALUE (строки). Не хардкодим пароли в коде.
function loadEnv(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2]
  }
  return out
}

function hashPw(pw) {
  return crypto.createHash('sha256').update(pw || '').digest('hex')
}

const env = loadEnv(ENV_FILE)
const adminPw = process.env.TRIPS_ADMIN_PASSWORD || env.TRIPS_ADMIN_PASSWORD || ''
const userPw = process.env.TRIPS_USER_PASSWORD || env.TRIPS_USER_PASSWORD || ''

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })
const db = new Database(DB_FILE)
db.pragma('journal_mode = WAL')

// ---------- users ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    login TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK(role IN ('admin','user')),
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`)

// ---------- trips ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'собираемся в поездку'
      CHECK(status IN ('собираемся в поездку','поездка в процессе','поездка завершена')),
    date_type TEXT NOT NULL DEFAULT 'single' CHECK(date_type IN ('single','range')),
    date_single TEXT,
    date_from TEXT,
    date_to TEXT,
    city TEXT NOT NULL,
    country TEXT,
    preview_url TEXT NOT NULL DEFAULT '/ZAZ-flag.jpg',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`)

// ---------- trip_media (альбом) ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS trip_media (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    is_preview INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`)

// индексы (идемпотентно)
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id)
`)
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_trips_created ON trips(created_at DESC)
`)
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_media_trip ON trip_media(trip_id)
`)

// ---------- bootstrap: admin + user1 (INSERT OR IGNORE — не перезаписывает существующие) ----------
const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (id, login, role, password_hash, created_at, updated_at)
  VALUES (@id, @login, @role, @pw, datetime('now'), datetime('now'))
`)

const adminId = '00000000-0000-0000-0000-000000000001'
const userId = '00000000-0000-0000-0000-000000000002'

insertUser.run({ id: adminId, login: 'admin', role: 'admin', pw: hashPw(adminPw) })
insertUser.run({ id: userId, login: 'user1', role: 'user', pw: hashPw(userPw) })

// если users уже были — обновляем хэш пароля (чтобы смена .env применилась)
const updPw = db.prepare('UPDATE users SET password_hash = @pw, updated_at = datetime(\'now\') WHERE login = @login')
updPw.run({ pw: hashPw(adminPw), login: 'admin' })
updPw.run({ pw: hashPw(userPw), login: 'user1' })

console.log('[migrate.js] DB ready:', DB_FILE)
console.log('[migrate.js] users:', db.prepare('SELECT login, role FROM users').all())
console.log('[migrate.js] admin password:', adminPw ? '(set from env/file)' : '(empty — login disabled)')

db.close()