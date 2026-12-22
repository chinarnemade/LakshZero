import useAuthStore from '../store/auth'
import * as api from '../lib/api'

export function useAuth() {
  const { user, isAuthenticated, isLoading, needsOnboarding, setAuth, clearAuth, setLoading } = useAuthStore()

  /** Returns { needsOnboarding }. Throws the axios error so pages can show it. */
  const login = async (email, password, remember = true) => {
    setLoading(true)
    try {
      const { data } = await api.login(email, password)
      setAuth(data.user, data.access_token, data.refresh_token, data.needs_onboarding, remember)
      return { needsOnboarding: data.needs_onboarding }
    } finally {
      setLoading(false)
    }
  }

  /** After a sign-up code is accepted the user is logged in (kept on this device). */
  const acceptTokens = (data) => setAuth(data.user, data.access_token, data.refresh_token, data.needs_onboarding, true)

  const logout = async () => {
    try { await api.logout() } catch { /* still clear locally */ }
    clearAuth()
  }

  return { user, isAuthenticated, isLoading, needsOnboarding, login, logout, acceptTokens }
}

export default useAuth
