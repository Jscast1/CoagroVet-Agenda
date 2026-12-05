import { Router } from 'express'
import { requireAdmin, requireUser } from '../auth.js'
import { one, query, transaction } from '../db.js'
import * as serialize from '../serializers.js'
import { ApiError, body, checkContact, iso, normalize, normalizeDni, settings, text, toDate, toId } from '../utils.js'

const router = Router()
const admin = [requireUser, requireAdmin]
const PASSWORD_MIN = 6 // la misma que pide el formulario del frontend
const MAX_DAYS = 1100

const employeeRows = (where = 'true', params = []) =>
  query(
    `select ${serialize.USER_COLUMNS},
            (select ${iso('max(s.started_at)')} from vet.sessions s where s.user_id = u.id) as "lastLogin"
       from vet.users u
      where u.role = 'employee' and u.active and ${where}`,
    params,
  )

// Solo cuentas de empleado: nunca administradores
async function findEmployee(id) {
  const [employee] = await employeeRows('u.id = $1', [toId(id, 'No se encontró la cuenta')])
  if (!employee) throw new ApiError('No se encontró la cuenta', 404)
  return employee
}

async function values(data, currentId = 0) {
  const name = text(data, 'name', 'Escribe el nombre completo')
  const username = text(data, 'username', null, 60).toLowerCase()
  if (!/^[a-z0-9._-]{3,}$/.test(username)) {
    throw new ApiError('El usuario debe tener al menos 3 letras o números, sin espacios')
  }
  const dni = text(data, 'dni', 'El número de identidad es obligatorio', 40)
  const phone = text(data, 'phone', null, 40)
  const email = text(data, 'email')
  checkContact(phone, email)
  const dniNorm = normalizeDni(dni)
  if (!dniNorm) throw new ApiError('El número de identidad no es válido')
  if (await one('select 1 from vet.users where username = $1 and id <> $2', [username, currentId])) {
    throw new ApiError('Ese nombre de usuario ya existe. Elige otro', 409)
  }
  if (await one('select 1 from vet.users where active and dni_norm = $1 and id <> $2', [dniNorm, currentId])) {
    throw new ApiError('Ya existe una cuenta con ese número de identidad', 409)
  }
  const password = data.password
  if (password || !currentId) {
    if (typeof password !== 'string' || password.length < PASSWORD_MIN || password.length > 128) {
      throw new ApiError(`La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`)
    }
  }
  return { name, username, dni, dniNorm, phone, email, password: password || null }
}

router.get('/admin/employees', admin, async (req, res) => {
  const list = await employeeRows()
  res.json(list.sort((a, b) => normalize(a.name).localeCompare(normalize(b.name))))
})

router.post('/admin/employees', admin, async (req, res) => {
  const v = await values(body(req))
  const { id } = await one(
    `insert into vet.users (name, username, password_hash, role, dni, dni_norm, phone, email, created_by)
     values ($1, $2, extensions.crypt($3, extensions.gen_salt('bf', 10)), 'employee', $4, $5, $6, $7, $8)
     returning id`,
    [v.name, v.username, v.password, v.dni, v.dniNorm, v.phone, v.email, req.user.name],
  )
  res.status(201).json(await findEmployee(id))
})

const endSessions = (userId, db) =>
  query('update vet.sessions set ended_at = now() where user_id = $1 and ended_at is null', [userId], db)

router.put('/admin/employees/:id', admin, async (req, res) => {
  const { id } = await findEmployee(req.params.id)
  const v = await values(body(req), Number(id))
  await transaction(async (db) => {
    await query(
      `update vet.users set name = $2, username = $3, dni = $4, dni_norm = $5, phone = $6, email = $7,
              updated_by = $8, updated_at = now() where id = $1`,
      [id, v.name, v.username, v.dni, v.dniNorm, v.phone, v.email, req.user.name], db,
    )
    if (v.password) {
      await query(
        `update vet.users set password_hash = extensions.crypt($2, extensions.gen_salt('bf', 10)) where id = $1`,
        [id, v.password], db,
      )
      await endSessions(id, db)
    }
  })
  res.json(await findEmployee(id))
})

router.delete('/admin/employees/:id', admin, async (req, res) => {
  const { id } = await findEmployee(req.params.id)
  await transaction(async (db) => {
    await endSessions(id, db)
    // Se archiva (el historial conserva su nombre) y se libera el nombre de usuario
    await query(`update vet.users set active = false, username = username || '#quitado' || id where id = $1`, [id], db)
  })
  res.json({ ok: true })
})

function range(q) {
  const from = toDate(q.from, 'La fecha inicial no es válida')
  const to = toDate(q.to, 'La fecha final no es válida')
  if (from > to) throw new ApiError('La fecha inicial es posterior a la final')
  if ((Date.parse(to) - Date.parse(from)) / 86400000 > MAX_DAYS) {
    throw new ApiError('El rango de fechas es demasiado grande')
  }
  return [from, to]
}

// Registros creados dentro de los días locales [from, to]  ($1, $2, $3 = zona)
const within = (column) =>
  `${column} >= ($1::date::timestamp at time zone $3) and ${column} < (($2::date + 1)::timestamp at time zone $3)`

router.get('/admin/reports', admin, async (req, res) => {
  const [from, to] = range(req.query)
  const { timezone } = await settings()
  const list = await serialize.appointments(
    'a.date >= $1 and a.date <= $2', [from, to], 'a.date desc, a.start_min desc',
  )
  const totals = { agendada: 0, completada: 0, cancelada: 0 }
  const days = new Map()
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10)
    days.set(date, { date, agendada: 0, completada: 0, cancelada: 0 })
  }
  const services = new Map()
  const staff = new Map()
  const field = { agendada: 'agendadas', completada: 'completadas', cancelada: 'canceladas' }
  for (const a of list) {
    totals[a.status] += 1
    days.get(a.date)[a.status] += 1
    if (a.status !== 'cancelada') {
      for (const s of a.services) services.set(s.name, (services.get(s.name) ?? 0) + 1)
    }
    for (const h of a.history) {
      const key = h.by.id ?? h.by.name
      const item = staff.get(key) ?? { name: h.by.name, agendadas: 0, completadas: 0, canceladas: 0 }
      item[field[h.action]] += 1
      staff.set(key, item)
    }
  }
  const created = await one(
    `select (select count(*)::int from vet.owners where ${within('created_at')}) as owners,
            (select count(*)::int from vet.pets where ${within('created_at')}) as pets`,
    [from, to, timezone],
  )
  res.json({
    totals: {
      total: list.length,
      ...totals,
      cancelRate: list.length ? Math.round((totals.cancelada * 100) / list.length) : 0,
      newOwners: created.owners,
      newPets: created.pets,
    },
    services: [...services].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    days: [...days.values()],
    staff: [...staff.values()].sort((a, b) => normalize(a.name).localeCompare(normalize(b.name))),
    appointments: list,
  })
})

router.get('/admin/logins', admin, async (req, res) => {
  const [from, to] = range(req.query)
  const { timezone } = await settings()
  res.json(await query(
    `select id::text as id, user_id::text as "userId", user_name as name, role,
            ${iso('started_at')} as "loginAt", ${iso('ended_at')} as "logoutAt"
       from vet.sessions where ${within('started_at')}
      order by vet.sessions.id desc`,
    [from, to, timezone],
  ))
})

export default router
