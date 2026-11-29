// ============================================================
// SESIÓN
// Hoy se guarda por pestaña (sessionStorage): así puedes probar con dos usuarios
// abriendo dos pestañas.
//
// TODO API: con el backend la sesión es el token que devuelve POST /auth/login.
//   - Guardar { token, user } aquí y exponer getToken() para el cliente HTTP.
//   - Ya no se valida contra la lista de usuarios: si el token vence o la cuenta
//     se elimina, el servidor responde 401 y se cierra la sesión.
// ============================================================

import { readUsers } from './mock/accounts.js'

const SESSION_KEY = 'coagrovet:session'

// Devuelve { id, name, role, loginId } o null si no hay sesión válida.
export function getSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY))
    if (!s) return null
    return readUsers().some((u) => u.id === s.id) ? s : null // MOCK: la cuenta debe seguir existiendo
  } catch {
    return null
  }
}

export const saveSession = (session) => sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))

export const clearSession = () => sessionStorage.removeItem(SESSION_KEY)
