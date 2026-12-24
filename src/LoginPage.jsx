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
    <div className="page">
      <section className="login-page">
        <div className="wrap">
          <form onSubmit={onSubmit} className="contact-form login-form">
            <p className="kick">Доступ</p>
            <h1>Вход</h1>
            <label>
              <span>Логин</span>
              <input
                type="text"
                value={loginName}
                onChange={e => setLoginName(e.target.value)}
                autoFocus
                autoComplete="username"
                required
              />
            </label>
            <label>
              <span>Пароль</span>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" disabled={loading} className="btn">
              {loading ? 'Вход...' : 'Войти'}
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}
