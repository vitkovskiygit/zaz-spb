import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import './index.css'

const navItems = [
  { to: '/', label: 'Главная' },
  { to: '/model', label: 'Знания о модели' },
  { to: '/trips', label: 'Поездки' },
  { to: '/forum', label: 'Форум' },
]

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#1a1a2e] text-[#e0e0e0]">
        {/* Header */}
        <header className="site-header flex items-center justify-between px-6 py-4 border-b-2 border-[#e94560] bg-[#16213e]">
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

        {/* Main content with route transitions */}
        <main className="landing max-w-[960px] mx-auto my-8 px-4 flex flex-col gap-8">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/model" element={<ModelPage />} />
            <Route path="/trips" element={<TripsPage />} />
            <Route path="/forum" element={<ForumPage />} />
          </Routes>
        </main>

        <footer className="site-footer text-center py-6 text-[#a0a0b8] text-sm border-t border-[rgba(233,69,96,0.15)]">
          <p>
            © 2026 ЗАЗ-СПБ ·{' '}
            <a
              href="https://github.com/vitkovskiygit/zaz-spb"
              className="text-[#e94560] no-underline"
            >
              репозиторий
            </a>
          </p>
        </footer>
      </div>
    </BrowserRouter>
  )
}

function HomePage() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="flex flex-col gap-8"
    >
      {/* 1. Представление клуба */}
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Кто мы</h2>
        <p className="text-[#a0a0b8] mb-4">
          Клуб «ЗАЗ-СПБ» — объединение владельцев и ценителей автомобилей ЗАЗ в
          Санкт-Петербурге. Мы из гаражей, с трасс, с выставок и с берегов Ладоги.
          Откуда — из дворов Купчино, с Гражданки, с Петроградки. Зачем — чтобы
          машина, которую принято списывать, ехала, выглядела и собирала вокруг
          себя людей.
        </p>
      </section>

      {/* 2. Послание к человечеству */}
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Послание к человечеству</h2>
        <p className="text-[#a0a0b8] mb-4">
          Автомобиль — не роскошь и не средство передвижения. Это способ
          договориться с дорогой. ЗАЗ — самый честный из таких способов: он не
          обещает больше, чем может, и потому не врёт. Если вы дочитали до этого
          места — вы уже часть клуба. Осталось только приехать.
        </p>
      </section>

      {/* 3. Форма обратной связи */}
      <section className="block bg-[#16213e] rounded-xl p-6 border border-[rgba(233,69,96,0.15)]">
        <h2 className="text-[#e94560] text-xl mb-3">Связаться с клубом</h2>
        <form
          className="contact-form flex flex-col gap-3"
          action="https://formspree.io/f/xqaqwlee"
          method="POST"
        >
          <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
            <span>Имя</span>
            <input
              type="text"
              name="name"
              required
              placeholder="Как к вам обращаться"
              className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
            />
          </label>
          <label className="flex flex-colomation