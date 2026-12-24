// server.js — REST API + stateless JWT + RBAC (admin/user) + SQLite (better-sqlite3)
// Запуск: node server.js   (порт 3001, прокси статики на Vite 4173)
// Миграция: node migrate.js (идемпотентно — data/zazspb.db, таблицы, bootstrap admin+user1)
// Авторизация: JWT Bearer (stateless, без cookie/сессий на сервере). Токен — HS256, секрет из TRIPS_JWT_SECRET (env, не в репозитории).
// Роли: admin — CRUD на всё; user — CRUD только на свои (owner_id == user.id), чужие — 403. Без токена — только чтение, 401 на запись.
// Файлы: public/uploads/<tripId>/ (в БД — только путь/url, не сами файлы).

const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const Database = require('better-sqlite3')

const PORT = 3001
const VITE_PORT = 4173
const DB_FILE = path.join(__dirname, 'data', 'zazspb.db')
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads')
const LOGO_PREVIEW = '/ZAZ-flag.jpg'

// .env.trips-password — формат KEY=VALUE (строки), в .gitignore. Секреты не в коде.
function loadEnv(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2]
  }
  return out
}
const env = loadEnv(path.join(__dirname, '.env.trips-password'))
const JWT_SECRET = process.env.TRIPS_JWT_SECRET || env.TRIPS_JWT_SECRET || ''
if (!JWT_SECRET) {
  console.error('[server.js] TRIPS_JWT_SECRET is not set (env or .env.trips-password) — refusing to start')
  process.exit(1)
}
const TOKEN_TTL = '7d'

const db = new Database(DB_FILE)
db.pragma('journal_mode = WAL')

// ---------- JWT (минимальный, без external deps) ----------
function base64url(buf) { return buf.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'') }
function signJwt(payload) {
  const header = base64url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = base64url(Buffer.from(JSON.stringify(payload)))
  const sig = base64url(crypto.createHmac('sha256', JWT_SECRET).update(header + '.' + body).digest())
  return header + '.' + body + '.' + sig
}
function verifyJwt(token) {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [header, body, sig] = parts
  const expected = base64url(crypto.createHmac('sha256', JWT_SECRET).update(header + '.' + body).digest())
  if (sig !== expected) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (payload.exp && Date.now() > payload.exp * 1000) return null
    return payload
  } catch (e) { return null }
}

function now() { return new Date().toISOString() }
function uuid() { return crypto.randomUUID() }

function parseBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', c => { size += c.length; if (limit && size > limit) reject(new Error('too large')); chunks.push(c) })
    req.on('end', () => resolve(Buffer.concat(chunks).toString()))
    req.on('error', reject)
  })
}

function getUserFromToken(req) {
  const h = req.headers['authorization'] || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  if (!m) return null
  const p = verifyJwt(m[1])
  if (!p || !p.sub || !p.role) return null
  return { id: p.sub, login: p.login, role: p.role }
}

function computeStatus(trip) {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  if (trip.date_type === 'range' && trip.date_to) {
    const end = new Date(trip.date_to)
    end.setDate(end.getDate() + 1)
    if (today > end) return 'поездка завершена'
    if (today >= new Date(trip.date_from)) return 'поездка в процессе'
    return 'собираемся в поездку'
  }
  if (trip.date_type === 'single' && trip.date_single) {
    const d = new Date(trip.date_single)
    d.setDate(d.getDate() + 1)
    if (today > d) return 'поездка завершена'
    if (today >= new Date(trip.date_single)) return 'поездка в процессе'
    return 'собираемся в поездку'
  }
  return trip.status || 'собираемся в поездку'
}

function tripRowToJson(row) {
  if (!row) return null
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    status: row.status,
    date_type: row.date_type,
    date_single: row.date_single || '',
    date_from: row.date_from || '',
    date_to: row.date_to || '',
    city: row.city,
    country: row.country || null,
    preview_url: row.preview_url || LOGO_PREVIEW,
    created_at: row.created_at,
    updated_at: row.updated_at,
    album: [], // заполняется отдельно через trip_media
  }
}

