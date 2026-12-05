import { Router } from 'express'
import { hashToken, newToken, requireAdmin, requireUser, verifyPassword } from '../auth.js'
import { one, query } from '../db.js'
import { USER_COLUMNS } from '../serializers.js'
import { ApiError, body, iso, text } from '../utils.js'

const router = Router()

// Freno a la fuerza bruta: 5 fallos por IP y usuario = 60 s de espera.
// Vive en memoria: sirve para una sola instancia del servidor.
const failures = new Map()
const wrong = () => new ApiError('Usuario o contraseña incorrectos', 401)

router.post('/auth/login', async (req, res) => {
  const data = body(req)
  const username = text(data, 'username').toLowerCase()
  const password = data.password
  if (!username || typeof password !== 'string' || !password || password.length > 128) throw wrong()

  const key = `${req.ip}|${username}`
  const entry = failures.get(key)
  if (entry?.until > Date.now()) throw new ApiError('Demasiados intentos. Espera un minuto', 429)

  const user = await one(
    `select id, name, role from vet.users
      where username = $1 and active and password_hash = extensions.crypt($2, password_hash)`,
    [username, password],
  )
  if (!user) {
    if (failures.size > 10000) failures.clear()
    const count = (entry?.count ?? 0) + 1
    failures.set(key, count >= 5 ? { count: 0, until: Date.now() + 60000 } : { count })
    throw wrong()
  }
  failures.delete(key)

  const token = newToken()
  const session = await one(
    `insert into vet.sessions (user_id, user_name, role, token_hash, expires_at)
     values ($1, $2, $3, $4, now() + interval '12 hours') returning id`,
    [user.id, user.name, user.role, hashToken(token)],
  )
  res.json({
    token,
    user: { id: String(user.id), name: user.name, role: user.role, loginId: String(session.id) },
  })
})

router.post('/auth/logout', requireUser, async (req, res) => {
  await query('update vet.sessions set ended_at = now() where id = $1', [req.user.session_id])
  res.json({ ok: true })
})

router.get('/me', requireUser, async (req, res) => {
  const me = await one(
    `select ${USER_COLUMNS}, ${iso('s.started_at')} as "sessionSince"
       from vet.users u join vet.sessions s on s.user_id = u.id
      where u.id = $1 and s.id = $2`,
    [req.user.id, req.user.session_id],
  )
  res.json(me)
})

router.post('/admin/verify-password', requireUser, requireAdmin, async (req, res) => {
  await verifyPassword(req.user.id, body(req).password)
  res.json({ ok: true })
})

export default router
