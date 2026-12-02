import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Grid3x3, LayoutGrid, LogIn, LogOut, Menu, Shield, User, X } from 'lucide-react'

export default function Header({ user, onLogout }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const links = (
    <>
      <NavLink to="/puzzles"><LayoutGrid size={18} aria-hidden /> Puzzles</NavLink>
      {user && <NavLink to="/profile"><User size={18} aria-hidden /> Profile</NavLink>}
      {user?.role === 'admin' && <NavLink to="/admin"><Shield size={18} aria-hidden /> Admin</NavLink>}
    </>
  )

  return (
    <header className="site-header">
      <div className="bar">
        <Link to="/puzzles" className="logo"><Grid3x3 size={26} aria-hidden /> sudokugrid</Link>

        <nav className="nav-pills" aria-label="Main">
          {links}
          {user ? (
            <>
              <span className="user-chip">{user.username}</span>
              <button className="btn ghost small" onClick={onLogout}><LogOut size={16} aria-hidden /> Log out</button>
            </>
          ) : (
            <NavLink to="/login"><LogIn size={18} aria-hidden /> Log in</NavLink>
          )}
        </nav>

        <button
          className="icon-btn menu-toggle"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={26} /> : <Menu size={26} />}
        </button>
      </div>

      {open && (
        <nav id="mobile-menu" className="mobile-menu" aria-label="Main">
          {links}
          {user ? (
            <button className="menu-btn" onClick={onLogout}><LogOut size={22} aria-hidden /> Log out {user.username}</button>
          ) : (
            <NavLink to="/login"><LogIn size={22} aria-hidden /> Log in</NavLink>
          )}
        </nav>
      )}
    </header>
  )
}
