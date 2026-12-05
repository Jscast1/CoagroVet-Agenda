import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { requireAdmin, requireUser } from '../auth.js'
import { one, query, transaction } from '../db.js'
import { ApiError, body, normalize, text } from '../utils.js'

const router = Router()
const admin = [requireUser, requireAdmin]
const ICONS = ['droplets', 'shield', 'scissors', 'paw', 'ear', 'sparkles',
  'wind', 'brush', 'palette', 'heart', 'star', 'bone']

const list = (where = 'true', params = [], client) =>
  query(
    `select s.code as id, s.name, s.description, s.icon, s.active,
            (select count(*)::int from vet.appointment_services l where l.service_id = s.id) as uses
       from vet.services s where ${where} order by s.id`,
    params,
    client,
  )

// Los cambios al catálogo van de uno en uno: así se mantienen las reglas
const locked = (fn) =>
  transaction(async (db) => {
    await db.query('lock table vet.services in share row exclusive mode')
    return fn(db)
  })

async function find(code, db) {
  const [service] = await list('s.code = $1', [code], db)
  if (!service) throw new ApiError('No se encontró el servicio', 404)
  return service
}

async function values(data, code, db) {
  const icon = text(data, 'icon') || 'paw'
  if (!ICONS.includes(icon)) throw new ApiError('El icono no es válido')
  const name = text(data, 'name', 'Escribe el nombre del servicio', 100)
  const others = await query('select name from vet.services where code <> $1', [code], db)
  if (others.some((o) => normalize(o.name) === normalize(name))) {
    throw new ApiError('Ya existe un servicio con ese nombre')
  }
  return { name, description: text(data, 'description', null, 1000), icon }
}

async function requireOtherActive(code, db) {
  if (!await one('select 1 from vet.services where active and code <> $1 limit 1', [code], db)) {
    throw new ApiError('Debe quedar al menos un servicio activo')
  }
}

router.get('/services', requireUser, async (req, res) => {
  const all = ['1', 'true'].includes(req.query.includeInactive)
  if (all && req.user.role !== 'admin') throw new ApiError('Solo el administrador puede hacer esto', 403)
  res.json(await list(all ? 'true' : 's.active'))
})

router.post('/services', admin, async (req, res) => {
  const created = await locked(async (db) => {
    const v = await values(body(req), '', db)
    const base = normalize(v.name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'servicio'
    let code = base
    while (await one('select 1 from vet.services where code = $1', [code], db)) {
      code = `${base}-${randomBytes(2).toString('hex')}`
    }
    await query(
      'insert into vet.services (code, name, description, icon) values ($1, $2, $3, $4)',
      [code, v.name, v.description, v.icon], db,
    )
    return find(code, db)
  })
  res.status(201).json(created)
})

router.put('/services/:code', admin, async (req, res) => {
  const { code } = req.params
  res.json(await locked(async (db) => {
    await find(code, db)
    const v = await values(body(req), code, db)
    await query(
      'update vet.services set name = $2, description = $3, icon = $4 where code = $1',
      [code, v.name, v.description, v.icon], db,
    )
    return find(code, db)
  }))
})

router.patch('/services/:code', admin, async (req, res) => {
  const { code } = req.params
  const { active } = body(req)
  if (typeof active !== 'boolean') throw new ApiError('Indica active: true o false')
  res.json(await locked(async (db) => {
    await find(code, db)
    if (!active) await requireOtherActive(code, db)
    await query('update vet.services set active = $2 where code = $1', [code, active], db)
    return find(code, db)
  }))
})

router.delete('/services/:code', admin, async (req, res) => {
  const { code } = req.params
  await locked(async (db) => {
    const { uses } = await find(code, db)
    if (uses) {
      const word = uses === 1 ? 'cita' : 'citas'
      throw new ApiError(`Este servicio ya se usó en ${uses} ${word}. Desactívalo en lugar de eliminarlo`)
    }
    await requireOtherActive(code, db)
    await query('delete from vet.services where code = $1', [code], db)
  })
  res.json({ ok: true })
})

export default router
