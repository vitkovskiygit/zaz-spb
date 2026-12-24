import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import './index.css'
import './anim.css'
import LoginPage from './LoginPage'
import TripsPage from './TripsPage'

const navItems = [
  { to: '/', label: 'Главная' },
  { to: '/model', label: 'Знания о модели' },
  { to: '/trips', label: 'Поездки' },
  { to: '/forum', label: 'Форум' },
]

export default function App() {
  const [headerHidden, setHeaderHidden] = useState(false)
  const lastScrollY = useRef(0)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setHeaderHidden(y > 60 && y > lastScrollY.current)
      lastScrollY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <BrowserRouter>
      <div className="app-shell">
        <header className={`site-header ${headerHidden ? 'hidden' : ''}`}>
          <div className="wrap site-header__inner">
            <div className="logo">
              <motion.img
                src="/ZAZ-flag.jpg"
                alt="Логотип ЗАЗ-СПБ"
                width={48}
                height={32}
                initial={{ rotate: -12, scale: 0.8 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 200 }}
                whileHover={{ rotate: 8, scale: 1.1 }}
              />
              <motion.span
                className="logo__text"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 }}
              >
                ЗАЗ-СПБ
              </motion.span>
            </div>
            <nav className="main-nav" aria-label="Основная навигация">
              <ul>
                {navItems.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className="nav-link">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>

        <main className="landing">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/model" element={<ModelPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forum" element={<ForumPage />} />
          </Routes>
        </main>

        <footer className="site-footer">
          <div className="wrap site-footer__inner">
            <p>© 2026 Заз-банда Санкт-Петербург</p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

function HomePage() {
  const feedbackFormRef = useRef<HTMLFormElement>(null)
  const submittingRef = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackStatus, setFeedbackStatus] = useState<{ type: '' | 'success' | 'error'; message: string }>({
    type: '',
    message: '',
  })

  async function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setFeedbackStatus({ type: '', message: '' })
    try {
      const formData = new FormData(event.currentTarget)
      const payload = {
        name: String(formData.get('name') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        message: String(formData.get('message') || '').trim(),
        website: String(formData.get('website') || '').trim(),
      }
      const response = await fetch('api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.ok) {
        setFeedbackStatus({
          type: 'error',
          message: result?.error || 'Не удалось отправить сообщение. Попробуйте позже.',
        })
        return
      }
      feedbackFormRef.current?.reset()
      setFeedbackStatus({
        type: 'success',
        message: result.message || 'Спасибо! Сообщение отправлено.',
      })
    } catch {
      setFeedbackStatus({
        type: 'error',
        message: 'Не удалось отправить сообщение. Проверьте соединение и попробуйте ещё раз.',
      })
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="page home"
    >
      <section className="hero">
        <div className="anim-stage hero__scene" id="animStage">
          <div className="anim-bg" role="img" aria-label="Плакат: зубчатая вспышка, буквы ZAZ и BAND, дуговая надпись САНКТ-ПЕТЕРБУРГ"></div>
          <div className="anim-car-pos" id="carPos">
            <div className="anim-car-fly" id="carFly">
              <img className="anim-car" id="carImg" src="/anim/zaz-car-alpha.png" alt="Мультяшный ЗАЗ-965" />
              <div className="anim-hood" id="hood" aria-hidden="true">
                <img src="/anim/zaz-car-alpha.png" alt="" />
              </div>
              <div className="anim-smoke" aria-hidden="true">
                <span className="anim-puff"></span>
                <span className="anim-puff"></span>
                <span className="anim-puff"></span>
                <span className="anim-puff"></span>
              </div>
            </div>
          </div>
        </div>
        <div className="hero__shade" aria-hidden="true"></div>
        <div className="wrap hero__inner">
          <p className="kick">Клуб любителей ЗАЗ · Санкт-Петербург</p>
          <h1>ЗАЗ-СПБ</h1>
          <p className="hero-sub">
            Клуб «ЗАЗ-СПБ» — объединение владельцев и ценителей автомобилей ЗАЗ
            в Санкт-Петербурге.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">01 — Манифест</p>
              <h2>Послание к человечеству</h2>
            </div>
            <div className="section-detail">
              <p className="pull">Автомобиль — не роскошь и не средство передвижения.</p>
              <p className="lede">
                Это способ договориться с дорогой. ЗАЗ — самый честный из таких
                способов: он не обещает больше, чем может, и потому не врёт. Если вы
                дочитали до этого места — вы уже часть клуба. Осталось только приехать.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">02 — Контакт</p>
              <h2>Связаться с клубом</h2>
              <p className="body">
                Напишите нам — вопрос, предложение или идея совместной поездки.
              </p>
            </div>
            <div className="section-detail">
              <form
                ref={feedbackFormRef}
                className="contact-form"
                method="POST"
                onSubmit={handleFeedbackSubmit}
                aria-busy={submitting}
              >
                <label>
                  <span>Имя</span>
                  <input
                    type="text"
                    name="name"
                    required
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Как к вам обращаться"
                  />
                </label>
                <label>
                  <span>Почта</span>
                  <input
                    type="email"
                    name="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  <span>Сообщение</span>
                  <textarea
                    name="message"
                    rows={4}
                    required
                    maxLength={5000}
                    placeholder="Что хотите сказать — вопрос, предложение, поездка"
                  />
                </label>
                <div className="contact-form__hp" aria-hidden="true">
                  <label>
                    <span>Не заполняйте это поле</span>
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      defaultValue=""
                    />
                  </label>
                </div>
                <button type="submit" disabled={submitting} className="btn">
                  {submitting ? 'Отправляем…' : 'Отправить'}
                </button>
                {feedbackStatus.message && (
                  <p
                    className={`contact-form__status contact-form__status--${feedbackStatus.type}`}
                    role={feedbackStatus.type === 'error' ? 'alert' : 'status'}
                    aria-live="polite"
                  >
                    {feedbackStatus.message}
                  </p>
                )}
              </form>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">03 — Гараж</p>
              <h2>Знания о модели</h2>
              <p className="body">
                Двигатель, подвеска, типичные болезни, гаражные решения, таблицы
                совместимости — всё вынесено на отдельную страницу.
              </p>
              <Link to="/model" className="btn">
                Открыть знания о модели →
              </Link>
            </div>
            <figure className="bleed section-media">
              <img
                src="/hero-zaz-red-v2.jpg"
                alt="ЗАЗ-965 на фоне яркой вспышки"
              />
            </figure>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">04 — Календарь</p>
              <h2>Поездки</h2>
              <p className="body">
                Ближайшие выезды клуба и архив прошлых поездок.
              </p>
              <Link to="/trips" className="btn">
                Все поездки →
              </Link>
            </div>
            <div className="section-media trips-grid">
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="ЗАЗ на трассе"
                  className="trip-card__media"
                />
                <h3>Предстоящая: Открытие сезона — 15 марта</h3>
                <p>
                  Старт от Парка Победы, колонна по Киевскому шоссе, обед в Гатчине.
                </p>
                <Link to="/trips" className="btn">
                  Подробнее
                </Link>
              </article>
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="ЗАЗ у Ладоги"
                  className="trip-card__media"
                />
                <h3>Прошедшая: Ладога-2026 — 10 января</h3>
                <p>
                  Зимний пробег по берегу, 14 машин, одна «девятка» на тросу.
                </p>
                <Link to="/trips" className="btn">
                  Альбом
                </Link>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">05 — Общение</p>
              <h2>Форум клуба</h2>
              <p className="body">
                Разборы, запчасти, совместные выезды — обсуждения живут на форуме.
              </p>
              <Link to="/forum" className="btn">
                Перейти на форум →
              </Link>
            </div>
            <div className="section-media idx">
              <div>
                <i>01</i>
                <b>Гараж</b>
                <span>Чертежи, схемы, решения</span>
              </div>
              <div>
                <i>02</i>
                <b>Поездки</b>
                <span>Записи, альбомы, треки</span>
              </div>
              <div>
                <i>03</i>
                <b>Запчасти</b>
                <span>Что искать, где брать, аналоги</span>
              </div>
              <div>
                <i>04</i>
                <b>Куплю/продам</b>
                <span>Только для членов клуба</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  )
}

function ModelPage() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="page"
    >
      <section className="page-head">
        <div className="wrap">
          <p className="kick">Справочник</p>
          <h1>Знания о модели</h1>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">01 — Силовая установка</p>
              <h2>Двигатель</h2>
            </div>
            <div className="section-detail">
              <p className="body">
                МеМЗ-968, 1.2 л, 40 л.с. — воздушное охлаждение, заднее расположение.
                Главный враг — перегрев на холостых в пробке. Решение: принудительный
                обдув от «девятки», термодатчик на 92°C, крыльчатка с 6 лопастями вместо 4.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">02 — Ходовая часть</p>
              <h2>Подвеска</h2>
            </div>
            <div className="section-detail">
              <p className="body">
                Торсионная спереди, рессоры сзади. Стук на мелких неровностях — почти
                всегда сайлентблоки верхних рычагов (меняются за 40 минут при наличии
                съёмника). Задние втулки рессор — только оригинал, полиуретан скрипит на
                морозе.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">03 — Опыт владельцев</p>
              <h2>Типичные болезни</h2>
            </div>
            <div className="section-detail">
              <ul className="dash-list">
                <li>Течь заднего сальника коленвала — после 80 тыс. км, замена со снятием коробки</li>
                <li>Гниль порогов в зоне крепления домкрата — обработка «Раст-Стоп» раз в год</li>
                <li>Отказ указателя уровня топлива — поплавок в баке, пайка провода</li>
                <li>Вибрация 60–70 км/ч — кардан, крестовина, балансировка</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap page-actions">
        <Link to="/" className="btn">
          ← Вернуться на главную
        </Link>
      </div>
    </motion.div>
  )
}

