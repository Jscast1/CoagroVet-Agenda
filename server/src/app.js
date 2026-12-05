import express from 'express'
import admin from './routes/admin.js'
import appointments from './routes/appointments.js'
import auth from './routes/auth.js'
import notifications from './routes/notifications.js'
import owners from './routes/owners.js'
import services from './routes/services.js'
import { one } from './db.js'

const ORIGINS = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)

// Restricciones de la base traducidas a mensajes para el usuario
const CONSTRAINTS = {
  appointments_no_overlap: 'Ese horario ya fue ocupado. Elige otra hora',
  owners_dni_norm_key: 'Ya existe un cliente con ese número de identidad',
  users_username_key: 'Ese nombre de usuario ya existe. Elige otro',
  users_dni_activo: 'Ya existe una cuenta con ese número de identidad',
}

export const app = express()
app.disable('x-powered-by')
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))

app.use((req, res, next) => {
  const origin = req.headers.origin
  res.setHeader('Vary', 'Origin')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  }
  if (req.method === 'OPTIONS') return res.status(204).end()
  next()
})

app.use(express.json({ limit: '100kb' }))

app.get('/api/health', async (req, res) => {
  await one('select 1 from vet.settings limit 1')
  res.json({ ok: true })
})

for (const router of [auth, appointments, owners, services, admin, notifications]) {
  app.use('/api', router)
}

app.use((req, res) => res.status(404).json({ error: 'La ruta no existe' }))

// Express 5 envía aquí también los errores de las funciones async
app.use((err, req, res, next) => {
  if (CONSTRAINTS[err.constraint]) return res.status(409).json({ error: CONSTRAINTS[err.constraint] })
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' })
  }
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message })
  console.error(err)
  res.status(500).json({ error: 'El servidor no pudo completar la operación' })
})
