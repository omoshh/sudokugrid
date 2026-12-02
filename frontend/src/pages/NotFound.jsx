import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="page empty">
      <h1>This page is not on the grid</h1>
      <p style={{ margin: '0 auto 1.5em' }}>The address may be wrong, or the page was removed.</p>
      <Link className="btn" to="/puzzles">Go to puzzles</Link>
    </section>
  )
}
