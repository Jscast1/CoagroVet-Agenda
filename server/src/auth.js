import { createHash, randomBytes } from 'node:crypto'
import { one, query } from './db.js'
import { ApiError } from './utils.js'

export const hashToken = (token) => createHash('sha256').update(token).digest('hex')
export const newToken = () => randomBytes(32).toString('base64url')

// Exige una sesión vigente. Deja el usuario en req.user
export async function requireUser(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  const user = token && await one(
    `select u.id, u.name, u.role, s.id as session_id
       from vet.sessions s join vet.users u on u.id = s.user_id
      where s.token_hash = $1 and s.ended_at is null and s.expires_at > now()
        and u.active and u.role = s.role`,
    [hashToken(token)],
  )
  if (!user) throw new ApiError('Tu sesión ya no es válida', 401)
  req.user = user
  next()
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw new ApiError('Solo el administrador puede hacer esto', 403)
  next()
}

// Confirma la contraseña del administrador conectado. Tras 5 fallos se bloquea 60 segundos.
// Se ejecuta fuera de transacciones para que el contador de intentos se conserve.
export async function verifyPassword(userId, password) {
  const given = typeof password === 'string' ? password.slice(0, 128) : ''
  const row = await one(
    `select ceil(extract(epoch from (locked_until - now())))::int as wait,
            password_hash = extensions.crypt($2, password_hash) as ok
       from vet.users where id = $1`,
    [userId, given],
  )
  if (row.wait > 0) throw new ApiError(`Demasiados intentos. Espera ${row.wait} segundos`, 429)
  if (!given || !row.ok) {
    await query(
      `update vet.users set
         failed_attempts = case when failed_attempts >= 4 then 0 else failed_attempts + 1 end,
         locked_until = case when failed_attempts >= 4 then now() + interval '60 seconds' else locked_until end
       where id = $1`,
      [userId],
    )
    // 403 y no 401: la sesión sigue siendo válida
    throw new ApiError('Contraseña incorrecta', 403)
  }
  await query('update vet.users set failed_attempts = 0 where id = $1', [userId])
}
