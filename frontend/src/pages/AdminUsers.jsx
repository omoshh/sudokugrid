import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import Toggle from '../components/Toggle.jsx'
import { AdminNav } from './AdminPuzzles.jsx'
import { api, apiDate } from '../api.js'
import { useAuth } from '../auth.jsx'
import './Admin.css'

const day = (iso) => apiDate(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
const SELF = "You can't change your own account here"

export default function AdminUsers() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState(null)
  const [error, setError] = useState(null)
  const [rowBusy, setRowBusy] = useState({}) // id -> true
  const [rowError, setRowError] = useState({}) // id -> message
  const [target, setTarget] = useState(null)

  useEffect(() => {
    api('/users').then(setUsers).catch((e) => setError(e.message))
  }, [])

  async function patch(u, change) {
    setRowBusy((b) => ({ ...b, [u.id]: true }))
    setRowError((r) => ({ ...r, [u.id]: null }))
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, ...change } : x))) // optimistic
    try {
      const saved = await api(`/users/${u.id}`, { method: 'PATCH', body: change })
      setUsers((us) => us.map((x) => (x.id === u.id ? saved : x)))
    } catch (e) {
      setUsers((us) => us.map((x) => (x.id === u.id ? u : x))) // back to the old value
      setRowError((r) => ({ ...r, [u.id]: `Not saved: ${e.message}` }))
    } finally {
      setRowBusy((b) => ({ ...b, [u.id]: false }))
    }
  }

  async function remove() {
    const u = target
    setTarget(null)
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' })
      setUsers((us) => us.filter((x) => x.id !== u.id))
    } catch (e) {
      setRowError((r) => ({ ...r, [u.id]: `Not deleted: ${e.message}` }))
    }
  }

  return (
    <section className="page admin">
      <AdminNav />
      <div className="admin-head"><h1>Users</h1></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!users && !error && <div className="skeleton" />}
      {users && (
        <table className="data-table">
          <thead>
            <tr><th>Username</th><th>Email</th><th>Role</th><th>Blocked</th><th>Joined</th><th><span className="visually-hidden">Actions</span></th></tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const self = u.id === me.id
              const busy = !!rowBusy[u.id]
              return (
                <tr key={u.id}>
                  <td data-label="Username"><span><strong>{u.username}</strong>{self && <span className="muted"> (you)</span>}</span></td>
                  <td data-label="Email" className="email">{u.email}</td>
                  <td data-label="Role">
                    <label className="visually-hidden" htmlFor={`role-${u.id}`}>Role of {u.username}</label>
                    <select id={`role-${u.id}`} value={u.role} disabled={self || busy} title={self ? SELF : undefined}
                      onChange={(e) => patch(u, { role: e.target.value })}>
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td data-label="Blocked">
                    <span title={self ? SELF : undefined}>
                      <Toggle checked={u.is_blocked} label={`Block ${u.username}`} disabled={self || busy} onChange={(v) => patch(u, { is_blocked: v })} />
                    </span>
                  </td>
                  <td data-label="Joined">{day(u.created_at)}</td>
                  <td className="actions">
                    {rowError[u.id] && <span className="row-error" role="alert">{rowError[u.id]}</span>}
                    <button className="icon-btn" disabled={self || busy} title={self ? SELF : undefined} aria-label={`Delete ${u.username}`} onClick={() => setTarget(u)}>
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <Modal open={!!target} onClose={() => setTarget(null)} title="Delete this user?">
        <p>{target && <>{target.username} and all of their attempts and notes are deleted. You cannot undo this.</>}</p>
        <div className="modal-actions">
          <button className="btn ghost" onClick={() => setTarget(null)}>Keep user</button>
          <button className="btn danger" onClick={remove}><Trash2 size={18} aria-hidden /> Delete user</button>
        </div>
      </Modal>
    </section>
  )
}
