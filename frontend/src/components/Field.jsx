import './Field.css'

// Label above, hint and error below. Pass the input as the child, with id={name}.
export default function Field({ label, name, hint, error, children }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="error" role="alert">{error}</small>}
    </div>
  )
}
