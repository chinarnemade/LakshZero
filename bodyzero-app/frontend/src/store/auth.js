import { create } from 'zustand'
import { tokens } from '../lib/api'

const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: !!tokens.get('access_token'),
  isLoading: false,
  needsOnboarding: false,

  setAuth: (user, accessToken, refreshToken, needsOnboarding = false, remember = true) => {
    tokens.set(accessToken, refreshToken, remember)
    set({ user, isAuthenticated: true, needsOnboarding: !!needsOnboarding })
  },
  clearAuth: () => {
    tokens.clear()
    set({ user: null, isAuthenticated: false, needsOnboarding: false })
  },
  setLoading: (isLoading) => set({ isLoading }),
  setUser: (user) => set({ user }),
  setNeedsOnboarding: (needsOnboarding) => set({ needsOnboarding }),
}))

export default useAuthStore
