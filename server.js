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
const net = require('net')
const tls = require('tls')
const os = require('os')
const readline = require('readline')
const { once } = require('events')
const Database = require('better-sqlite3')

const PORT = Number(process.env.PORT) || 3001
const VITE_PORT = 4173
const DB_FILE = path.join(__dirname, 'data', 'zazspb.db')
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads')
const LOGO_PREVIEW = '/ZAZ-flag.jpg'

// ---------- Форма обратной связи ----------
// TODO: заменить заглушки на реальные адрес получателя и ID Telegram-канала.
// Значения ниже — константы в коде; секреты (SMTP/Telegram) берутся только из env.
const FEEDBACK_EMAIL_TO = 'CHANGE_ME_FEEDBACK_EMAIL@example.invalid'
const TELEGRAM_CHANNEL_ID = 'CHANGE_ME_TELEGRAM_CHANNEL_ID'
const FEEDBACK_RATE_LIMIT_MS = 5 * 60 * 1000
const FEEDBACK_MAX_BODY = 16 * 1024
const FEEDBACK_LIMITS = { name: 100, email: 254, message: 5000 }
const feedbackRateLimit = new Map() // IP -> timestamp последней принятой заявки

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

// SMTP_*, TELEGRAM_BOT_TOKEN, TELEGRAM_API_BASE, FEEDBACK_TRUST_PROXY — из process.env или .env.trips-password
const envValue = key => process.env[key] || env[key] || ''
const SMTP_HOST = envValue('SMTP_HOST').trim()
const SMTP_USER = envValue('SMTP_USER').trim()
const SMTP_PASS = envValue('SMTP_PASS')
const SMTP_FROM = envValue('SMTP_FROM').trim()
const SMTP_SECURE = /^(1|true|yes)$/i.test(envValue('SMTP_SECURE').trim())
const SMTP_PORT = Number(envValue('SMTP_PORT')) || (SMTP_SECURE ? 465 : 587)
const SMTP_STARTTLS = !/^(0|false|no)$/i.test(envValue('SMTP_STARTTLS').trim() || 'true')
const SMTP_TLS_REJECT_UNAUTHORIZED = !/^(0|false|no)$/i.test(envValue('SMTP_TLS_REJECT_UNAUTHORIZED').trim() || 'true')
const TELEGRAM_BOT_TOKEN = envValue('TELEGRAM_BOT_TOKEN').trim()
const TELEGRAM_API_BASE = (envValue('TELEGRAM_API_BASE').trim() || 'https://api.telegram.org').replace(/\/+$/, '')
const FEEDBACK_TRUST_PROXY = /^(1|true|yes)$/i.test(envValue('FEEDBACK_TRUST_PROXY').trim())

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

// ---------- форма обратной связи: валидация и доставка ----------
function sendJson(res, status, payload, headers) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...(headers || {}) })
  res.end(JSON.stringify(payload))
}

function isValidEmail(value) {
  if (typeof value !== 'string' || value.length > FEEDBACK_LIMITS.email) return false
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(value)) return false
  return value.split('@')[0].length <= 64
}

function redactFeedbackSecrets(text) {
  let out = String(text || '')
  for (const secret of [SMTP_PASS, TELEGRAM_BOT_TOKEN]) {
    if (secret) out = out.split(secret).join('***')
  }
  return out
}

function sanitizeSingleLine(value) {
  return String(value || '').replace(/[\r\n\u0000-\u001f\u007f]+/g, ' ').trim()
}

