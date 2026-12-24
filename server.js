// server.js — минимальный бэкенд для /api/* (поездки + авторизация)
// Запуск: node server.js   (порт 3001, проксирует статику на Vite preview 4173)
// Пароль администратора: TRIPS_ADMIN_PASSWORD (из .env.trips-password или env)
// Сессии: data/sessions.json (httpOnly cookie sessionId, 7 дней, SameSite=Lax)
// Поездки: data/trips.json (массив). Автостатус «завершена» — серверная проверка в GET.
// Загрузка изображений: public/uploads/<tripId>/ (multipart через busboy — без внешних зависимостей)

const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PORT = 3001
const VITE_PORT = 4173
const DATA_DIR = path.join(__dirname, 'data')
const TRIPS_FILE = path.join(DATA_DIR, 'trips.json')
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json')
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads')
const LOGO_PREVIEW = '/ZAZ-flag.jpg'

const PASSWORD = process.env.TRIPS_ADMIN_PASSWORD || fs.readFileSync(path.join(__dirname, '.env.trips-password'), 'utf8').toString().trim()

// ---------- утилиты ----------
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return fallback }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2))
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

// ---------- сессии ----------
function loadSessions() { return readJson(SESSIONS_FILE, {}) }
function saveSessions(s) { writeJson(SESSIONS_FILE, s) }

function createSession(user) {
  const id = uuid()
  const s = loadSessions()
  s[id] = { user, expires: Date.now() + 7 * 24 * 3600 * 1000 }
  saveSessions(s)
  return id
}

function validSession(sessionId) {
  if (!sessionId) return null
  const s = loadSessions()
  const rec = s[sessionId]
  if (!rec) return null
  if (Date.now() > rec.expires) { delete s[sessionId]; saveSessions(s); return null }
  return rec.user
}

function destroySession(sessionId) {
  const s = loadSessions()
  delete s[sessionId]
  saveSessions(s)
}

// ---------- поездки ----------
function loadTrips() { return readJson(TRIPS_FILE, []) }
function saveTrips(t) { writeJson(TRIPS_FILE, t) }

function computeStatus(trip) {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  if (trip.dateType === 'range' && trip.dateTo) {
    const end = new Date(trip.dateTo)
    end.setDate(end.getDate() + 1)
    if (today > end) return 'поездка завершена'
    if (today >= new Date(trip.dateFrom)) return 'поездка в процессе'
    return 'собираемся в поездку'
  }
  if (trip.dateType === 'single' && trip.dateSingle) {
    const d = new Date(trip.dateSingle)
    d.setDate(d.getDate() + 1)
    if (today > d) return 'поездка завершена'
    if (today >= new Date(trip.dateSingle)) return 'поездка в процессе'
    return 'собираемся в поездку'
  }
  return trip.status || 'собираемся в поездку'
}

function normalizeTrip(trip) {
  const status = computeStatus(trip)
  const album = Array.isArray(trip.album) ? trip.album : []
  const preview = album.find(i => i.isPreview) || album[0]
  return {
    ...trip,
    status,
    album,
    previewUrl: preview ? preview.url : LOGO_PREVIEW,
    author: trip.author || 'admin',
  }
}

// ---------- multipart (busboy не используем — простой парсер для полей + файлов) ----------
async function parseMultipart(req, boundary) {
  const chunks = []
  req.on('data', c => chunks.push(c))
  req.on('end', () => {})
  const buf = Buffer.concat(chunks)
  return new Promise((resolve, reject) => {
    // очень простой парсер: поля text и файлы (последний файл wins)
    const fields = {}
    const files = []
    const parts = buf.split('--' + boundary)
    for (const part of parts) {
      if (part.length < 10) continue
      const headerEnd = part.indexOf('\r\n\r\n')
      if (headerEnd < 0) continue
      const headers = part.slice(0, headerEnd).toString('latin1')
      const body = part.slice(headerEnd + 4, part.length - 2) // trim trailing \r\n
      const nameMatch = headers.match(/name="([^"]+)"/)
      const filenameMatch = headers.match(/filename="([^"]*)"/)
      if (filenameMatch && filenameMatch[1]) {
        files.push({ fieldname: nameMatch ? nameMatch[1] : 'file', filename: filenameMatch[1], data: body })
      } else if (nameMatch) {
        fields[nameMatch[1]] = body.toString('utf8').trim()
      }
    }
    resolve({ fields, files })
  })
}

