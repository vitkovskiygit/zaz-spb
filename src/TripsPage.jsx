import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

const LOGO = '/ZAZ-flag.jpg'

const STATUS_LABEL = {
  'собираемся в поездку': 'Собираемся в поездку',
  'поездка в процессе': 'Поездка в процессе',
  'поездка завершена': 'Поездка завершена',
}
const STATUS_CLASS = {
  'собираемся в поездку': 'trip-card__status--planned',
  'поездка в процессе': 'trip-card__status--active',
  'поездка завершена': 'trip-card__status--done',
}

export default function TripsPage() {
  const { user, token, logout } = useAuth()
  const navigate = useNavigate()
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState(null)
  const [deleteId, setDeleteId] = useState(null)
  const [form, setForm] = useState({
    title: '', date_type: 'single', date_single: '', date_from: '', date_to: '',
    city: '', country: '', preview_url: LOGO, album: [],
  })
  const fileInput = useRef(null)

  const authHeaders = (extra) => {
    const h = { ...(extra || {}) }
    if (token) h.Authorization = 'Bearer ' + token
    return h
  }

  const handle401 = () => {
    logout()
    navigate('/login')
  }

  const load = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/trips')
      if (!res.ok) { setTrips([]); return }
      const data = await res.json()
      setTrips(data)
    } catch (e) { setTrips([]) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [user, token])

  const resetForm = () => {
    setForm({ title: '', date_type: 'single', date_single: '', date_from: '', date_to: '', city: '', country: '', preview_url: LOGO, album: [] })
    setEditId(null)
    setShowForm(false)
    if (fileInput.current) fileInput.current.value = ''
  }

  const startEdit = (t) => {
    setForm({
      title: t.title, date_type: t.date_type || 'single', date_single: t.date_single || '', date_from: t.date_from || '', date_to: t.date_to || '',
      city: t.city, country: t.country || '', preview_url: t.preview_url || LOGO, album: t.album || [],
    })
    setEditId(t.id)
    setShowForm(true)
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.city.trim()) { alert('Название и город обязательны'); return }
    if (form.date_type === 'single' && !form.date_single) { alert('Укажите дату'); return }
    if (form.date_type === 'range' && (!form.date_from || !form.date_to)) { alert('Укажите диапазон дат'); return }

    const body = { ...form }
    const method = editId ? 'PATCH' : 'POST'
    if (editId) body.id = editId

    const res = await fetch('/api/trips', {
      method,
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    })
    if (res.status === 401) { handle401(); return }
    if (res.status === 403) { alert('Нет прав на изменение этой поездки'); return }
    if (!res.ok) { alert('Ошибка сохранения'); return }
    await load()
    resetForm()
  }

  const onDelete = async (id) => {
    setDeleteId(null)
    const res = await fetch('/api/trips?id=' + encodeURIComponent(id), { method: 'DELETE', headers: authHeaders() })
    if (res.status === 401) { handle401(); return }
    if (res.status === 403) { alert('Нет прав на удаление этой поездки'); return }
    if (!res.ok) { alert('Ошибка удаления'); return }
    await load() // карточка исчезает, файлы на сервере остаются (server.js не трогает public/uploads)
  }

  const onFiles = (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    // Локально показываем превью (на сервер multipart уедет при submit — упрощение для этого шага)
    const newItems = files.map(f => ({ name: f.name, url: URL.createObjectURL(f), isPreview: false }))
    setForm(f => {
      const album = [...f.album, ...newItems]
      if (!album.find(i => i.isPreview) && album.length) album[0].isPreview = true
      return { ...f, album, preview_url: album.find(i => i.isPreview)?.url || LOGO }
    })
  }

  const setPreview = (url) => setForm(f => ({ ...f, preview_url: url }))

  const loc = (t) => {
    if (!t.city) return ''
    return t.country ? `${t.city}, ${t.country}` : t.city
  }

  // Кнопки редактирования/удаления: admin — на любую карточку, user — только на свои (owner_id == user.id)
  const canManage = (t) => user && (user.role === 'admin' || t.owner_id === user.id)

  return (
    <div className="page">
      <section className="page-head">
        <div className="wrap">
          <p className="kick">Календарь клуба</p>
          <div className="page-head__row">
            <h1>Поездки</h1>
            {user && (
              <button onClick={() => setShowForm(true)} className="btn">
                + Добавить поездку
              </button>
            )}
          </div>
        </div>
      </section>

      {showForm && (
        <section className="section">
          <div className="wrap">
            <form onSubmit={onSubmit} className="contact-form trip-form">
              <h2>{editId ? 'Редактировать поездку' : 'Новая поездка'}</h2>
              <label>
                <span>Название *</span>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required />
              </label>
              <label>
                <span>Город *</span>
                <input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} required />
              </label>
              <label>
                <span>Страна (опционально)</span>
                <input value={form.country} onChange={e => setForm(f => ({ ...f, country: e.target.value }))} placeholder="Россия — если пусто, строка «город, страна» не показывается" />
              </label>
              <fieldset className="form-fieldset">
                <span>Дата *</span>
                <div className="radio-row">
                  <label className="radio-label">
                    <input type="radio" name="date_type" value="single" checked={form.date_type === 'single'} onChange={() => setForm(f => ({ ...f, date_type: 'single' }))} />
                    Одна дата
                  </label>
                  <label className="radio-label">
                    <input type="radio" name="date_type" value="range" checked={form.date_type === 'range'} onChange={() => setForm(f => ({ ...f, date_type: 'range' }))} />
                    Диапазон (от — до)
                  </label>
                </div>
                {form.date_type === 'single' ? (
                  <input type="date" value={form.date_single} onChange={e => setForm(f => ({ ...f, date_single: e.target.value }))} />
                ) : (
                  <div className="date-range">
                    <input type="date" value={form.date_from} onChange={e => setForm(f => ({ ...f, date_from: e.target.value }))} placeholder="От" />
                    <input type="date" value={form.date_to} onChange={e => setForm(f => ({ ...f, date_to: e.target.value }))} placeholder="До" />
                  </div>
                )}
              </fieldset>

              <label>
                <span>Альбом (фото/видео) — опционально</span>
                <input type="file" multiple accept="image/*,video/*" ref={fileInput} onChange={onFiles} className="file-input" />
              </label>
              {form.album.length > 0 && (
                <div className="album-strip">
                  {form.album.map((img, i) => (
                    <label key={i} className={`album-thumb ${form.preview_url === img.url ? 'is-active' : ''}`}>
                      <input type="radio" name="preview" value={img.url} checked={form.preview_url === img.url} onChange={() => setPreview(img.url)} className="visually-hidden" />
                      <img src={img.url} alt="" />
                    </label>
                  ))}
                </div>
              )}
              {form.album.length === 0 && (
                <p className="form-hint">Нет изображений — превью будет логотип клуба (без растягивания).</p>
              )}

              <div className="form-actions">
                <button type="submit" className="btn">
                  {editId ? 'Сохранить' : 'Добавить'}
                </button>
                <button type="button" onClick={resetForm} className="btn-link">
                  Отмена
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      <section className="section">
        <div className="wrap">
          {loading ? (
            <p className="body">Загрузка...</p>
          ) : (
            <div className="trips-grid trips-grid--dynamic">
              {trips.map(t => (
                <article key={t.id} className="trip-card">
                  <img src={t.preview_url || LOGO} alt={t.title} className="trip-card__media" />
                  <h3>{t.title}</h3>
                  {loc(t) && <p className="trip-card__meta">{loc(t)}</p>}
                  <p className={`trip-card__status ${STATUS_CLASS[t.status] || 'trip-card__status--done'}`}>{STATUS_LABEL[t.status] || t.status}</p>
                  {canManage(t) && (
                    <div className="trip-card__actions">
                      <button onClick={() => startEdit(t)} className="btn-link">Редактировать</button>
                      <button onClick={() => setDeleteId(t.id)} className="btn-link">Удалить</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {deleteId && (
        <div className="modal-backdrop" onClick={() => setDeleteId(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Удалить поездку?</h2>
            <p>Карточка исчезнет со страницы. Изображения и текст на сервере останутся.</p>
            <div className="form-actions form-actions--end">
              <button onClick={() => setDeleteId(null)} className="btn-link">Отмена</button>
              <button onClick={() => onDelete(deleteId)} className="btn">Удалить</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
