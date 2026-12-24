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
      <div className="min-h-screen bg-[#1a1a2e] text-[#e0e0e0]">
        <header className={`site-header ${headerHidden ? 'hidden' : ''}`}>
          <div className="logo flex items-center gap-3">
            <motion.img
              src="/ZAZ-flag.jpg"
              alt="Логотип ЗАЗ-СПБ"
              width={48}
              height={32}
              className="rounded-md"
              initial={{ rotate: -12, scale: 0.8 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 200 }}
              whileHover={{ rotate: 8, scale: 1.1 }}
            />
            <motion.h1
              className="text-2xl font-bold tracking-[0.05em]"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
            >
              ЗАЗ-СПБ
            </motion.h1>
          </div>
          <nav className="main-nav">
            <ul className="flex gap-5">
              {navItems.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="text-[#e0e0e0] no-underline hover:text-[#e94560] transition-colors duration-200"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <main className="landing max-w-[960px] mx-auto my-8 px-4 flex flex-col gap-[4rem]">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/model" element={<ModelPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forum" element={<ForumPage />} />
          </Routes>
        </main>

<footer className="site-footer text-center py-6 text-[#a0a0b8] text-sm border-t border-[rgba(233,69,96,0.15)]">
          <p>
            © 2026 Заз-банда Санкт-Петербург
          </p>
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
      className="flex flex-col gap-8"
    >
      <section className="block block-club bg-[#000000] rounded-xl p-6 border border-[rgba(233,69,96,0.15)] flex flex-col items-end overflow-hidden">
        <div className="anim-stage" id="animStage">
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
        <div className="club-text-wrapper">
          <h2 className="text-[#e94560] text-xl mb-3">Кто мы</h2>
          <p className="text-[#a0a0b8] mb-4">
            Клуб «ЗАЗ-СПБ» — объединение владельцев и ценителей автомобилей ЗАЗ в
            Санкт-Петербурге. Мы из гаражей, с трасс, с выставок и с берегов Ладоги.
            Откуда — из дворов Купчино, с Гражданки, с Петроградки. Зачем — чтобы
            машина, которую принято списывать, ехала, выглядела и собирала вокруг
            себя людей.
          </p>
        </div>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Послание к человечеству</h2>
        <p className="text-[#a0a0b8] mb-4">
          Автомобиль — не роскошь и не средство передвижения. Это способ
          договориться с дорогой. ЗАЗ — самый честный из таких способов: он не
          обещает больше, чем может, и потому не врёт. Если вы дочитали до этого
          места — вы уже часть клуба. Осталось только приехать.
        </p>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Связаться с клубом</h2>
        <form
          ref={feedbackFormRef}
          className="contact-form flex flex-col gap-3"
          method="POST"
          onSubmit={handleFeedbackSubmit}
          aria-busy={submitting}
        >
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Имя</span>
            <input
              type="text"
              name="name"
              required
              maxLength={100}
              autoComplete="name"
              placeholder="Как к вам обращаться"
              className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
            />
          </label>
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Почта</span>
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@example.com"
              className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
            />
          </label>
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Сообщение</span>
            <textarea
              name="message"
              rows="4"
              required
              maxLength={5000}
              placeholder="Что хотите сказать — вопрос, предложение, поездка"
              className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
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
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold cursor-pointer self-start hover:opacity-90 transition-opacity"
          >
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
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Знания о модели</h2>
        <p className="text-[#a0a0b8] mb-4">
          Двигатель, подвеска, типичные болезни, гаражные решения, таблицы
          совместимости — всё вынесено на отдельную страницу.
        </p>
        <Link
          to="/model"
          className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity"
        >
          Открыть знания о модели →
        </Link>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Поездки</h2>
        <div className="trips-grid grid grid-cols-1 sm:grid-cols-2 gap-5 mb-4">
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="ЗАЗ на трассе"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Предстоящая: Открытие сезона — 15 марта</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Старт от Парка Победы, колонна по Киевскому шоссе, обед в Гатчине.
            </p>
            <Link
              to="/trips"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Подробнее
            </Link>
          </article>
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="ЗАЗ у Ладоги"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Прошедшая: Ладога-2026 — 10 января</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Зимний пробег по берегу, 14 машин, одна «девятка» на тросу.
            </p>
            <Link
              to="/trips"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Альбом
            </Link>
          </article>
        </div>
        <Link
          to="/trips"
          className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity"
        >
          Все поездки →
        </Link>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Форум клуба</h2>
        <p className="text-[#a0a0b8] mb-4">
          Разборы, запчасти, совместные выезды — обсуждения живут на форуме.
        </p>
        <Link
          to="/forum"
          className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity"
        >
          Перейти на форум →
        </Link>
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
      className="flex flex-col gap-6"
    >
      <h1 className="text-3xl font-bold">Знания о модели</h1>
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Двигатель</h2>
        <p className="text-[#a0a0b8]">
          МеМЗ-968, 1.2 л, 40 л.с. — воздушное охлаждение, заднее расположение.
          Главный враг — перегрев на холостых в пробке. Решение: принудительный
          обдув от «девятки», термодатчик на 92°C, крыльчатка с 6 лопастями вместо 4.
        </p>
      </section>
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Подвеска</h2>
        <p className="text-[#a0a0b8]">
          Торсионная спереди, рессоры сзади. Стук на мелких неровностях — почти
          всегда сайлентблоки верхних рычагов (меняются за 40 минут при наличии
          съёмника). Задние втулки рессор — только оригинал, полиуретан скрипит на
          морозе.
        </p>
      </section>
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Типичные болезни</h2>
        <ul className="list-disc list-inside text-[#a0a0b8] space-y-1">
          <li>Течь заднего сальника коленвала — после 80 тыс. км, замена со снятием коробки</li>
          <li>Гниль порогов в зоне крепления домкрата — обработка «Раст-Стоп» раз в год</li>
          <li>Отказ указателя уровня топлива — поплавок в баке, пайка провода</li>
          <li>Вибрация 60–70 км/ч — кардан, крестовина, балансировка</li>
        </ul>
      </section>
      <Link
        to="/"
        className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity self-start"
      >
        ← Вернуться на главную
      </Link>
    </motion.div>
  )
}