function getFeedbackClientIp(req) {
  if (FEEDBACK_TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for']
    if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim()
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown'
}

function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function encodeMimeHeader(value) {
  return '=?UTF-8?B?' + Buffer.from(String(value), 'utf8').toString('base64') + '?='
}

function buildFeedbackEmail(fields) {
  const fromHeader = sanitizeSingleLine(SMTP_FROM || SMTP_USER)
  const replyName = sanitizeSingleLine(fields.name).replace(/[<>"]/g, '')
  const subject = encodeMimeHeader('Новое сообщение с сайта ЗАЗ-СПБ')
  const body = [
    'Новое сообщение с формы обратной связи сайта ЗАЗ-СПБ.',
    '',
    'Имя: ' + fields.name,
    'Email: ' + fields.email,
    '',
    'Сообщение:',
    fields.message,
    '',
  ].join('\r\n')
  const encodedBody = Buffer.from(body, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n')
  return [
    'From: ' + fromHeader,
    'To: <' + FEEDBACK_EMAIL_TO + '>',
    'Reply-To: ' + encodeMimeHeader(replyName) + ' <' + fields.email + '>',
    'Subject: ' + subject,
    'Date: ' + new Date().toUTCString(),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodedBody,
  ].join('\r\n')
}

function smtpReadResponse(iterator, timeoutMs) {
  return withTimeout((async () => {
    const lines = []
    while (true) {
      const { value, done } = await iterator.next()
      if (done) throw new Error('SMTP: соединение закрыто')
      const line = String(value)
      const m = /^(\d{3})([ -]|$)/.exec(line)
      if (!m) throw new Error('SMTP: некорректный ответ сервера')
      lines.push(line)
      if (m[2] !== '-') return { code: Number(m[1]), lines }
    }
  })(), timeoutMs, 'SMTP: таймаут ответа сервера')
}

// Минимальный SMTP-клиент без внешних зависимостей: EHLO, STARTTLS, AUTH PLAIN/LOGIN, DATA.
async function sendFeedbackEmail(fields) {
  const from = SMTP_FROM || SMTP_USER
  if (!SMTP_HOST || !from) throw new Error('SMTP не настроен (нужны SMTP_HOST и SMTP_FROM/SMTP_USER)')
  const fromMatch = from.match(/<([^>\s]+)>/)
  const envelopeFrom = (fromMatch ? fromMatch[1] : from).trim()
  if (!isValidEmail(envelopeFrom)) throw new Error('SMTP_FROM содержит некорректный email')

  const timeoutMs = 10000
  let socket
  let rl
  let iterator
  const attach = s => {
    socket = s
    rl = readline.createInterface({ input: s, crlfDelay: Infinity })
    iterator = rl[Symbol.asyncIterator]()
  }
  const read = () => smtpReadResponse(iterator, timeoutMs)
  const command = async (line, expectedCodes) => {
    socket.write(line + '\r\n')
    const response = await read()
    if (!expectedCodes.includes(response.code)) throw new Error('SMTP: неожиданный код ответа ' + response.code)
    return response
  }

  try {
    socket = SMTP_SECURE
      ? tls.connect({ host: SMTP_HOST, port: SMTP_PORT, servername: SMTP_HOST, rejectUnauthorized: SMTP_TLS_REJECT_UNAUTHORIZED })
      : net.connect({ host: SMTP_HOST, port: SMTP_PORT })
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error('SMTP: таймаут соединения')))
    await withTimeout(once(socket, SMTP_SECURE ? 'secureConnect' : 'connect'), timeoutMs, 'SMTP: таймаут соединения')
    attach(socket)
    const greeting = await read()
    if (greeting.code !== 220) throw new Error('SMTP: неожиданное приветствие ' + greeting.code)

    const hostname = os.hostname().replace(/[^a-zA-Z0-9.-]/g, '') || 'localhost'
    let ehlo = await command('EHLO ' + hostname, [250])
    let caps = ehlo.lines.join('\n').toUpperCase()

    if (!SMTP_SECURE && SMTP_STARTTLS && caps.includes('STARTTLS')) {
      await command('STARTTLS', [220])
      rl.close()
      const secureSocket = tls.connect({ socket, servername: SMTP_HOST, rejectUnauthorized: SMTP_TLS_REJECT_UNAUTHORIZED })
      secureSocket.setTimeout(timeoutMs, () => secureSocket.destroy(new Error('SMTP: таймаут соединения')))
      await withTimeout(once(secureSocket, 'secureConnect'), timeoutMs, 'SMTP: таймаут TLS')
      attach(secureSocket)
      ehlo = await command('EHLO ' + hostname, [250])
      caps = ehlo.lines.join('\n').toUpperCase()
    }

    if (SMTP_USER || SMTP_PASS) {
      const authLine = ehlo.lines.map(l => l.toUpperCase()).find(l => l.includes('AUTH')) || caps
      if (authLine.includes('PLAIN') || !authLine.includes('LOGIN')) {
        const token = Buffer.from('\0' + SMTP_USER + '\0' + SMTP_PASS, 'utf8').toString('base64')
        await command('AUTH PLAIN ' + token, [235])
      } else {
        await command('AUTH LOGIN', [334])
        await command(Buffer.from(SMTP_USER, 'utf8').toString('base64'), [334])
        await command(Buffer.from(SMTP_PASS, 'utf8').toString('base64'), [235])
      }
    }

    await command('MAIL FROM:<' + envelopeFrom + '>', [250])
    await command('RCPT TO:<' + FEEDBACK_EMAIL_TO + '>', [250, 251])
    await command('DATA', [354])
    const message = buildFeedbackEmail(fields)
      .replace(/\r?\n/g, '\r\n')
      .replace(/^\./gm, '..')
    socket.write(message + '\r\n.\r\n')
    const dataResponse = await read()
    if (dataResponse.code !== 250) throw new Error('SMTP: сообщение не принято (код ' + dataResponse.code + ')')
    try { await command('QUIT', [221]) } catch (_) { /* письмо уже принято */ }
  } finally {
    try { if (rl) rl.close() } catch (_) {}
    try { if (socket) socket.destroy() } catch (_) {}
  }
}

async function sendFeedbackTelegram(fields) {
  if (!TELEGRAM_BOT_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN не настроен')
  if (!TELEGRAM_CHANNEL_ID) throw new Error('TELEGRAM_CHANNEL_ID не настроен')
  const fullText = [
    'Новое сообщение с сайта ЗАЗ-СПБ',
    '',
    'Имя: ' + fields.name,
    'Email: ' + fields.email,
    '',
    'Сообщение:',
    fields.message,
  ].join('\n')
  const text = fullText.length > 4096 ? fullText.slice(0, 4070) + '\n… [сообщение обрезано]' : fullText
  let response
  try {
    response = await fetch(`${TELEGRAM_API_BASE}/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHANNEL_ID, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000),
    })
  } catch (e) {
    throw new Error('Telegram API недоступен')
  }
  let data = null
  try { data = await response.json() } catch (_) {}
  if (!response.ok || !data || data.ok !== true) {
    const description = data && typeof data.description === 'string'
      ? sanitizeSingleLine(data.description).slice(0, 200)
      : ''
    throw new Error('Telegram API: ошибка ' + response.status + (description ? ' (' + description + ')' : ''))
  }
}

function settledDelivery(result) {
  if (result.status === 'fulfilled') return { ok: true }
  const message = result.reason && result.reason.message ? result.reason.message : 'ошибка отправки'
  return { ok: false, error: redactFeedbackSecrets(message) }
}

async function handleFeedback(req, res) {
  const contentType = (req.headers['content-type'] || '').toLowerCase()
  if (!contentType.includes('application/json')) {
    sendJson(res, 415, { ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', error: 'Ожидается JSON' })
    return
  }

  let raw
  try {
    raw = await parseBody(req, FEEDBACK_MAX_BODY)
  } catch (e) {
    if (e && e.message === 'too large') {
      sendJson(res, 413, { ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Слишком большой запрос' })
      return
    }
    throw e
  }

  let body
  try { body = JSON.parse(raw) } catch (_) {
    sendJson(res, 400, { ok: false, code: 'INVALID_JSON', error: 'Некорректный запрос' })
    return
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { ok: false, code: 'INVALID_JSON', error: 'Некорректный запрос' })
    return
  }

  const allowedFields = new Set(['name', 'email', 'message', 'website'])
  if (Object.keys(body).some(key => !allowedFields.has(key))) {
    sendJson(res, 400, { ok: false, code: 'UNKNOWN_FIELDS', error: 'Запрос содержит недопустимые поля' })
    return
  }

  // Honeypot: скрытое поле website должно оставаться пустым. Ничего не отправляем.
  const honeypot = body.website == null ? '' : String(body.website).trim()
  if (honeypot) {
    console.warn('[feedback] honeypot triggered, ip=' + getFeedbackClientIp(req))
    sendJson(res, 400, { ok: false, code: 'SPAM_DETECTED', error: 'Запрос отклонён' })
    return
  }

  const fields = { name: '', email: '', message: '' }
  for (const key of Object.keys(fields)) {
    fields[key] = typeof body[key] === 'string' ? body[key].trim() : ''
  }
  if (!fields.name) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'name', error: 'Укажите имя' })
    return
  }
  if (fields.name.length > FEEDBACK_LIMITS.name) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'name', error: 'Имя слишком длинное (максимум ' + FEEDBACK_LIMITS.name + ' символов)' })
    return
  }
  if (/[\u0000-\u001f\u007f]/.test(fields.name)) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'name', error: 'Имя содержит недопустимые символы' })
    return
  }
  if (!fields.email) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'email', error: 'Укажите email' })
    return
  }
  if (!isValidEmail(fields.email)) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'email', error: 'Укажите корректный email' })
    return
  }
  if (!fields.message) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'message', error: 'Напишите сообщение' })
    return
  }
  if (fields.message.length > FEEDBACK_LIMITS.message) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'message', error: 'Сообщение слишком длинное (максимум ' + FEEDBACK_LIMITS.message + ' символов)' })
    return
  }
  if (fields.message.includes('\u0000')) {
    sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', field: 'message', error: 'Сообщение содержит недопустимые символы' })
    return
  }

  const ip = getFeedbackClientIp(req)
  const now = Date.now()
  const lastSubmit = feedbackRateLimit.get(ip)
  if (lastSubmit && now - lastSubmit < FEEDBACK_RATE_LIMIT_MS) {
    const retryAfter = Math.ceil((FEEDBACK_RATE_LIMIT_MS - (now - lastSubmit)) / 1000)
    sendJson(res, 429, {
      ok: false,
      code: 'RATE_LIMITED',
      error: 'Слишком часто. Повторите попытку через ' + Math.ceil(retryAfter / 60) + ' мин.',
    }, { 'Retry-After': String(retryAfter) })
    return
  }
  if (feedbackRateLimit.size > 5000) {
    for (const [key, timestamp] of feedbackRateLimit) {
      if (now - timestamp >= FEEDBACK_RATE_LIMIT_MS) feedbackRateLimit.delete(key)
    }
  }
  feedbackRateLimit.set(ip, now)

  // Отправляем оба уведомления независимо, чтобы ошибка одного канала не скрывала статус другого.
  const [emailResult, telegramResult] = await Promise.allSettled([
    sendFeedbackEmail(fields),
    sendFeedbackTelegram(fields),
  ])
  const delivery = {
    email: settledDelivery(emailResult),
    telegram: settledDelivery(telegramResult),
  }
  if (!delivery.email.ok || !delivery.telegram.ok) {
    // Не блокируем пользователя на 5 минут из-за сбоя доставки — даём повторить попытку.
    if (feedbackRateLimit.get(ip) === now) feedbackRateLimit.delete(ip)
    console.error('[feedback] delivery failed:', JSON.stringify({
      emailOk: delivery.email.ok,
      emailError: delivery.email.error || null,
      telegramOk: delivery.telegram.ok,
      telegramError: delivery.telegram.error || null,
    }))
    sendJson(res, 502, {
      ok: false,
      code: 'DELIVERY_FAILED',
      error: 'Не удалось отправить сообщение. Попробуйте позже.',
      delivery,
    })
    return
  }

  console.log('[feedback] delivered, ip=' + ip)
  sendJson(res, 200, { ok: true, message: 'Спасибо! Сообщение отправлено.' })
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

  // ---------- /api/feedback (публичная форма обратной связи, без авторизации) ----------
  if (pathname === '/api/feedback') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Метод не поддерживается' }, { Allow: 'POST, OPTIONS' })
      return
    }
    try {
      await handleFeedback(req, res)
    } catch (e) {
      console.error('[feedback] unexpected error:', redactFeedbackSecrets(e && e.message))
      if (!res.headersSent) sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', error: 'Внутренняя ошибка сервера' })
      else res.end()
    }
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
