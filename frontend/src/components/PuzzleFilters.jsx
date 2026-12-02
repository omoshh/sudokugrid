import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'

// value: { difficulty: '' | 'easy' | 'medium' | 'hard', title: string, size: number }
export default function PuzzleFilters({ value, onChange }) {
  const [title, setTitle] = useState(value.title)

  useEffect(() => setTitle(value.title), [value.title])
  useEffect(() => {
    if (title === value.title) return
    const t = setTimeout(() => onChange({ ...value, title }), 300)
    return () => clearTimeout(t)
  }, [title]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form className="filters card" role="search" onSubmit={(e) => e.preventDefault()}>
      <div className="filter">
        <label htmlFor="f-difficulty">Difficulty</label>
        <select id="f-difficulty" value={value.difficulty} onChange={(e) => onChange({ ...value, difficulty: e.target.value })}>
          <option value="">All levels</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>
      <div className="filter grow">
        <label htmlFor="f-title">Title</label>
        <div className="search-box">
          <Search size={18} aria-hidden />
          <input id="f-title" type="search" placeholder="For example, Easy #3" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
        </div>
      </div>
      <div className="filter">
        <label htmlFor="f-size">Per page: <strong>{value.size}</strong></label>
        <input id="f-size" type="range" min={6} max={30} step={6} value={value.size} onChange={(e) => onChange({ ...value, size: Number(e.target.value) })} />
      </div>
    </form>
  )
}