function TripsPage() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="page"
    >
      <section className="page-head">
        <div className="wrap">
          <p className="kick">Календарь клуба</p>
          <h1>Поездки</h1>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid section-grid--lead">
            <div className="section-copy">
              <p className="kick">01 — Впереди</p>
              <h2>Предстоящие</h2>
            </div>
            <div className="section-detail trips-grid">
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="Открытие сезона"
                  loading="lazy"
                  className="trip-card__media"
                />
                <h3>Открытие сезона — 15 марта 2026</h3>
                <p>
                  Старт от Парка Победы, колонна по Киевскому шоссе, обед в Гатчине.
                  Сбор в 9:00 у южного въезда.
                </p>
                <a
                  href="https://github.com/vitkovskiygit/zaz-spb/discussions/1"
                  className="btn"
                >
                  Записаться
                </a>
              </article>
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="Пробег в Выборг"
                  loading="lazy"
                  className="trip-card__media"
                />
                <h3>Выборгский пробег — 12 апреля 2026</h3>
                <p>
                  Туда по Скандинавии, обратно через Зеленогорск. 180 км, две остановки.
                </p>
                <a
                  href="https://github.com/vitkovskiygit/zaz-spb/discussions/2"
                  className="btn"
                >
                  Записаться
                </a>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid section-grid--lead">
            <div className="section-copy">
              <p className="kick">02 — Архив</p>
              <h2>Прошедшие</h2>
            </div>
            <div className="section-detail trips-grid">
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="Ладога-2026"
                  loading="lazy"
                  className="trip-card__media"
                />
                <h3>Ладога-2026 — 10 января</h3>
                <p>
                  Зимний пробег по берегу, 14 машин, одна «девятка» на тросу. Альбом — 86 фотографий.
                </p>
                <a
                  href="https://github.com/vitkovskiygit/zaz-spb/discussions/3"
                  className="btn"
                >
                  Альбом
                </a>
              </article>
              <article className="trip-card">
                <img
                  src="/ZAZ-flag.jpg"
                  alt="Закрытие сезона"
                  loading="lazy"
                  className="trip-card__media"
                />
                <h3>Закрытие сезона — 8 ноября 2025</h3>
                <p>
                  Последний выезд по сухому асфальту, 11 машин, шашлык в Колтушах.
                </p>
                <a
                  href="https://github.com/vitkovskiygit/zaz-spb/discussions/4"
                  className="btn"
                >
                  Альбом
                </a>
              </article>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap page-actions">
        <Link to="/" className="btn">
          ← Вернуться на главную
        </Link>
      </div>
    </motion.div>
  )
}

