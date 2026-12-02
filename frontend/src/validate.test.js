import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateAccount } from './validate.js'

const ok = { username: 'neo_42', email: 'a@b.co', password: 'secret123', confirm: 'secret123' }

test('valid account has no errors', () => assert.deepEqual(validateAccount(ok), {}))
test('username rules', () => {
  assert.ok(validateAccount({ ...ok, username: 'ab' }).username)
  assert.ok(validateAccount({ ...ok, username: 'bad name' }).username)
})
test('email rule', () => assert.ok(validateAccount({ ...ok, email: 'nope' }).email))
test('password length and confirm', () => {
  assert.ok(validateAccount({ ...ok, password: 'short', confirm: 'short' }).password)
  assert.ok(validateAccount({ ...ok, confirm: 'other123' }).confirm)
})
test('empty optional password is skipped', () => {
  assert.deepEqual(validateAccount({ ...ok, password: '', confirm: '' }, { passwordRequired: false }), {})
})
