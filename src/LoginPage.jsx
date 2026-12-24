import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function LoginPage() {
  const [loginName, setLoginName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const res = await login(loginName, password)
    setLoading(false)
    if (res.ok) {
      navigate('/trips', { replace: true })
    } else {
      setError('Неверный логин или пароль')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#1a1a2e]">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 w-[320px]">
        <h1 className="text-[#e94560] text-xl font-bold text-center">Вход</h1>
        <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
          <span>Логин</span>
          <input
            type="text"
            value={loginName}
            onChange={e => setLoginName(e.target.value)}
            className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
            autoFocus
            autoComplete="username"
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-[#a0a0b8] text-sm">
          <span>Пароль</span>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="bg-[#1a1a2e] border border-[rgba(233,69,96,0.25)] text-[#e0e0e0] px-3 py-2 rounded-md text-base"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="text-[#e94560] text-sm">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="bg-[#e94560] text-white px-4 py-2 rounded-md font-semibold cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {loading ? 'Вход...' : 'Войти'}
        </button>
      </form>
    </div>
  )
}