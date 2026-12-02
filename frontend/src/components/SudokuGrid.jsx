import { useEffect, useMemo, useRef } from 'react'
import { peers } from '../sudoku.js'
import './SudokuGrid.css'

const MOVES = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }

export default function SudokuGrid({ givens, grid, wrong = new Set(), selected, onSelect, onInput, readOnly, solved, shake }) {
  const refs = useRef([])
  const near = useMemo(() => (selected == null ? new Set() : peers(selected)), [selected])
  const focusInside = useRef(false)

  // keep keyboard focus on the selected cell when it moves by arrow keys
  useEffect(() => {
    if (focusInside.current && selected != null) refs.current[selected]?.focus()
  }, [selected])

  function onKeyDown(e) {
    if (selected == null) return
    if (e.key in MOVES) {
      e.preventDefault()
      const r = Math.floor(selected / 9), c = selected % 9
      const d = MOVES[e.key]
      if ((d === -1 && c === 0) || (d === 1 && c === 8) || (d === -9 && r === 0) || (d === 9 && r === 8)) return
      onSelect(selected + d)
    } else if (!readOnly && /^[1-9]$/.test(e.key)) {
      onInput(e.key)
    } else if (!readOnly && ['0', 'Backspace', 'Delete'].includes(e.key)) {
      e.preventDefault()
      onInput('0')
    }
  }

  const rows = []
  for (let r = 0; r < 9; r++) {
    const cells = []
    for (let c = 0; c < 9; c++) {
      const i = r * 9 + c
      const v = grid[i]
      const given = givens[i] !== '0'
      const cls = [
        'cell',
        given ? 'given' : 'mine',
        i === selected && 'selected',
        near.has(i) && 'near',
        selected != null && v !== '0' && grid[selected] === v && i !== selected && 'same',
        wrong.has(i) && 'wrong',
        c % 3 === 2 && c < 8 && 'box-r',
        r % 3 === 2 && r < 8 && 'box-b',
      ].filter(Boolean).join(' ')
      cells.push(
        <button
          key={i}
          ref={(el) => (refs.current[i] = el)}
          type="button"
          role="gridcell"
          className={cls}
          style={{ '--d': `${(r + c) * 30}ms` }}
          tabIndex={i === (selected ?? 0) ? 0 : -1}
          aria-selected={i === selected}
          aria-label={`Row ${r + 1}, column ${c + 1}, ${v === '0' ? 'empty' : v}${given ? ', given' : ''}${wrong.has(i) ? ', wrong' : ''}`}
          onClick={() => onSelect(i)}
        >
          {v === '0' ? '' : v}
        </button>,
      )
    }
    rows.push(<div role="row" key={r} className="grid-row">{cells}</div>)
  }

  return (
    <div
      role="grid"
      aria-label="Sudoku board"
      aria-readonly={readOnly || undefined}
      className={`board ${solved ? 'solved' : ''} ${shake ? 'shake' : ''}`}
      onKeyDown={onKeyDown}
      onFocus={() => (focusInside.current = true)}
      onBlur={() => (focusInside.current = false)}
    >
      {rows}
    </div>
  )
}
