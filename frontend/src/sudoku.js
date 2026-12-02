// Grids are 81-char strings, row-major, "0" = empty.

const DIGIT = /^[0-9]$/

export function setCell(grid, givens, i, d) {
  if (!Number.isInteger(i) || i < 0 || i > 80 || !DIGIT.test(d) || givens[i] !== '0') return grid
  return grid.slice(0, i) + d + grid.slice(i + 1)
}

const row = (i) => Math.floor(i / 9)
const col = (i) => i % 9
const box = (i) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3)

export function peers(i) {
  const out = new Set()
  for (let j = 0; j < 81; j++) {
    if (j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))) out.add(j)
  }
  return out
}

const PEERS = Array.from({ length: 81 }, (_, i) => peers(i))

export function conflicts(grid) {
  const out = new Set()
  for (let i = 0; i < 81; i++) {
    if (grid[i] === '0') continue
    for (const j of PEERS[i]) if (grid[j] === grid[i]) out.add(i)
  }
  return out
}

export const normalizeGrid = (text) => text.replace(/\s+/g, '').replaceAll('.', '0')
export const isGrid = (s) => /^[0-9]{81}$/.test(s)

export function formatTime(sec) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
