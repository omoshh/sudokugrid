import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import Field from '../components/Field.jsx'
import { api, fieldErrors } from '../api.js'
import { useAuth } from '../auth.jsx'
import { validateAccount } from '../validate.js'
import './Auth.css'

export default function Register() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    const local = validateAccount(form)
    setErrors(local)
    if (Object.keys(local).length) return
    setBusy(true)
    try {
      const username = form.username.trim()
      await api('/users', { method: 'POST', body: { username, email: form.email.trim(), password: form.password } })
      await signIn(username, form.password)
      navigate('/puzzles')
    } catch (err) {
      const fe = fieldErrors(err)
      if (err.status === 409) fe._form = 'This username or email is already taken'
      setErrors(fe)
    } finally {
      setBusy(false)
    }
  }

  const type = show ? 'text' : 'password'
  return (
    <section className="page auth">
      <form className="card auth-card stack" onSubmit={submit} noValidate>
        <h1>Create an account</h1>
        <p className="muted">Save your progress, see your best times and keep notes on each attempt.</p>
        {errors._form && <div className="form-error" role="alert">{errors._form}</div>}
        <Field label="Username" name="username" hint="3 to 32 letters, digits or _" error={errors.username}>
          <input id="username" name="username" autoComplete="username" value={form.username} onChange={set} />
        </Field>
        <Field label="Email" name="email" error={errors.email}>
          <input id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={set} />
        </Field>
        <Field label="Password" name="password" hint="At least 8 characters" error={errors.password}>
          <input id="password" name="password" type={type} autoComplete="new-password" value={form.password} onChange={set} />
        </Field>
        <Field label="Repeat password" name="confirm" error={errors.confirm}>
          <input id="confirm" name="confirm" type={type} autoComplete="new-password" value={form.confirm} onChange={set} />
        </Field>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords</label>
        <button className="btn" disabled={busy}><UserPlus size={18} aria-hidden /> {busy ? 'Creating account' : 'Create account'}</button>
        <p className="muted">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </section>
  )
}
