import axios from 'axios'

// set VITE_API_URL when building for a server (e.g. https://api.example.com); local development uses port 8000
export const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// "Remember me" keeps tokens in localStorage (survives closing the browser); otherwise sessionStorage (this tab only).
export const tokens = {
  get: (k) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  set(access, refresh, remember) {
    tokens.clear()
    const s = remember ? localStorage : sessionStorage
    s.setItem('access_token', access)
    if (refresh) s.setItem('refresh_token', refresh)
  },
  setAccess: (access) =>
    (localStorage.getItem('refresh_token') ? localStorage : sessionStorage).setItem('access_token', access),
  // after a password change: new tokens, kept where the old ones were ("remember me" or this tab only)
  replace: (access, refresh) => tokens.set(access, refresh, !!localStorage.getItem('refresh_token')),
  clear: () => ['access_token', 'refresh_token'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k) }),
}

const api = axios.create({ baseURL: API, headers: { 'Content-Type': 'application/json' } })

api.interceptors.request.use((config) => {
  const t = tokens.get('access_token')
  if (t) config.headers.Authorization = `Bearer ${t}`
  return config
})

// An expired access token (30 min) is renewed once with the refresh token; if that fails, back to login.
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const req = error.config
    const authCall = req?.url?.startsWith('/auth/') && !req.url.startsWith('/auth/me')
    if (error.response?.status === 401 && !req._retry && !authCall) {
      req._retry = true
      const refresh = tokens.get('refresh_token')
      if (refresh) {
        try {
          const r = await axios.post(`${API}/auth/refresh`, { refresh_token: refresh })
          tokens.setAccess(r.data.access_token)
          req.headers.Authorization = `Bearer ${r.data.access_token}`
          return api(req)
        } catch { /* fall through to logout */ }
      }
      tokens.clear()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

/** Readable message from a FastAPI error (plain detail or a list of field errors). */
export function errorText(err, fallback = 'Something went wrong. Please try again.') {
  const d = err?.response?.data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((e) => e.msg.replace(/^Value error, /, '')).join('. ')
  return err?.response ? fallback : 'Cannot reach the server. Is the backend running?'
}

// Auth
export const signup = (email, password) => api.post('/auth/signup', { email, password })
export const verifyOtp = (email, otp, purpose = 'verify') => api.post('/auth/verify-otp', { email, otp, purpose })
export const resendOtp = (email, purpose = 'verify') => api.post('/auth/resend-otp', { email, purpose })
export const login = (email, password) => api.post('/auth/login', { email, password })
export const logout = () => api.post('/auth/logout')
export const getMe = () => api.get('/auth/me')
export const forgotPassword = (email) => api.post('/auth/forgot-password', { email })
export const resetPassword = (email, otp, new_password) => api.post('/auth/reset-password', { email, otp, new_password })
export const changePassword = (current_password, new_password) => api.post('/auth/change-password', { current_password, new_password })
export const deleteAccount = (password) => api.post('/auth/delete-account', { password })

// Athlete
export const getAthleteProfile = () => api.get('/athletes/me')
export const createAthleteProfile = (data) => api.post('/athletes/me', data)
export const updateAthleteProfile = (data) => api.put('/athletes/me', data)
export const savePhysical = (data) => api.post('/athletes/me/physical', data)
export const saveGear = (gear_colours) => api.put('/athletes/me/gear', { gear_colours })

// Sessions
export const getSessions = () => api.get('/sessions')
export const getSession = (folder) => api.get(`/sessions/${encodeURIComponent(folder)}`)
export const getAthletes = () => api.get('/athletes')
export const uploadVideo = (file, onUploadProgress) =>
  api.put(`/uploads/${encodeURIComponent(file.name)}`, file, { headers: { 'Content-Type': 'application/octet-stream' }, onUploadProgress })
export const startRun = (data) => api.post('/sessions', data)
export const runStatus = (folder) => api.get(`/sessions/${encodeURIComponent(folder)}/status`)
export const cancelRun = (folder) => api.post(`/sessions/${encodeURIComponent(folder)}/cancel`)
export const deleteSessionVideo = (folder) => api.delete(`/sessions/${encodeURIComponent(folder)}/video`)
export const deleteSession = (folder) =>
  api.delete(`/sessions/${encodeURIComponent(folder)}`)
export const getRetention = () => api.get('/retention')
export const deleteOldVideo = (name) => api.delete(`/retention/${encodeURIComponent(name)}`)
export const getAudit = () => api.get('/audit')

// Media: <video>/<img> can't send the login header, so they get a 10-minute signed link.
export const mediaToken = (folder) =>
  api.post(`/media/${encodeURIComponent(folder)}/token`).then((r) => r.data.token)

export const mediaUrl = (folder, token, file) =>
  `${API}/media/${encodeURIComponent(folder)}/${file ? `file/${file}` : 'video'}?token=${encodeURIComponent(token)}`

export default api
