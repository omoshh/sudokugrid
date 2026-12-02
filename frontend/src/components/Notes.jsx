import { useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { api, apiDate } from '../api.js'
import './Notes.css'

const fmt = (iso) => apiDate(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })

export default function Notes({ puzzleId, attemptId, currentUserId }) {
  const base = `/puzzles/${puzzleId}/attempts/${attemptId}/comments`
  const [notes, setNotes] = useState([])
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(null) // { id, text }
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    api(base).then((n) => live && setNotes(n)).catch((e) => live && setError(e.message))
    return () => (live = false)
  }, [base])

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(Array.isArray(e.detail) ? e.detail[0].msg : e.message)
    } finally {
      setBusy(false)
    }
  }

  const add = (e) => {
    e.preventDefault()
    run(async () => {
      const n = await api(base, { method: 'POST', body: { text } })
      setNotes((ns) => [...ns, n])
      setText('')
    })
  }

  const saveEdit = (e) => {
    e.preventDefault()
    run(async () => {
      const n = await api(`${base}/${editing.id}`, { method: 'PATCH', body: { text: editing.text } })
      setNotes((ns) => ns.map((x) => (x.id === n.id ? n : x)))
      setEditing(null)
    })
  }

  const remove = (id) =>
    run(async () => {
      await api(`${base}/${id}`, { method: 'DELETE' })
      setNotes((ns) => ns.filter((x) => x.id !== id))
    })

  return (
    <section className="card notes" aria-labelledby="notes-title">
      <h2 id="notes-title">Notes on this attempt</h2>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notes.length === 0 && <p className="muted">No notes yet. Write down a strategy or where you got stuck.</p>}
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            {editing?.id === n.id ? (
              <form onSubmit={saveEdit} className="stack">
                <label className="visually-hidden" htmlFor={`edit-${n.id}`}>Edit note</label>
                <textarea id={`edit-${n.id}`} value={editing.text} maxLength={2000} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
                <div className="row">
                  <button className="btn small" disabled={busy || !editing.text.trim()}>Save note</button>
                  <button type="button" className="btn ghost small" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <p>{n.text}</p>
                <div className="row spread">
                  <small className="muted">{fmt(n.updated_at)}</small>
                  {n.user_id === currentUserId && (
                    <span className="row">
                      <button className="icon-btn" aria-label="Edit note" onClick={() => setEditing({ id: n.id, text: n.text })}><Pencil size={18} /></button>
                      <button className="icon-btn" aria-label="Delete note" disabled={busy} onClick={() => remove(n.id)}><Trash2 size={18} /></button>
                    </span>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="stack">
        <label htmlFor="new-note">New note</label>
        <textarea id="new-note" value={text} maxLength={2000} placeholder="For example: box 5 needs a 7, check column 4" onChange={(e) => setText(e.target.value)} />
        <div className="row spread">
          <small className="muted">{text.length} / 2000</small>
          <button className="btn small" disabled={busy || !text.trim()}>Add note</button>
        </div>
      </form>
    </section>
  )
}
