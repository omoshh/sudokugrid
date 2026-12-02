import { Fragment, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MessageSquare, Save, Trash2 } from 'lucide-react'
import Field from '../components/Field.jsx'
import Modal from '../components/Modal.jsx'
import Notes from '../components/Notes.jsx'
import { api, apiDate, fieldErrors } from '../api.js'
import { useAuth } from '../auth.jsx'
import { formatTime } from '../sudoku.js'
import { validateAccount } from '../validate.js'
import './Admin.css' // shared .data-table (cards on phones)
import './Profile.css'

const day = (iso) => apiDate(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
const when = (iso) => apiDate(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' })
// <input type=date> gives "YYYY-MM-DD"; compare in local time, like the dates the user sees
const localDay = (iso) => {
  const d = apiDate(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function AccountForm({ user, onSaved }) {
  const [form, setForm] = useState({ username: user.username, email: user.email, password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = (e) => { setDone(false); setForm({ ...form, [e.target.name]: e.target.value }) }

  async function submit(e) {
    e.preventDefault()
    const local = validateAccount(form, { passwordRequired: false })
    setErrors(local)
    if (Object.keys(local).length) return
    const body = {}
    if (form.username.trim() !== user.username) body.username = form.username.trim()
    if (form.email.trim().toLowerCase() !== user.email) body.email = form.email.trim()
    if (form.password) body.password = form.password
    if (!Object.keys(body).length) return setErrors({ _form: 'Nothing to save. Change a field first.' })
    setBusy(true)
    try {
      await api(`/users/${user.id}`, { method: 'PATCH', body })
      setForm((f) => ({ ...f, password: '', confirm: '' }))
      setDone(true)
      onSaved()
    } catch (err) {
      const fe = fieldErrors(err)
      if (err.status === 409) fe._form = 'This username or email is already taken'
      setErrors(fe)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <h2>Account</h2>
      {errors._form && <div className="form-error" role="alert">{errors._form}</div>}
      {done && <p className="msg-ok" role="status">Changes saved.</p>}
      <Field label="Username" name="username" error={errors.username}>
        <input id="username" name="username" autoComplete="username" value={form.username} onChange={set} />
      </Field>
      <Field label="Email" name="email" error={errors.email}>
        <input id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={set} />
      </Field>
      <Field label="New password" name="password" hint="Leave empty to keep your current password" error={errors.password}>
        <input id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set} />
      </Field>
      {form.password && (
        <Field label="Repeat new password" name="confirm" error={errors.confirm}>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set} />
        </Field>
      )}
      <div><button className="btn" disabled={busy}><Save size={18} aria-hidden /> {busy ? 'Saving' : 'Save changes'}</button></div>
    </form>
  )
}

export default function Profile() {
  const { user, reload, signOut } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [since, setSince] = useState('')
  const [solvedOnly, setSolvedOnly] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [openNotes, setOpenNotes] = useState(null) // attempt id; notes load only when opened

  useEffect(() => {
    let live = true
    api(`/users/${user.id}/profile`)
      .then(async (d) => {
        // the profile only names solved puzzles; fetch the titles of the others once each
        const titles = Object.fromEntries(d.solved_puzzles.map((p) => [p.id, p.title]))
        const missing = [...new Set(d.attempts.map((a) => a.puzzle_id))].filter((id) => !(id in titles))
        const found = await Promise.all(missing.map((id) => api(`/puzzles/${id}`).catch(() => null)))
        for (const p of found) if (p) titles[p.id] = p.title
        if (live) setData({ ...d, titles })
      })
      .catch((e) => live && setError(e.message))
    return () => (live = false)
  }, [user.id])

  async function deleteAccount() {
    setDeleting(true)
    try {
      await api(`/users/${user.id}`, { method: 'DELETE' })
      await signOut()
      navigate('/puzzles')
    } catch (e) {
      setError(e.message)
      setConfirmDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  if (error) return <section className="page empty"><p>{error}</p></section>
  if (!data) return <section className="page"><div className="skeleton" /></section>

  const { stats } = data
  const { titles } = data
  const attempts = data.attempts.filter((a) => (!since || localDay(a.started_at) >= since) && (!solvedOnly || a.is_solved))

  return (
    <section className="page profile">
      <h1>{user.username}</h1>
      <p className="muted">Member since {day(user.created_at)}</p>

      <ul className="stats">
        <li className="card"><strong>{stats.attempts}</strong><span>attempts</span></li>
        <li className="card"><strong>{stats.solved}</strong><span>solved</span></li>
        {['easy', 'medium', 'hard'].map((d) => (
          <li key={d} className="card">
            <strong>{stats.best_seconds[d] == null ? 'none' : formatTime(stats.best_seconds[d])}</strong>
            <span>best {d} time</span>
          </li>
        ))}
      </ul>

      <div className="profile-body">
        <section className="card stack" aria-labelledby="attempts-title">
          <h2 id="attempts-title">Your attempts</h2>
          <div className="row attempt-filters">
            <div className="field-inline">
              <label htmlFor="since">Started on or after</label>
              <input id="since" type="date" value={since} max={localDay(new Date().toISOString())} onChange={(e) => setSince(e.target.value)} />
            </div>
            <label className="check"><input type="checkbox" checked={solvedOnly} onChange={(e) => setSolvedOnly(e.target.checked)} /> Solved only</label>
          </div>
          {attempts.length === 0 ? (
            <p className="muted">
              {data.attempts.length === 0 ? <>No attempts yet. <Link to="/puzzles">Pick a puzzle</Link> to start one.</> : 'No attempts match these filters.'}
            </p>
          ) : (
            <table className="data-table attempts-table">
              <thead>
                <tr><th>Name</th><th>Date started</th><th>Time</th><th>Status</th><th><span className="visually-hidden">Notes</span></th></tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <Fragment key={a.id}>
                    <tr>
                      <td data-label="Name"><Link to={`/puzzles/${a.puzzle_id}`}>{titles[a.puzzle_id] ?? `Puzzle ${a.puzzle_id}`}</Link></td>
                      <td data-label="Date started">{when(a.started_at)}</td>
                      <td data-label="Time" className="num">{formatTime(a.elapsed_seconds)}</td>
                      <td data-label="Status"><span className={`pill ${a.is_solved ? 'ok' : ''}`}>{a.is_solved ? 'solved' : 'in progress'}</span></td>
                      <td className="actions">
                        <button className="btn ghost small" aria-expanded={openNotes === a.id} onClick={() => setOpenNotes(openNotes === a.id ? null : a.id)}>
                          <MessageSquare size={16} aria-hidden /> {openNotes === a.id ? 'Hide notes' : 'Notes'}
                        </button>
                      </td>
                    </tr>
                    {openNotes === a.id && (
                      <tr className="notes-row">
                        <td colSpan={5} className="attempt-notes"><Notes puzzleId={a.puzzle_id} attemptId={a.id} currentUserId={user.id} /></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="stack">
          <AccountForm user={user} onSaved={reload} />
          <section className="card stack danger-zone">
            <h2>Delete account</h2>
            <p className="muted">This removes your account, all your attempts and notes. You cannot undo it.</p>
            <div><button className="btn danger" onClick={() => setConfirmDelete(true)}><Trash2 size={18} aria-hidden /> Delete my account</button></div>
          </section>
        </div>
      </div>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your account?">
        <p>All {stats.attempts} attempts and your notes are deleted with it. You cannot undo this.</p>
        <div className="modal-actions">
          <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep my account</button>
          <button className="btn danger" onClick={deleteAccount} disabled={deleting}><Trash2 size={18} aria-hidden /> Delete account</button>
        </div>
      </Modal>
    </section>
  )
}
