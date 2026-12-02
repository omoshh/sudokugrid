import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import PuzzleFilters from '../components/PuzzleFilters.jsx'
import { api } from '../api.js'
import './Puzzles.css'

const LEVELS = ['easy', 'medium', 'hard']

// Filters and page live in the URL, so reload and Back keep them.
export function useFilterParams() {
  const [params, setParams] = useSearchParams()
  const size = Number(params.get('size'))
  const filters = {
    difficulty: LEVELS.includes(params.get('difficulty')) ? params.get('difficulty') : '',
    title: params.get('title') ?? '',
    size: [6, 12, 18, 24, 30].includes(size) ? size : 12,
  }
  const page = Math.max(1, Number(params.get('page')) || 1)
  const update = (f, p = 1) => {
    const next = {}
    if (f.difficulty) next.difficulty = f.difficulty
    if (f.title) next.title = f.title
    if (f.size !== 12) next.size = f.size
    if (p > 1) next.page = p
    setParams(next, { replace: true })
  }
  return { filters, page, update }
}

export function usePuzzlePage(filters, page) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const { difficulty, title, size } = filters

  const reload = useCallback(() => {
    const q = new URLSearchParams({ page, size })
    if (difficulty) q.set('difficulty', difficulty)
    if (title.trim()) q.set('title', title.trim())
    setState((s) => ({ ...s, loading: true, error: null }))
    let live = true
    api('/puzzles?' + q)
      .then((data) => live && setState({ data, loading: false, error: null }))
      .catch((error) => live && setState({ data: null, loading: false, error }))
    return () => (live = false)
  }, [difficulty, title, size, page])

  useEffect(reload, [reload])
  return { ...state, reload }
}

export function MiniGrid({ givens }) {
  return (
    <div className="mini-grid" aria-hidden>
      {givens.split('').map((v, i) => <span key={i} className={v !== '0' ? 'on' : ''} />)}
    </div>
  )
}

export function Pager({ page, total, size, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size))
  return (
    <nav className="pager" aria-label="Pages">
      <button className="btn ghost small" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} aria-hidden /> Previous</button>
      <span>Page {page} of {pages}</span>
      <button className="btn ghost small" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next <ChevronRight size={18} aria-hidden /></button>
    </nav>
  )
}

export default function Puzzles() {
  const { filters, page, update } = useFilterParams()
  const { data, loading, error, reload } = usePuzzlePage(filters, page)
  const givenCount = (g) => g.replaceAll('0', '').length

  return (
    <section className="page puzzles">
      <h1 className="page-title">Puzzles</h1>

      <PuzzleFilters value={filters} onChange={(f) => update(f)} />

      <div aria-live="polite">
        {loading && !data && (
          <div className="puzzle-list">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" />)}</div>
        )}
        {error && (
          <div className="empty">
            <p>The puzzles did not load. Check that the API is running, then try again.</p>
            <button className="btn" onClick={reload}><RotateCcw size={18} aria-hidden /> Try again</button>
          </div>
        )}
        {data && data.items.length === 0 && (
          <div className="empty"><p>No puzzles match these filters. Clear the title or choose all levels.</p></div>
        )}
        {data && data.items.length > 0 && (
          <>
            <p className="muted result-count">{data.total} puzzles found</p>
            <ul className="puzzle-list">
              {data.items.map((p) => (
                <li key={p.id}>
                  <Link to={`/puzzles/${p.id}`} className="puzzle-card card lift">
                    <MiniGrid givens={p.givens} />
                    <div>
                      <h3>{p.title}</h3>
                      <span className={`pill ${p.difficulty}`}>{p.difficulty}</span>
                      <p className="muted">{givenCount(p.givens)} given digits</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pager page={page} total={data.total} size={filters.size} onPage={(p) => update(filters, p)} />
          </>
        )}
      </div>
    </section>
  )
}
