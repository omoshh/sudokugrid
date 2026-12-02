import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setCell, conflicts, peers, normalizeGrid, isGrid, formatTime } from './sudoku.js'

const G = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'

test('setCell ignores givens and bad input', () => {
  assert.equal(setCell(G, G, 0, '9'), G)
  assert.equal(setCell(G, G, 2, 'x'), G)
  assert.equal(setCell(G, G, 81, '1'), G)
  assert.equal(setCell(G, G, 2, '4')[2], '4')
  assert.equal(setCell(setCell(G, G, 2, '4'), G, 2, '0')[2], '0')
})

test('conflicts finds row, column and box duplicates', () => {
  assert.deepEqual([...conflicts(setCell(G, G, 2, '5'))].sort((a, b) => a - b), [0, 2])
  assert.ok(conflicts(setCell(G, G, 10, '9')).has(10))
  assert.equal(conflicts(G).size, 0)
})

test('peers has 20 cells', () => {
  assert.equal(peers(40).size, 20)
  assert.ok(!peers(40).has(40))
})

test('normalizeGrid', () => {
  assert.equal(normalizeGrid('53..7....\n6..195...\n' + '0'.repeat(63)), '530070000600195000' + '0'.repeat(63))
  assert.ok(isGrid(normalizeGrid(' 1 '.repeat(81))))
  assert.ok(!isGrid('123'))
})

test('formatTime', () => {
  assert.equal(formatTime(0), '00:00')
  assert.equal(formatTime(252), '04:12')
  assert.equal(formatTime(3725), '1:02:05')
})
