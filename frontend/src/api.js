// API client: JSON in/out, bearer token, one shared refresh on 401.
// shortcut: tokens in localStorage are readable by any script on the page (XSS); fine for a lab, use httpOnly cookies in production.

const ACCESS = 'sg.access'
const REFRESH = 'sg.refresh'

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === 'string' ? detail : `Request failed (${status})`)
    this.status = status
    this.detail = detail
  }
}

let lostCb = null
export const onSessionLost = (cb) => { lostCb = cb }
export const hasSession = () => localStorage.getItem(REFRESH) !== null

export function clearSession() {
  localStorage.removeItem(ACCESS)
  localStorage.removeItem(REFRESH)
}

function store(tokens) {
  localStorage.setItem(ACCESS, tokens.access_token)
  localStorage.setItem(REFRESH, tokens.refresh_token)
}

async function request(path, method, body) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = localStorage.getItem(ACCESS)
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch('/api' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return { res, data: null }
  const data = await res.json().catch(() => null)
  return { res, data }
}

const fail = (res, data) => new ApiError(res.status, data?.detail ?? res.statusText)

// Refresh tokens are single-use, so parallel 401s must share one refresh call.
let refreshing = null
function refresh() {
  refreshing ??= (async () => {
    const { res, data } = await request('/auth/refresh', 'POST', { refresh_token: localStorage.getItem(REFRESH) })
    if (!res.ok) throw fail(res, data)
    store(data)
  })().finally(() => { refreshing = null })
  return refreshing
}

const NO_REFRESH = new Set(['/auth/login', '/auth/refresh', '/auth/logout'])

export async function api(path, { method = 'GET', body } = {}) {
  let { res, data } = await request(path, method, body)
  if (res.status === 401 && hasSession() && !NO_REFRESH.has(path)) {
    try {
      await refresh()
    } catch {
      clearSession()
      lostCb?.()
      throw new ApiError(401, 'Your session has expired. Log in again.')
    }
    ;({ res, data } = await request(path, method, body))
  }
  if (!res.ok) throw fail(res, data)
  return data
}

export async function login(username, password) {
  store(await api('/auth/login', { method: 'POST', body: { username, password } }))
}

export async function logout() {
  const refresh_token = localStorage.getItem(REFRESH)
  if (refresh_token) await api('/auth/logout', { method: 'POST', body: { refresh_token } }).catch(() => {})
  clearSession()
}

// Map a FastAPI error to { field: message, _form: message }.
export function fieldErrors(err) {
  if (!(err instanceof ApiError)) return { _form: 'Network error. Check your connection and try again.' }
  if (err.status === 401 && err.detail === 'Invalid username or password') return { _form: 'Wrong username or password' }
  if (err.status === 403 && err.detail === 'User is blocked') return { _form: 'This account is blocked' }
  if (Array.isArray(err.detail)) {
    const out = {}
    for (const { loc = [], msg = '' } of err.detail) {
      const key = loc.length > 1 ? loc[loc.length - 1] : '_form'
      const text = msg.replace(/^Value error, /, '')
      out[key] ??= text.charAt(0).toUpperCase() + text.slice(1)
    }
    return out
  }
  return { _form: typeof err.detail === 'string' ? err.detail : err.message }
}

// The API stores UTC but SQLite drops the zone, so "2026-12-02T11:09:00" arrives without "Z".
// The browser would read that as local time; treat a zone-less time as UTC.
export const apiDate = (iso) => new Date(/(Z|[+-]\d\d:\d\d)$/i.test(iso) ? iso : iso + 'Z')
