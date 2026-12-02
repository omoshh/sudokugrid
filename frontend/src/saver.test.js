import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSaver } from './saver.js'

function spy() {
  const calls = []
  const fn = async (s) => { calls.push(s) }
  return { fn, calls }
}

test('debounces to the newest state', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = spy()
  const saver = createSaver(s.fn, 1000)
  saver.schedule('a')
  saver.schedule('b')
  t.mock.timers.tick(999)
  assert.deepEqual(s.calls, [])
  t.mock.timers.tick(1)
  await saver.flush() // nothing pending: waits for the running save
  assert.deepEqual(s.calls, ['b'])
})

test('flush sends pending state immediately', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = spy()
  const saver = createSaver(s.fn, 1000)
  saver.schedule('a')
  await saver.flush()
  assert.deepEqual(s.calls, ['a'])
  t.mock.timers.tick(1000)
  assert.deepEqual(s.calls, ['a'])
})

test('flush with nothing pending does not call save', async () => {
  const s = spy()
  await createSaver(s.fn, 1000).flush()
  assert.deepEqual(s.calls, [])
})

test('cancel drops the pending state', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = spy()
  const saver = createSaver(s.fn, 1000)
  saver.schedule('a')
  saver.cancel()
  t.mock.timers.tick(1000)
  assert.deepEqual(s.calls, [])
})
