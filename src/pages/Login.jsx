import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import Button from '../components/Button.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import AboutDialog from '../components/layout/AboutDialog.jsx'
import { inputClass } from '../components/agendar/Field.jsx'

export default function Login() {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await signIn(username, password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-full place-items-center bg-navy-700 p-4">
      <div className="w-full max-w-sm">
        <form onSubmit={handleSubmit} className="rounded-2xl bg-white p-7 shadow-xl">
          <img src="/LogoCoagroVet.png" alt="Coagro Vet" className="mx-auto h-16 w-auto" />
          <h1 className="mt-4 text-center text-xl font-extrabold text-navy-700">Iniciar sesión</h1>
          <p className="mb-5 text-center text-sm text-muted">Sistema de citas Coagro Vet</p>

          <label className="block">
            <span className="text-sm font-semibold text-navy-700">Usuario</span>
            <input
              className={inputClass}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </label>

          <div className="mt-4">
            <label htmlFor="login-password" className="text-sm font-semibold text-navy-700">Contraseña</label>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}.</p>}

          <Button type="submit" disabled={loading} className="mt-5 w-full">
            {loading ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setAboutOpen(true)}
          className="mx-auto mt-4 flex items-center gap-1.5 text-xs text-white/70 transition-colors hover:text-white"
        >
          <Info size={14} aria-hidden /> Acerca de
        </button>
      </div>

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}