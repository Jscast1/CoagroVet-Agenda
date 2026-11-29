// MOCK · reglas que con el backend real aplica el servidor leyendo el token.
// No las copies al backend como están: el servidor nunca debe confiar en el navegador.

import { getSession } from '../session.js'

// Quién realiza la acción
export const actor = () => {
  const s = getSession()
  return { id: s?.id ?? null, name: s?.name ?? 'Desconocido' }
}

export function requireAdmin() {
  if (getSession()?.role !== 'admin') throw new Error('Solo el administrador puede hacer esto')
}
