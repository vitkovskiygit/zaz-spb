import { createContext, useContext, useEffect, useState, useCallback } from 'react'

const TOKEN_KEY = 'token'
const AuthContext = createContext(null)

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) } catch (e) { return null }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(readToken)
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    try { localStorage.removeItem(TOKEN_KEY) } catch (e) {}
    setToken(null)
    setUser(null)
  }, [])

  const check = useCallback(async () => {
    const t = readToken()
    if (!t) { setUser(null); setLoading(false); return }
    try {
      const res = await fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + t } })
      if (res.status === 401) { logout(); return }
      const data = await res.json()
      setToken(t)
      setUser(data.user || null)
    } catch (e) {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [logout])

  // login = логин + пароль (учётные данные хранятся в БД, см. server.js /api/auth/login)
  const login = useCallback(async (loginName, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: loginName, password }),
    })
    if (res.status === 401) return { ok: false, error: 'unauthorized' }
    const data = await res.json()
    try { localStorage.setItem(TOKEN_KEY, data.token) } catch (e) {}
    setToken(data.token || null)
    setUser(data.user || null)
    return { ok: true }
  }, [])

  useEffect(() => { check() }, [check])

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, check }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}