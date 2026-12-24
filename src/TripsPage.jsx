import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

const LOGO = '/ZAZ-flag.jpg'

const STATUS_LABEL = {
  'собираемся в поездку': 'Собираемся в поездку',
  'поездка в процессе': 'Поездка в процессе',
  'поездка завершена': 'Поездка завершена',
}
const STATUS_COLOR = {
  'собираемся в поездку': 'text-[#f4d35e]',
  'поездка в процессе': 'text-[#e94560]',
  'поездка завершена': 'text-[#a0a0b8]',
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
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Поездки</h1>
        {user && (
          <button onClick={() => setShowForm(true)} className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity">
            + Добавить поездку
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={onSubmit} className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)] flex flex-col gap-3">
          <h2 className="text-[#e94560] text-xl mb-2">{editId ? 'Редактировать поездку' : 'Новая поездка'}</h2>
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Название *</span>
            <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" required />
          </label>
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Город *</span>
            <input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" required />
          </label>
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Страна (опционально)</span>
            <input value={form.country} onChange={e => setForm(f => ({ ...f, country: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" placeholder="Россия — если пусто, строка «город, страна» не показывается" />
          </label>
          <fieldset className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Дата *</span>
            <div className="flex gap-3 items-center">
              <label className="flex items-center gap-1">
                <input type="radio" name="date_type" value="single" checked={form.date_type === 'single'} onChange={() => setForm(f => ({ ...f, date_type: 'single' }))} />
                Одна дата
              </label>
              <label className="flex items-center gap-1">
                <input type="radio" name="date_type" value="range" checked={form.date_type === 'range'} onChange={() => setForm(f => ({ ...f, date_type: 'range' }))} />
                Диапазон (от — до)
              </label>
            </div>
            {form.date_type === 'single' ? (
              <input type="date" value={form.date_single} onChange={e => setForm(f => ({ ...f, date_single: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" />
            ) : (
              <div className="flex gap-3">
                <input type="date" value={form.date_from} onChange={e => setForm(f => ({ ...f, date_from: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" placeholder="От" />
                <input type="date" value={form.date_to} onChange={e => setForm(f => ({ ...f, date_to: e.target.value }))} className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md" placeholder="До" />
              </div>
            )}
          </fieldset>

          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Альбом (фото/видео) — опционально</span>
            <input type="file" multiple accept="image/*,video/*" ref={fileInput} onChange={onFiles} className="text-[#e0e0e0] text-sm" />
          </label>
          {form.album.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {form.album.map((img, i) => (
                <label key={i} className={`cursor-pointer border-2 rounded-md overflow-hidden w-16 h-16 ${form.preview_url === img.url ? 'border-[#e94560]' : 'border-[rgba(233,69,96,0.25)]'}`}>
                  <input type="radio" name="preview" value={img.url} checked={form.preview_url === img.url} onChange={() => setPreview(img.url)} className="hidden" />
                  <img src={img.url} alt="" className="w-full h-full object-cover" />
                </label>
              ))}
            </div>
          )}
          {form.album.length === 0 && (
            <p className="text-[#a0a0b8] text-xs">Нет изображений — превью будет логотип клуба (без растягивания).</p>
          )}

          <div className="flex gap-3 mt-2">
            <button type="submit" className="bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold cursor-pointer hover:opacity-90 transition-opacity">
              {editId ? 'Сохранить' : 'Добавить'}
            </button>
            <button type="button" onClick={resetForm} className="text-[#a0a0b8] hover:text-[#e0e0e0] transition-colors">Отмена</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-[#a0a0b8]">Загрузка...</p>
      ) : (
        <div className="trips-grid grid grid-cols-1 sm:grid-cols-2 gap-5">
          {trips.map(t => (
            <article key={t.id} className="trip-card bg-[#16213e] rounded-xl p-4 border border-[rgba(233,69,96,0.15)] flex flex-col gap-2">
              <img src={t.preview_url || LOGO} alt={t.title} className="w-full h-40 object-contain rounded-lg bg-[#000]" />
              <h3 className="text-base font-semibold">{t.title}</h3>
              {loc(t) && <p className="text-[#a0a0b8] text-sm">{loc(t)}</p>}
              <p className={`text-sm font-medium ${STATUS_COLOR[t.status] || 'text-[#a0a0b8]'}`}>{STATUS_LABEL[t.status] || t.status}</p>
              {canManage(t) && (
                <div className="flex gap-2 mt-2">
                  <button onClick={() => startEdit(t)} className="text-sm text-[#e94560] hover:underline">Редактировать</button>
                  <button onClick={() => setDeleteId(t.id)} className="text-sm text-[#a0a0b8] hover:underline">Удалить</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setDeleteId(null)}>
          <div className="bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)] max-w-[360px] flex flex-col gap-3" onClick={e => e.stopPropagation()}>
            <h2 className="text-[#e94560] text-lg font-semibold">Удалить поездку?</h2>
            <p className="text-[#a0a0b8] text-sm">Карточка исчезнет со страницы. Изображения и текст на сервере останутся.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteId(null)} className="text-[#a0a0b8] hover:text-[#e0e0e0] transition-colors">Отмена</button>
              <button onClick={() => onDelete(deleteId)} className="bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold cursor-pointer hover:opacity-90 transition-opacity">Удалить</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}