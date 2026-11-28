import { useEffect } from 'react'
import { Mail } from 'lucide-react'
import Button from '../Button.jsx'
import { ABOUT } from '../../lib/credits.js'

export default function AboutDialog({ open, onClose }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-900/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center gap-4">
          <img src="/LogoCoagroVet.png" alt="" className="h-14 w-auto" />
          <div>
            <h2 id="about-title" className="text-lg font-extrabold text-navy-700">{ABOUT.name}</h2>
            <p className="text-sm text-muted">{ABOUT.tagline}</p>
            <p className="text-xs text-muted">Versión {ABOUT.version}</p>
          </div>
        </div>

        <p className="mt-4 text-sm text-ink/80">{ABOUT.description}</p>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">Desarrolladores</h3>
        <ul className="mt-2 divide-y divide-black/5">
          {ABOUT.team.map((p) => (
            <li key={p.email} className="py-3">
              <p className="text-sm font-semibold text-navy-700">{p.name}</p>
              <a
                href={`mailto:${p.email}`}
                className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand-orange-dark hover:underline"
              >
                <Mail size={14} aria-hidden /> {p.email}
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-black/5 pt-4">
          <p className="text-xs text-muted">© {ABOUT.year} {ABOUT.name}</p>
          <Button variant="ghost" onClick={onClose} autoFocus>Cerrar</Button>
        </div>
      </div>
    </div>
  )
}