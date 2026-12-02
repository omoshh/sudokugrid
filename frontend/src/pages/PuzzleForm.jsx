import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Save } from 'lucide-react'
import Field from '../components/Field.jsx'
import { AdminNav } from './AdminPuzzles.jsx'
import { api, fieldErrors } from '../api.js'
import { isGrid, normalizeGrid } from '../sudoku.js'
import './Admin.css'

const LEVELS = ['easy', 'medium', 'hard']

function Preview({ value, label }) {
  const cells = value.padEnd(81, ' ').slice(0, 81).split('')
  return (
    <div className="grid-preview" role="img" aria-label={label}>
      {cells.map((c, i) => <span key={i}>{c === '0' || c === ' ' ? '' : c}</span>)}
    </div>
  )
}

function GridField({ name, label, value, onChange, error, hint }) {
  const count = value.length
  return (
    <div className="grid-field">
      <Field label={label} name={name} error={error} hint={hint ?? 'Paste 81 digits, row by row. Use 0 or . for empty cells. Spaces and line breaks are ignored.'}>
        <textarea id={name} name={name} rows={4} spellCheck={false} value={value} onChange={(e) => onChange(normalizeGrid(e.target.value))} />
      </Field>
      <div className="grid-side">
        <Preview value={value} label={`${label} preview`} />
        <small className={count === 81 ? 'count ok' : 'count'}>{count} of 81 digits</small>
      </div>
    </div>
  )
}

export default function PuzzleForm() {
  const { id } = useParams()
  const editing = id !== undefined
  const navigate = useNavigate()
  const [original, setOriginal] = useState(null)
  const [form, setForm] = useState({ title: '', difficulty: 'easy', givens: '', solution: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!editing) return
    api(`/puzzles/${id}`)
      .then((p) => {
        setOriginal(p)
        setForm({ title: p.title, difficulty: p.difficulty, givens: '', solution: '' })
      })
      .catch((e) => setErrors({ _form: e.message }))
  }, [editing, id])

  function validate() {
    const e = {}
    if (!form.title.trim()) e.title = 'Enter a title'
    else if (form.title.trim().length > 100) e.title = 'Use at most 100 characters'
    const both = form.givens || form.solution || !editing
    if (both) {
      if (!isGrid(form.givens)) e.givens = 'Enter exactly 81 digits'
      if (!isGrid(form.solution)) e.solution = 'Enter exactly 81 digits'
      else if (form.solution.includes('0')) e.solution = 'The solution cannot have empty cells'
    }
    if (editing && !form.givens !== !form.solution) e._form = 'Change the givens and the solution together, or leave both empty.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    const local = validate()
    setErrors(local)
    if (Object.keys(local).length) return
    const body = {}
    if (!editing || form.title.trim() !== original.title) body.title = form.title.trim()
    if (!editing || form.difficulty !== original.difficulty) body.difficulty = form.difficulty
    if (form.givens) Object.assign(body, { givens: form.givens, solution: form.solution })
    if (editing && !Object.keys(body).length) return setErrors({ _form: 'Nothing to save. Change a field first.' })
    setBusy(true)
    try {
      const p = await api(editing ? `/puzzles/${id}` : '/puzzles', { method: editing ? 'PATCH' : 'POST', body })
      navigate(`/admin/puzzles?title=${encodeURIComponent(p.title)}`)
    } catch (err) {
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
  }

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <section className="page admin">
      <AdminNav />
      <h1>{editing ? `Edit ${original?.title ?? 'puzzle'}` : 'New puzzle'}</h1>
      <form className="card stack puzzle-form" onSubmit={submit} noValidate>
        {errors._form && <div className="form-error" role="alert">{errors._form}</div>}
        <Field label="Title" name="title" error={errors.title}>
          <input id="title" name="title" maxLength={100} value={form.title} onChange={(e) => set('title')(e.target.value)} />
        </Field>
        <fieldset className="segmented">
          <legend>Difficulty</legend>
          {LEVELS.map((d) => (
            <label key={d}>
              <input type="radio" name="difficulty" value={d} checked={form.difficulty === d} onChange={() => set('difficulty')(d)} />
              <span>{d}</span>
            </label>
          ))}
        </fieldset>
        {editing && original && (
          <div className="current-grid">
            <strong>Current givens</strong>
            <Preview value={original.givens} label="Current givens" />
          </div>
        )}
        <GridField name="givens" label={editing ? 'New givens' : 'Givens'} value={form.givens} onChange={set('givens')} error={errors.givens}
          hint={editing ? 'Leave empty to keep the current grid. To change it, enter new givens and the full solution.' : undefined} />
        <GridField name="solution" label={editing ? 'New solution' : 'Solution'} value={form.solution} onChange={set('solution')} error={errors.solution}
          hint="The completed grid: 81 digits from 1 to 9. The server checks that it is valid and keeps the givens." />
        <div className="row">
          <button className="btn" disabled={busy}><Save size={18} aria-hidden /> {busy ? 'Saving' : editing ? 'Save puzzle' : 'Create puzzle'}</button>
          <Link className="btn ghost" to="/admin/puzzles">Cancel</Link>
        </div>
      </form>
    </section>
  )
}