function ForumPage() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="page"
    >
      <section className="page-head">
        <div className="wrap">
          <p className="kick">Сообщество</p>
          <h1>Форум клуба</h1>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">01 — Где общаемся</p>
              <h2>Обсуждения</h2>
            </div>
            <div className="section-detail">
              <p className="body">
                Разборы, запчасти, совместные выезды — всё живёт здесь. Пока форум работает
                на базе GitHub Discussions репозитория — это удобно: не нужен отдельный
                хостинг, история не теряется, можно звать людей по ссылке.
              </p>
              <a
                href="https://github.com/vitkovskiygit/zaz-spb/discussions"
                className="btn"
              >
                Открыть форум →
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="section-grid">
            <div className="section-copy">
              <p className="kick">02 — Темы</p>
              <h2>Разделы</h2>
            </div>
            <div className="section-detail">
              <ul className="idx">
                <li>
                  <i>01</i>
                  <b>Гараж</b>
                  <span>Чертежи, схемы, решения</span>
                </li>
                <li>
                  <i>02</i>
                  <b>Поездки</b>
                  <span>Записи, альбомы, треки</span>
                </li>
                <li>
                  <i>03</i>
                  <b>Запчасти</b>
                  <span>Что искать, где брать, аналоги</span>
                </li>
                <li>
                  <i>04</i>
                  <b>Куплю/продам</b>
                  <span>Только для членов клуба</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap page-actions">
        <Link to="/" className="btn">
          ← Вернуться на главную
        </Link>
      </div>
    </motion.div>
  )
}
