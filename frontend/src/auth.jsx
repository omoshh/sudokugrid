import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api, hasSession, login, logout, onSessionLost } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  const reload = useCallback(async () => {
    if (!hasSession()) return setUser(null)
    try {
      setUser(await api('/auth/me'))
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    // no navigation here: the Play page keeps its grid when the session is lost
    onSessionLost(() => setUser(null))
    reload().finally(() => setReady(true))
  }, [reload])

  const signIn = useCallback(async (username, password) => {
    await login(username, password)
    await reload()
  }, [reload])

  const signOut = useCallback(async () => {
    await logout()
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, ready, signIn, signOut, reload }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

// UX only: the API enforces every permission.
export function RequireUser({ children }) {
  const { user, ready } = useAuth()
  if (!ready) return null
  return user ? children : <Navigate to="/login" replace />
}

export function RequireAdmin({ children }) {
  const { user, ready } = useAuth()
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace />
  return user.role === 'admin' ? children : <Navigate to="/puzzles" replace />
}