// ---------- прокси на Vite (статика) ----------
function proxyToVite(req, res) {
  const options = {
    hostname: 'localhost', port: VITE_PORT,
    path: req.url, method: req.method,
    headers: { ...req.headers, host: 'localhost:' + VITE_PORT },
  }
  const viteReq = http.request(options, viteRes => { res.writeHead(viteRes.statusCode, viteRes.headers); viteRes.pipe(res) })
  viteReq.on('error', () => { res.writeHead(502); res.end('Vite not running') })
  req.pipe(viteReq)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const pathname = url.pathname

  // CORS для /api
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Access-Control-Allow-Origin', 'http://localhost:' + VITE_PORT)
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
  }

  // ---------- /api/auth (stateless JWT) ----------
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = JSON.parse(await parseBody(req, 1024))
    const login = (body.login || '').trim()
    const pw = body.password || ''
    const user = db.prepare('SELECT id, login, role, password_hash FROM users WHERE login = ?').get(login)
    if (!user || user.password_hash !== crypto.createHash('sha256').update(pw).digest('hex')) {
      res.writeHead(401); res.end(JSON.stringify({ error: 'unauthorized' })); return
    }
    const token = signJwt({ sub: user.id, login: user.login, role: user.role, exp: Math.floor(Date.now()/1000) + 7*24*3600 })
    res.writeHead(200); res.end(JSON.stringify({ ok: true, token, user: { id: user.id, login: user.login, role: user.role } }))
    return
  }
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const u = getUserFromToken(req)
    if (!u) { res.writeHead(401); res.end(JSON.stringify({ error: 'unauthorized' })); return }
    res.writeHead(200); res.end(JSON.stringify({ user: u }))
    return
  }

  // ---------- /api/trips (REST + RBAC) ----------
  const user = getUserFromToken(req)

  if (pathname === '/api/trips' && req.method === 'GET') {
    // публичное чтение (без токена тоже можно), но статус — серверный
    const rows = db.prepare('SELECT * FROM trips ORDER BY created_at DESC').all()
    const trips = rows.map(row => {
      const t = tripRowToJson(row)
      t.status = computeStatus(t)
      // альбом
      const media = db.prepare('SELECT id, name, url, is_preview FROM trip_media WHERE trip_id = ? ORDER BY created_at').all(t.id)
      t.album = media.map(m => ({ id: m.id, name: m.name, url: m.url, isPreview: !!m.is_preview }))
      if (t.album.length) t.preview_url = t.album.find(m => m.isPreview)?.url || t.album[0].url
      else t.preview_url = LOGO_PREVIEW
      return t
    })
    // автостатус — обновляем в БД при GET (не только фронтенд)
    for (const t of trips) {
      if (t.status !== db.prepare('SELECT status FROM trips WHERE id = ?').get(t.id).status) {
        db.prepare('UPDATE trips SET status = ?, updated_at = datetime(\'now\') WHERE id = ?').run(t.status, t.id)
      }
    }
    res.writeHead(200); res.end(JSON.stringify(trips))
    return
  }

  // всё, что не /api/* — прокси на Vite (статика: index.html, /assets/*, /anim/*, /ZAZ-flag.jpg)
  if (!pathname.startsWith('/api/')) { proxyToVite(req, res); return }

  // запись — только с токеном
  if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'unauthorized' })); return }

  if (pathname === '/api/trips' && req.method === 'POST') {
    const body = JSON.parse(await parseBody(req, 64*1024))
    const title = (body.title || '').trim()
    const city = (body.city || '').trim()
    if (!title || !city) { res.writeHead(400); res.end(JSON.stringify({ error: 'title and city are required' })); return }
    const id = uuid()
    const status = computeStatus({ date_type: body.date_type, date_single: body.date_single, date_from: body.date_from, date_to: body.date_to })
    db.prepare('INSERT INTO trips (id, owner_id, title, status, date_type, date_single, date_from, date_to, city, country, preview_url, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,datetime(\'now\'),datetime(\'now\'))')
      .run(id, user.id, title, status, body.date_type === 'range' ? 'range' : 'single', body.date_single || '', body.date_from || '', body.date_to || '', city, body.country || null, LOGO_PREVIEW)
    res.writeHead(201); res.end(JSON.stringify(tripRowToJson(db.prepare('SELECT * FROM trips WHERE id = ?').get(id))))
    return
  }

  if (pathname === '/api/trips' && req.method === 'PATCH') {
    const body = JSON.parse(await parseBody(req, 64*1024))
    const id = body.id || url.searchParams.get('id')
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(id)
    if (!trip) { res.writeHead(404); res.end(JSON.stringify({ error: 'not found' })); return }
    // RBAC: user может только свои
    if (user.role !== 'admin' && trip.owner_id !== user.id) { res.writeHead(403); res.end(JSON.stringify({ error: 'forbidden' })); return }
    const fields = []
    const vals = []
    if (body.title !== undefined) { fields.push('title = ?'); vals.push(body.title.trim()) }
    if (body.city !== undefined) { fields.push('city = ?'); vals.push(body.city.trim()) }
    if (body.country !== undefined) { fields.push('country = ?'); vals.push(body.country.trim() || null) }
    if (body.date_type !== undefined) { fields.push('date_type = ?'); vals.push(body.date_type === 'range' ? 'range' : 'single') }
    if (body.date_single !== undefined) { fields.push('date_single = ?'); vals.push(body.date_single.trim()) }
    if (body.date_from !== undefined) { fields.push('date_from = ?'); vals.push(body.date_from.trim()) }
    if (body.date_to !== undefined) { fields.push('date_to = ?'); vals.push(body.date_to.trim()) }
    if (body.preview_url !== undefined) { fields.push('preview_url = ?'); vals.push(body.preview_url) }
    if (fields.length) {
      vals.push(id)
      db.prepare('UPDATE trips SET ' + fields.join(', ') + ', updated_at = datetime(\'now\') WHERE id = ?').run(...vals)
    }
    // альбом — замена списка (для превью)
    if (Array.isArray(body.album)) {
      db.prepare('DELETE FROM trip_media WHERE trip_id = ?').run(id)
      const ins = db.prepare('INSERT INTO trip_media (id, trip_id, name, url, is_preview, created_at) VALUES (?,?,?,?,?,datetime(\'now\'))')
      for (const m of body.album) {
        ins.run(uuid(), id, m.name || 'img.jpg', m.url || LOGO_PREVIEW, m.isPreview ? 1 : 0)
      }
      // превью — первое is_preview или первое в альбоме
      const first = db.prepare('SELECT url FROM trip_media WHERE trip_id = ? ORDER BY is_preview DESC, created_at LIMIT 1').get(id)
      if (first) db.prepare('UPDATE trips SET preview_url = ?, updated_at = datetime(\'now\') WHERE id = ?').run(first.url, id)
    }
    const updated = tripRowToJson(db.prepare('SELECT * FROM trips WHERE id = ?').get(id))
    updated.status = computeStatus(updated)
    res.writeHead(200); res.end(JSON.stringify(updated))
    return
  }

  if (pathname === '/api/trips' && req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(id)
    if (!trip) { res.writeHead(404); res.end(JSON.stringify({ error: 'not found' })); return }
    if (user.role !== 'admin' && trip.owner_id !== user.id) { res.writeHead(403); res.end(JSON.stringify({ error: 'forbidden' })); return }
    db.prepare('DELETE FROM trips WHERE id = ?').run(id)
    // ВАЖНО: файлы из public/uploads/<id>/ НЕ удаляем — критерий 5
    res.writeHead(200); res.end(JSON.stringify({ ok: true }))
    return
  }

  // /api/uploads — загрузка файлов (multipart, без busboy)
  if (pathname === '/api/uploads' && req.method === 'POST') {
    const ct = req.headers['content-type'] || ''
    if (!ct.includes('multipart/form-data')) { res.writeHead(400); res.end(JSON.stringify({ error: 'multipart required' })); return }
    const boundary = ct.split('boundary=')[1]
    if (!boundary) { res.writeHead(400); res.end(JSON.stringify({ error: 'boundary required' })); return }
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const buf = Buffer.concat(chunks)
      const tripId = url.searchParams.get('trip_id') || uuid()
      const tripDir = path.join(UPLOADS_DIR, tripId)
      fs.mkdirSync(tripDir, { recursive: true })
      const parts = buf.split('--' + boundary)
      const files = []
      for (const part of parts) {
        if (part.length < 10) continue
        const headerEnd = part.indexOf('\r\n\r\n')
        if (headerEnd < 0) continue
        const headers = part.slice(0, headerEnd).toString('latin1')
        const body = part.slice(headerEnd + 4, part.length - 2)
        const fnMatch = headers.match(/filename="([^"]*)"/)
        if (fnMatch && fnMatch[1]) {
          const safe = fnMatch[1].replace(/[^a-zA-Z0-9._-]/g, '_')
          fs.writeFileSync(path.join(tripDir, safe), body)
          files.push({ name: safe, url: `/uploads/${tripId}/${safe}`, isPreview: false })
        }
      }
      // в БД — только путь/url, не сами файлы
      const ins = db.prepare('INSERT INTO trip_media (id, trip_id, name, url, is_preview, created_at) VALUES (?,?,?,?,?,datetime(\'now\'))')
      for (const f of files) {
        ins.run(uuid(), tripId, f.name, f.url, f.isPreview ? 1 : 0)
      }
      res.writeHead(201); res.end(JSON.stringify({ ok: true, trip_id: tripId, files }))
    })
    return
  }

  // всё остальное — прокси на Vite (статика: index.html, /assets/*, /anim/*, /ZAZ-flag.jpg)
  proxyToVite(req, res)
})
server.listen(PORT, () => {
  console.log('[server.js] API on http://localhost:' + PORT + ' (proxy static to Vite ' + VITE_PORT + ')')
})
