import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import { AuthProvider, RequireAdmin, RequireUser, useAuth } from './auth.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import NotFound from './pages/NotFound.jsx'
import Puzzles from './pages/Puzzles.jsx'
import Play from './pages/Play.jsx'
import Profile from './pages/Profile.jsx'
import AdminPuzzles from './pages/AdminPuzzles.jsx'
import PuzzleForm from './pages/PuzzleForm.jsx'
import AdminUsers from './pages/AdminUsers.jsx'

function Layout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const logout = async () => {
    await signOut()
    navigate('/puzzles')
  }
  return (
    <div className="shell">
      <a className="visually-hidden" href="#main">Skip to content</a>
      <Header user={user} onLogout={logout} />
      <main id="main" className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/puzzles" replace />} />
          <Route path="/puzzles" element={<Puzzles />} />
          <Route path="/puzzles/:id" element={<Play />} />
          <Route path="/profile" element={<RequireUser><Profile /></RequireUser>} />
          <Route path="/admin" element={<Navigate to="/admin/puzzles" replace />} />
          <Route path="/admin/puzzles" element={<RequireAdmin><AdminPuzzles /></RequireAdmin>} />
          <Route path="/admin/puzzles/new" element={<RequireAdmin><PuzzleForm key="new" /></RequireAdmin>} />
          <Route path="/admin/puzzles/:id/edit" element={<RequireAdmin><PuzzleForm key="edit" /></RequireAdmin>} />
          <Route path="/admin/users" element={<RequireAdmin><AdminUsers /></RequireAdmin>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer user={user} />
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Layout />
    </AuthProvider>
  )
}
