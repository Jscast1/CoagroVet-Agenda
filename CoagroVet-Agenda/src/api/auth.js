// ============================================================
// AUTENTICACIÓN
//   POST /auth/login            { username, password, role } -> { token, user }
//   POST /auth/logout           -> 204
//   GET  /me                    -> perfil de la cuenta actual (sin contraseña)
//   POST /admin/verify-password { password } -> 200 | 401 (el bloqueo por intentos va en el servidor)
//
// Hoy las contraseñas viven en el navegador y NO son seguras. En producción las valida
// y las guarda cifradas el backend (bcrypt o argon2); aquí nunca deben aparecer.
// ============================================================

import { clearSession, getSession, saveSession } from './session.js'
import { readLog, readUsers, writeLog } from './mock/accounts.js'
import { requireAdmin } from './mock/guards.js'
import { wait } from './mock/store.js'

export { getSession }

// role: 'admin' | 'employee'. Devuelve la sesión { id, name, role, loginId }.
export async function login(username, password, role) {
  await wait(300)
  const user = readUsers().find(
    (u) => u.username === username.trim().toLowerCase() && u.password === password && u.role === role
  )
  if (!user) throw new Error('Usuario o contraseña incorrectos')

  const loginId = `log_${Date.now()}`
  const session = { id: user.id, name: user.name, role: user.role, loginId }
  saveSession(session)

  // Registro de accesos (para el informe del administrador)
  writeLog([
    ...readLog(),
    { id: loginId, userId: user.id, name: user.name, role: user.role, loginAt: new Date().toISOString(), logoutAt: null },
  ])
  return session
}

export function logout() {
  const session = getSession()
  if (session) {
    writeLog(readLog().map((e) => (e.id === session.loginId ? { ...e, logoutAt: new Date().toISOString() } : e)))
  }
  clearSession()
}

// Datos de la cuenta con la que se inició sesión. Nunca incluye la contraseña.
export async function getMyProfile() {
  await wait(100)
  const session = getSession()
  if (!session) throw new Error('Tu sesión ya no es válida')
  const user = readUsers().find((u) => u.id === session.id)
  if (!user) throw new Error('No se encontró tu cuenta')
  const { password, ...safe } = user
  const current = readLog().find((e) => e.id === session.loginId)
  return { ...safe, sessionSince: current?.loginAt ?? null }
}

// Confirma que quien pide una acción delicada es el administrador, con su propia contraseña.
// Lo usan: eliminar clientes y expedientes, y ver o editar cuentas de empleados.
let failedAttempts = 0
let lockedUntil = 0 // MOCK: con el backend el bloqueo por intentos lo aplica el servidor

export async function verifyAdminPassword(password) {
  requireAdmin()
  await wait(300)
  if (Date.now() < lockedUntil) {
    const secs = Math.ceil((lockedUntil - Date.now()) / 1000)
    throw new Error(`Demasiados intentos. Espera ${secs} segundos`)
  }
  const admin = readUsers().find((u) => u.id === getSession().id)
  if (!admin || admin.password !== password) {
    failedAttempts += 1
    if (failedAttempts >= 5) {
      lockedUntil = Date.now() + 60000
      failedAttempts = 0
    }
    throw new Error('Contraseña incorrecta')
  }
  failedAttempts = 0
}
