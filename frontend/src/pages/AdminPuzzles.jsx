import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import PuzzleFilters from '../components/PuzzleFilters.jsx'
import Modal from '../components/Modal.jsx'
import { Pager, useFilterParams, usePuzzlePage } from './Puzzles.jsx'
import { api, apiDate } from '../api.js'
import './Admin.css'

export function AdminNav() {
  return (
    <nav className="admin-nav" aria-label="Admin">
      <NavLink to="/admin/puzzles">Puzzles</NavLink>
      <NavLink to="/admin/users">Users</NavLink>
    </nav>
  )
}

const day = (iso) => apiDate(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

export default function AdminPuzzles() {
  const { filters, page, update } = useFilterParams()
  const { data, error, reload } = usePuzzlePage(filters, page)
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState(null)

  async function remove() {
    setBusy(true)
    try {
      await api(`/puzzles/${target.id}`, { method: 'DELETE' })
      setTarget(null)
      reload()
    } catch (e) {
      setActionError(e.message)
      setTarget(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page admin">
      <AdminNav />
      <div className="row spread admin-head">
        <h1>Puzzles</h1>
        <Link className="btn" to="/admin/puzzles/new"><Plus size={18} aria-hidden /> New puzzle</Link>
      </div>
      <PuzzleFilters value={filters} onChange={(f) => update(f)} />
      {(error || actionError) && <p className="form-error" role="alert">{actionError ?? 'The puzzles did not load. Check that the API is running.'}</p>}
      {data && (
        <>
          <table className="data-table">
            <thead>
              <tr><th>ID</th><th>Title</th><th>Difficulty</th><th>Created</th><th><span className="visually-hidden">Actions</span></th></tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td data-label="ID">{p.id}</td>
                  <td data-label="Title"><Link to={`/puzzles/${p.id}`}>{p.title}</Link></td>
                  <td data-label="Difficulty"><span className={`pill ${p.difficulty}`}>{p.difficulty}</span></td>
                  <td data-label="Created">{day(p.created_at)}</td>
                  <td className="actions">
                    <Link className="icon-btn" to={`/admin/puzzles/${p.id}/edit`} aria-label={`Edit ${p.title}`}><Pencil size={18} /></Link>
                    <button className="icon-btn" onClick={() => setTarget(p)} aria-label={`Delete ${p.title}`}><Trash2 size={18} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && <p className="empty">No puzzles match these filters.</p>}
          <Pager page={page} total={data.total} size={filters.size} onPage={(p) => update(filters, p)} />
        </>
      )}

      <Modal open={!!target} onClose={() => setTarget(null)} title="Delete this puzzle?">
        <p>{target && <>“{target.title}” and every attempt on it are deleted. You cannot undo this.</>}</p>
        <div className="modal-actions">
          <button className="btn ghost" onClick={() => setTarget(null)}>Keep puzzle</button>
          <button className="btn danger" onClick={remove} disabled={busy}><Trash2 size={18} aria-hidden /> Delete puzzle</button>
        </div>
      </Modal>
    </section>
  )
}