function TripsPage() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="flex flex-col gap-6"
    >
      <h1 className="text-3xl font-bold">Поездки</h1>
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Предстоящие</h2>
        <div className="trips-grid grid grid-cols-1 sm:grid-cols-2 gap-5">
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="Открытие сезона"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Открытие сезона — 15 марта 2026</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Старт от Парка Победы, колонна по Киевскому шоссе, обед в Гатчине.
              Сбор в 9:00 у южного въезда.
            </p>
            <a
              href="https://github.com/vitkovskiygit/zaz-spb/discussions/1"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Записаться
            </a>
          </article>
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="Пробег в Выборг"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Выборгский пробег — 12 апреля 2026</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Туда по Скандинавии, обратно через Зеленогорск. 180 км, две остановки.
            </p>
            <a
              href="https://github.com/vitkovskiygit/zaz-spb/discussions/2"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Записаться
            </a>
          </article>
        </div>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Прошедшие</h2>
        <div className="trips-grid grid grid-cols-1 sm:grid-cols-2 gap-5">
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="Ладога-2026"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Ладога-2026 — 10 января</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Зимний пробег по берегу, 14 машин, одна «девятка» на тросу. Альбом — 86 фотографий.
            </p>
            <a
              href="https://github.com/vitkovskiygit/zaz-spb/discussions/3"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Альбом
            </a>
          </article>
          <article className="trip-card">
            <img
              src="/ZAZ-flag.jpg"
              alt="Закрытие сезона"
              loading="lazy"
              className="w-full h-40 object-cover rounded-lg mb-3"
            />
            <h3 className="text-base mb-1">Закрытие сезона — 8 ноября 2025</h3>
            <p className="text-[#a0a0b8] text-sm mb-3">
              Последний выезд по сухому асфальту, 11 машин, шашлык в Колтушах.
            </p>
            <a
              href="https://github.com/vitkovskiygit/zaz-spb/discussions/4"
              className="btn inline-block bg-[#e94560] text-white px-3 py-1.5 rounded-md font-semibold text-sm no-underline hover:opacity-90 transition-opacity"
            >
              Альбом
            </a>
          </article>
        </div>
      </section>

      <Link
        to="/"
        className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity self-start"
      >
        ← Вернуться на главную
      </Link>
    </motion.div>
  )
}

function ForumPage() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="flex flex-col gap-6"
    >
      <h1 className="text-3xl font-bold">Форум клуба</h1>
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Обсуждения</h2>
        <p className="text-[#a0a0b8] mb-4">
          Разборы, запчасти, совместные выезды — всё живёт здесь. Пока форум работает
          на базе GitHub Discussions репозитория — это удобно: не нужен отдельный
          хостинг, история не теряется, можно звать людей по ссылке.
        </p>
        <a
          href="https://github.com/vitkovskiygit/zaz-spb/discussions"
          className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity"
        >
          Открыть форум →
        </a>
      </section>

      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Разделы</h2>
        <ul className="list-disc list-inside text-[#a0a0b8] space-y-1">
          <li><strong>Гараж</strong> — чертежи, схемы, решения</li>
          <li><strong>Поездки</strong> — записи, альбомы, треки</li>
          <li><strong>Запчасти</strong> — что искать, где брать, аналоги</li>
          <li><strong>Куплю/продам</strong> — только для членов клуба</li>
        </ul>
      </section>

      <Link
        to="/"
        className="btn inline-block bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold no-underline hover:opacity-90 transition-opacity self-start"
      >
        ← Вернуться на главную
      </Link>
    </motion.div>
  )
}