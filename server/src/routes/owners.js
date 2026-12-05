import { Router } from 'express'
import { requireAdmin, requireUser, verifyPassword } from '../auth.js'
import { one, query, transaction } from '../db.js'
import * as serialize from '../serializers.js'
import { ApiError, body, digits, normalize, normalizeDni, toId } from '../utils.js'

const router = Router()
const admin = [requireUser, requireAdmin]

router.get('/owners', requireUser, async (req, res) => {
  const { dni, search = '' } = req.query
  if (dni !== undefined) {
    const found = await serialize.owners('dni_norm = $1', [normalizeDni(String(dni))], { withPets: true })
    return res.json(found[0] ?? null)
  }
  let list = await serialize.owners('true', [], { withPets: true })
  const q = normalize(String(search))
  const qDigits = digits(String(search))
  const qDni = normalizeDni(String(search))
  if (q) {
    list = list.filter((o) =>
      normalize(o.name).includes(q) ||
      o.pets.some((p) => normalize(p.name).includes(q) || normalize(p.recordNumber) === q) ||
      (qDni.length >= 3 && normalizeDni(o.dni).includes(qDni)) ||
      (qDigits.length >= 3 && digits(o.phone).includes(qDigits)))
  }
  res.json(list.sort((a, b) => normalize(a.name).localeCompare(normalize(b.name))))
})

async function findPet(id) {
  const [pet] = await serialize.pets('p.id = $1', [toId(id, 'No se encontró el expediente')])
  if (!pet) throw new ApiError('No se encontró el expediente', 404)
  return pet
}

async function findOwner(id) {
  const [owner] = await serialize.owners('id = $1', [toId(id, 'No se encontró al cliente')])
  if (!owner) throw new ApiError('No se encontró al cliente', 404)
  return owner
}

router.get('/pets/:id/record', requireUser, async (req, res) => {
  const pet = await findPet(req.params.id)
  const list = await serialize.appointments('a.pet_id = $1', [pet.id], 'a.date desc, a.start_min desc')
  const done = new Map()
  for (const a of list.filter((x) => x.status === 'completada')) {
    for (const s of a.services) {
      const item = done.get(s.name) ?? { name: s.name, count: 0, last: a.date }
      item.count += 1
      done.set(s.name, item)
    }
  }
  res.json({
    pet,
    owner: await findOwner(pet.ownerId),
    appointments: list,
    services: [...done.values()],
  })
})

// ---------------------------------------------------------- ELIMINAR (administrador)
const impact = (column, id) =>
  one(
    `select count(*)::int as appointments,
            (count(*) filter (where status = 'agendada'))::int as scheduled
       from vet.appointments where ${column} = $1`,
    [id],
  )

router.get('/owners/:id/deletion-impact', admin, async (req, res) => {
  const owner = await findOwner(req.params.id)
  const { n } = await one('select count(*)::int as n from vet.pets where owner_id = $1', [owner.id])
  res.json({ pets: n, ...await impact('owner_id', owner.id) })
})

router.get('/pets/:id/deletion-impact', admin, async (req, res) => {
  const pet = await findPet(req.params.id)
  res.json({ pets: 1, ...await impact('pet_id', pet.id) })
})

// El historial se conserva para los informes, sin datos personales
async function detach(db, where, params) {
  // "for update" bloquea las citas mientras se revisa su estado
  const rows = await query(`select id, status from vet.appointments where ${where} for update`, params, db)
  if (rows.some((r) => r.status === 'agendada')) {
    throw new ApiError('Tiene citas agendadas. Cancélalas antes de eliminar', 409)
  }
  return rows.map((r) => r.id)
}

router.delete('/owners/:id', admin, async (req, res) => {
  await verifyPassword(req.user.id, body(req).password)
  const { id } = await findOwner(req.params.id)
  await transaction(async (db) => {
    // Bloquea al dueño para que no se le agende una cita mientras se elimina
    await query('select 1 from vet.owners where id = $1 for update', [id], db)
    const ids = await detach(db, 'owner_id = $1 or pet_id in (select id from vet.pets where owner_id = $1)', [id])
    await query(
      `update vet.appointments set pet_id = null, owner_id = null, notes = '' where id = any($1::int[])`,
      [ids], db,
    )
    await query('delete from vet.pets where owner_id = $1', [id], db)
    await query('delete from vet.owners where id = $1', [id], db)
  })
  res.json({ ok: true })
})

router.delete('/pets/:id', admin, async (req, res) => {
  await verifyPassword(req.user.id, body(req).password)
  const { id } = await findPet(req.params.id)
  await transaction(async (db) => {
    await query('select 1 from vet.pets where id = $1 for update', [id], db)
    const ids = await detach(db, 'pet_id = $1', [id])
    await query(`update vet.appointments set pet_id = null, notes = '' where id = any($1::int[])`, [ids], db)
    await query('delete from vet.pets where id = $1', [id], db)
  })
  res.json({ ok: true })
})

export default router
