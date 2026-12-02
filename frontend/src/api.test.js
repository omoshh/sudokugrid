import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// minimal localStorage for node
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}

const { api, ApiError, fieldErrors, login, onSessionLost } = await import('./api.js')

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

// fetch stub: handler(url, init) returns a Response; records every call
let calls
function stubFetch(handler) {
  calls = []
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init })
    return handler(url, init)
  }
}

beforeEach(() => {
  store.clear()
  onSessionLost(null)
})

test('adds bearer token and parses JSON', async () => {
  store.set('sg.access', 'A1')
  stubFetch(() => json(200, { ok: 1 }))
  assert.deepEqual(await api('/auth/me'), { ok: 1 })
  assert.equal(calls[0].url, '/api/auth/me')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer A1')
})

test('sends JSON body with method', async () => {
  stubFetch(() => json(201, { id: 3 }))
  await api('/users', { method: 'POST', body: { username: 'x' } })
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.body, '{"username":"x"}')
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json')
})

test('204 returns null', async () => {
  stubFetch(() => new Response(null, { status: 204 }))
  assert.equal(await api('/puzzles/1', { method: 'DELETE' }), null)
})

test('non-2xx throws ApiError with status and detail', async () => {
  stubFetch(() => json(404, { detail: 'Puzzle not found' }))
  await assert.rejects(api('/puzzles/999'), (e) => e instanceof ApiError && e.status === 404 && e.detail === 'Puzzle not found')
})

test('refresh then retry', async () => {
  store.set('sg.access', 'OLD')
  store.set('sg.refresh', 'R1')
  stubFetch((url, init) => {
    if (url === '/api/auth/refresh') return json(200, { access_token: 'NEW', refresh_token: 'R2', token_type: 'bearer' })
    return init.headers.Authorization === 'Bearer NEW' ? json(200, { me: 1 }) : json(401, { detail: 'expired' })
  })
  assert.deepEqual(await api('/auth/me'), { me: 1 })
  assert.equal(store.get('sg.access'), 'NEW')
  assert.equal(store.get('sg.refresh'), 'R2')
  assert.equal(JSON.parse(calls[1].init.body).refresh_token, 'R1')
})

test('concurrent 401s share one refresh', async () => {
  store.set('sg.access', 'OLD')
  store.set('sg.refresh', 'R1')
  stubFetch(async (url, init) => {
    if (url === '/api/auth/refresh') {
      await new Promise((r) => setTimeout(r, 10))
      return json(200, { access_token: 'NEW', refresh_token: 'R2', token_type: 'bearer' })
    }
    return init.headers.Authorization === 'Bearer NEW' ? json(200, { url }) : json(401, { detail: 'expired' })
  })
  const [a, b] = await Promise.all([api('/a'), api('/b')])
  assert.deepEqual([a.url, b.url], ['/api/a', '/api/b'])
  assert.equal(calls.filter((c) => c.url === '/api/auth/refresh').length, 1)
})

test('refresh failure clears session', async () => {
  store.set('sg.access', 'OLD')
  store.set('sg.refresh', 'BAD')
  let lost = 0
  onSessionLost(() => lost++)
  stubFetch((url) => json(401, { detail: url === '/api/auth/refresh' ? 'Invalid or expired refresh token' : 'expired' }))
  await assert.rejects(api('/auth/me'), (e) => e.status === 401)
  assert.equal(store.has('sg.access'), false)
  assert.equal(store.has('sg.refresh'), false)
  assert.equal(lost, 1)
})

test('login 401 does not try refresh', async () => {
  store.set('sg.refresh', 'R1')
  stubFetch(() => json(401, { detail: 'Invalid username or password' }))
  await assert.rejects(login('demo', 'nope'), (e) => e.status === 401)
  assert.equal(calls.length, 1)
})

test('login stores both tokens', async () => {
  stubFetch(() => json(200, { access_token: 'A', refresh_token: 'R', token_type: 'bearer' }))
  await login('demo', 'demo1234')
  assert.equal(store.get('sg.access'), 'A')
  assert.equal(store.get('sg.refresh'), 'R')
})

test('fieldErrors maps 422 list by last loc', () => {
  const e = new ApiError(422, [{ loc: ['body', 'email'], msg: 'bad' }])
  assert.deepEqual(fieldErrors(e), { email: 'Bad' })
})

test('fieldErrors puts body-level 422 messages on the form', () => {
  const e = new ApiError(422, [{ loc: ['body'], msg: 'Value error, givens do not match solution' }])
  assert.deepEqual(fieldErrors(e), { _form: 'Givens do not match solution' })
})

test('fieldErrors maps blocked user', () => {
  assert.deepEqual(fieldErrors(new ApiError(403, 'User is blocked')), { _form: 'This account is blocked' })
})

test('fieldErrors maps wrong login', () => {
  assert.deepEqual(fieldErrors(new ApiError(401, 'Invalid username or password')), { _form: 'Wrong username or password' })
})

test('fieldErrors passes a string detail through', () => {
  assert.deepEqual(fieldErrors(new ApiError(409, 'Conflicts with an existing resource')), { _form: 'Conflicts with an existing resource' })
})

test('fieldErrors strips the pydantic prefix on field messages', () => {
  const e = new ApiError(422, [{ loc: ['body', 'title'], msg: 'Value error, bad title' }])
  assert.deepEqual(fieldErrors(e), { title: 'Bad title' })
})

test('apiDate reads times without a zone as UTC', async () => {
  const { apiDate } = await import('./api.js')
  assert.equal(apiDate('2026-12-02T11:09:00.123').toISOString(), '2026-12-02T11:09:00.123Z')
  assert.equal(apiDate('2026-12-02T11:09:00Z').toISOString(), '2026-12-02T11:09:00.000Z')
  assert.equal(apiDate('2026-12-02T13:09:00+02:00').toISOString(), '2026-12-02T11:09:00.000Z')
})
