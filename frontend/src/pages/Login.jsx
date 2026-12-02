import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import Field from '../components/Field.jsx'
import { fieldErrors } from '../api.js'
import { useAuth } from '../auth.jsx'
import './Auth.css'

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const from = useLocation().state?.from
  const [form, setForm] = useState({ username: '', password: '' })
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await signIn(form.username.trim(), form.password)
      navigate(typeof from === 'string' && from.startsWith('/') ? from : '/puzzles')
    } catch (err) {
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page auth">
      <form className="card auth-card stack" onSubmit={submit} noValidate>
        <h1>Log in</h1>
        <p className="muted">Your progress is saved to your account, so you can continue on any device.</p>
        {errors._form && <div className="form-error" role="alert">{errors._form}</div>}
        <Field label="Username" name="username" error={errors.username}>
          <input id="username" name="username" autoComplete="username" required value={form.username} onChange={set} />
        </Field>
        <Field label="Password" name="password" error={errors.password}>
          <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={set} />
        </Field>
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
        <button className="btn" disabled={busy || !form.username || !form.password}><LogIn size={18} aria-hidden /> {busy ? 'Logging in' : 'Log in'}</button>
        <p className="muted">No account yet? <Link to="/register">Create an account</Link></p>
      </form>
    </section>
  )
}
