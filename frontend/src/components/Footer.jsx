import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

export default function Footer({ user }) {
  const [online, setOnline] = useState(null)

  useEffect(() => {
    fetch('/api/puzzles?size=1')
      .then((r) => setOnline(r.ok))
      .catch(() => setOnline(false))
  }, [])

  return (
    <footer className="site-footer">
      <div className="bar">
        <span>sudokugrid, a KTU web lab project</span>
        <span className="api-status" role="status">
          <span className={`api-dot ${online ? 'online' : ''}`} aria-hidden />
          {online === null ? 'Checking API' : online ? 'API online' : 'API offline'}, v2.0
        </span>
        <span>
          {user ? <>Signed in as <strong>{user.username}</strong></> : <>Playing as guest, <Link to="/register">create an account</Link></>}
        </span>
      </div>
    </footer>
  )
}