// ---------- прокси на Vite (статика) ----------
function proxyToVite(req, res) {
  const options = {
    hostname: 'localhost',
    port: VITE_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: 'localhost:' + VITE_PORT },
  }
  const viteReq = http.request(options, viteRes => {
    res.writeHead(viteRes.statusCode, viteRes.headers)
    viteRes.pipe(res)
  })
  viteReq.on('error', () => { res.writeHead(502); res.end('Vite not running') })
  req.pipe(viteReq)
}

// ---------- сервер ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const pathname = url.pathname

  // CORS для /api (разрешаем только с этого же origin — не открываем наружу)
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Access-Control-Allow-Origin', 'http://localhost:' + VITE_PORT)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
  }

  // ---------- /api/auth ----------
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = JSON.parse(await parseBody(req, 1024))
    if (body.password === PASSWORD) {
      const sid = createSession('admin')
      res.setHeader('Set-Cookie', `sessionId=${sid}; HttpOnly; Path=/; Max-Age=${7*24*3600}; SameSite=Lax`)
      res.writeHead(200); res.end(JSON.stringify({ ok: true, user: 'admin' }))
    } else {
      res.writeHead(401); res.end(JSON.stringify({ error: 'unauthorized' }))
    }
    return
  }
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const cookie = req.headers.cookie || ''
    const sid = cookie.split('sessionId=')[1]?.split(';')[0]
    if (sid) destroySession(sid)
    res.setHeader('Set-Cookie', 'sessionId=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax')
    res.writeHead(200); res.end(JSON.stringify({ ok: true }))
    return
  }
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const cookie = req.headers.cookie || ''
    const sid = cookie.split('sessionId=')[1]?.split(';')[0]
    const user = validSession(sid)
    res.writeHead(200); res.end(JSON.stringify({ user: user || null }))
    return
  }

  // ---------- /api/trips (авторизация для записи) ----------
  const cookie = req.headers.cookie || ''
  const sid = cookie.split('sessionId=')[1]?.split(';')[0]
  const user = validSession(sid)

  if (pathname === '/api/trips' && req.method === 'GET') {
    // без авторизации тоже можно (показ карточек), но статус всегда серверный
    const trips = loadTrips().map(normalizeTrip).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    res.writeHead(200); res.end(JSON.stringify(trips))
    return
  }

  // запись — только авторизованному
  if (!user) {
    res.writeHead(401); res.end(JSON.stringify({ error: 'unauthorized' }))
    return
  }

  if (pathname === '/api/trips' && req.method === 'POST') {
    const ct = req.headers['content-type'] || ''
    let fields = {}, files = []
    if (ct.includes('multipart/form-data')) {
      const boundary = ct.split('boundary=')[1]
      const parsed = await parseMultipart(req, boundary)
      fields = parsed.fields; files = parsed.files
    } else {
      fields = JSON.parse(await parseBody(req, 64 * 1024))
    }

    const title = (fields.title || '').trim()
    const city = (fields.city || '').trim()
    const country = (fields.country || '').trim()
    const dateType = fields.dateType === 'range' ? 'range' : 'single'
    const dateSingle = (fields.dateSingle || '').trim()
    const dateFrom = (fields.dateFrom || '').trim()
    const dateTo = (fields.dateTo || '').trim()

    if (!title || !city) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'title and city are required' }))
      return
    }
    if (dateType === 'single' && !dateSingle) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'dateSingle is required for single dateType' }))
      return
    }
    if (dateType === 'range' && (!dateFrom || !dateTo)) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'dateFrom and dateTo are required for range dateType' }))
      return
    }

    const id = uuid()
    const tripDir = path.join(UPLOADS_DIR, id)
    fs.mkdirSync(tripDir, { recursive: true })

    const album = []
    for (const f of files) {
      if (!f.filename) continue
      const safe = f.filename.replace(/[^a-zA-Z0-9._-]/g, '_')
      const dest = path.join(tripDir, safe)
      fs.writeFileSync(dest, f.data)
      album.push({ name: safe, url: `/uploads/${id}/${safe}`, isPreview: false })
    }
    // превью по умолчанию — первое изображение альбома (если есть)
    if (album.length) album[0].isPreview = true

    const trip = {
      id,
      title,
      status: computeStatus({ dateType, dateSingle, dateFrom, dateTo }),
      dateType,
      dateSingle,
      dateFrom,
      dateTo,
      city,
      country: country || null,
      album,
      previewUrl: album.length ? album[0].url : LOGO_PREVIEW,
      author: user,
      createdAt: now(),
      updatedAt: now(),
    }
    const trips = loadTrips()
    trips.unshift(trip) // свежие сверху
    saveTrips(trips)
    res.writeHead(201); res.end(JSON.stringify(trip))
    return
  }

  if (pathname === '/api/trips' && req.method === 'PATCH') {
    // PATCH /api/trips?id=<id> — обновление полей + добавление файлов (multipart или JSON)
    const ct = req.headers['content-type'] || ''
    let fields = {}, files = []
    if (ct.includes('multipart/form-data')) {
      const boundary = ct.split('boundary=')[1]
      const parsed = await parseMultipart(req, boundary)
      fields = parsed.fields; files = parsed.files
    } else {
      fields = JSON.parse(await parseBody(req, 64 * 1024))
    }
    const id = fields.id || url.searchParams.get('id')
    const trips = loadTrips()
    const idx = trips.findIndex(t => t.id === id)
    if (idx < 0) { res.writeHead(404); res.end(JSON.stringify({ error: 'not found' })); return }
    const t = trips[idx]
    if (fields.title !== undefined) t.title = fields.title.trim()
    if (fields.city !== undefined) t.city = fields.city.trim()
    if (fields.country !== undefined) t.country = fields.country.trim() || null
    if (fields.dateType !== undefined) t.dateType = fields.dateType === 'range' ? 'range' : 'single'
    if (fields.dateSingle !== undefined) t.dateSingle = fields.dateSingle.trim()
    if (fields.dateFrom !== undefined) t.dateFrom = fields.dateFrom.trim()
    if (fields.dateTo !== undefined) t.dateTo = fields.dateTo.trim()
    if (Array.isArray(fields.album)) t.album = fields.album // для замены превью (isPreview)
    // новые файлы
    if (files.length) {
      const tripDir = path.join(UPLOADS_DIR, id)
      fs.mkdirSync(tripDir, { recursive: true })
      for (const f of files) {
        if (!f.filename) continue
        const safe = f.filename.replace(/[^a-zA-Z0-9._-]/g, '_')
        fs.writeFileSync(path.join(tripDir, safe), f.data)
        t.album.push({ name: safe, url: `/uploads/${id}/${safe}`, isPreview: false })
      }
    }
    // превью: если передали isPreview на конкретном — ставим его, иначе первое в альбоме
    const previewIdx = t.album.findIndex(i => i.isPreview)
    if (previewIdx >= 0) t.previewUrl = t.album[previewIdx].url
    else if (t.album.length) { t.album[0].isPreview = true; t.previewUrl = t.album[0].url }
    else t.previewUrl = LOGO_PREVIEW
    t.status = computeStatus(t)
    t.updatedAt = now()
    saveTrips(trips)
    res.writeHead(200); res.end(JSON.stringify(t))
    return
  }

  if (pathname === '/api/trips' && req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    const trips = loadTrips()
    const idx = trips.findIndex(t => t.id === id)
    if (idx < 0) { res.writeHead(404); res.end(JSON.stringify({ error: 'not found' })); return }
    const removed = trips.splice(idx, 1)
    saveTrips(trips)
    // ВАЖНО: файлы из public/uploads/<id>/ НЕ удаляем — критерий 5
    res.writeHead(200); res.end(JSON.stringify({ ok: true, removed: removed[0] }))
    return
  }

  // всё остальное — прокси на Vite (статика: index.html, /assets/*, /anim/*, /ZAZ-flag.jpg)
  proxyToVite(req, res)
})

server.listen(PORT, () => {
  console.log('[server.js] API on http://localhost:' + PORT + ' (proxy static to Vite ' + VITE_PORT + ')')
  console.log('[server.js] admin password: ' + (PASSWORD ? '(set)' : '(empty — login disabled)'))
})