import { Router } from 'express'
import { requireUser } from '../auth.js'
import { one, query, transaction } from '../db.js'
import * as serialize from '../serializers.js'
import {
  ApiError, body, checkContact, hhmm, isPast, normalize, normalizeDni, settings, text, toDate, toId,
  weekday,
} from '../utils.js'

const router = Router()
const CATEGORY = 'COAGROPET-SPA'
const STEP = 30
const TAKEN = 'Ese horario ya fue ocupado. Elige otra hora'

const busy = (date, client) =>
  query(`select start_min, duration from vet.appointments where date = $1 and status <> 'cancelada'`, [date], client)
const overlaps = (list, start, duration) =>
  list.some((a) => start < a.start_min + a.duration && a.start_min < start + duration)

const record = (appointmentId, action, user, client) =>
  query(
    `insert into vet.appointment_history (appointment_id, action, user_id, user_name) values ($1, $2, $3, $4)`,
    [appointmentId, action, user.id, user.name],
    client,
  )

async function createOwner(data, client) {
  if (!data || typeof data !== 'object') throw new ApiError('Faltan los datos del dueño')
  const name = text(data, 'name', 'Escribe el nombre del dueño')
  const dni = text(data, 'dni', 'El número de identidad es obligatorio', 40)
  const phone = text(data, 'phone', null, 40)
  const email = text(data, 'email')
  const address = text(data, 'address', null, 300)
  checkContact(phone, email)
  const norm = normalizeDni(dni)
  if (!norm) throw new ApiError('El número de identidad no es válido')
  const row = await one(
    `insert into vet.owners (name, dni, dni_norm, phone, email, address)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [name, dni, norm, phone, email, address],
    client,
  )
  return row.id
}

async function createPet(data, ownerId, client) {
  if (!data || typeof data !== 'object') throw new ApiError('Faltan los datos de la mascota')
  const name = text(data, 'name', 'Escribe el nombre de la mascota')

  const wanted = normalize(text(data, 'species', 'Elige la especie'))
  const species = (await query('select id, name from vet.species', [], client))
    .find((s) => normalize(s.name) === wanted)
  if (!species) throw new ApiError('La especie no está registrada')

  let breedId = null
  const breed = text(data, 'breed', null, 100)
  if (breed) {
    const found = (await query('select id, name from vet.breeds where species_id = $1', [species.id], client))
      .find((b) => normalize(b.name) === normalize(breed))
    breedId = found?.id ?? (await one(
      'insert into vet.breeds (species_id, name) values ($1, $2) returning id', [species.id, breed], client,
    )).id
  }

  const sex = text(data, 'sex')
  if (!['', 'Macho', 'Hembra'].includes(sex)) throw new ApiError('El sexo no es válido')
  const temperament = text(data, 'temperament')
  if (!['', 'Tranquilo', 'Nervioso', 'Reactivo o agresivo'].includes(temperament)) {
    throw new ApiError('El comportamiento no es válido')
  }

  const unit = data.ageUnit || 'years'
  if (!['months', 'years'].includes(unit)) throw new ApiError('La unidad de edad no es válida')
  let age = data.ageValue ?? null
  if (age === '') age = null
  if (age !== null) {
    const max = unit === 'months' ? 120 : 40
    if (typeof age === 'string' && /^\d{1,3}$/.test(age)) age = Number(age)
    if (!Number.isInteger(age) || age < 1 || age > max) {
      throw new ApiError(`La edad debe ser un número entero entre 1 y ${max}`)
    }
  }

  const { timezone } = await settings(client)
  const row = await one(
    `insert into vet.pets (owner_id, name, species_id, breed_id, sex, age_value, age_unit,
                           age_recorded_at, temperament, vaccinated, health, description)
     values ($1, $2, $3, $4, $5, $6, $7, (now() at time zone $8)::date, $9, $10, $11, $12)
     returning id`,
    [ownerId, name, species.id, breedId, sex, age, unit, timezone, temperament,
      data.vaccinated === true, text(data, 'health', null, 2000), text(data, 'description', null, 2000)],
    client,
  )
  return row.id
}

router.get('/settings', requireUser, async (req, res) => {
  const s = await settings()
  res.json({
    category: CATEGORY,
    appointmentDuration: s.duration,
    openTime: hhmm(s.open),
    closeTime: hhmm(s.close),
    closedWeekdays: [0], // 0 = domingo
  })
})

router.get('/appointments', requireUser, async (req, res) => {
  const { date, month } = req.query
  if (date) return res.json(await serialize.appointments('a.date = $1', [toDate(date)]))
  if (month) {
    const first = toDate(`${month}-01`, 'El mes no es válido')
    return res.json(await serialize.appointments(
      `a.date >= $1::date and a.date < $1::date + interval '1 month'`, [first],
    ))
  }
  throw new ApiError('Indica date=AAAA-MM-DD o month=AAAA-MM')
})

router.post('/appointments', requireUser, async (req, res) => {
  const data = body(req)
  const date = toDate(data.date)
  const time = data.time
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new ApiError('La hora no es válida')
  }
  const start = Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

  const created = await transaction(async (db) => {
    // La duración la decide el servidor, no el navegador
    const s = await settings(db)
    if (weekday(date) === 0) throw new ApiError('Los domingos la clínica está cerrada')
    if (start < s.open || start + s.duration > s.close) {
      throw new ApiError(`La cita debe estar entre las ${hhmm(s.open)} y las ${hhmm(s.close)}`)
    }
    if ((start - s.open) % STEP) throw new ApiError('La hora no es un horario disponible')
    if (await isPast(date, start, s.timezone, db)) {
      throw new ApiError('Esa hora ya pasó. Elige un horario posterior')
    }
    if (overlaps(await busy(date, db), start, s.duration)) throw new ApiError(TAKEN, 409)

    if (!Array.isArray(data.services) || !data.services.length) {
      throw new ApiError('Elige al menos un servicio')
    }
    const codes = [...new Set(data.services.map((item) => {
      const code = item && typeof item === 'object' ? item.id : item
      if (typeof code !== 'string') throw new ApiError('La lista de servicios no es válida')
      return code
    }))]
    const services = await query(
      'select id, name from vet.services where active and code = any($1::text[]) order by id', [codes], db,
    )
    if (services.length !== codes.length) throw new ApiError('Uno de los servicios ya no está disponible')

    // Dueño y mascota: todo ocurre en la misma transacción
    let ownerId
    if (data.ownerId) {
      ownerId = toId(data.ownerId, 'No se encontró al cliente')
      if (!await one('select 1 from vet.owners where id = $1', [ownerId], db)) {
        throw new ApiError('No se encontró al cliente', 404)
      }
    } else {
      ownerId = await createOwner(data.owner, db)
    }

    let petId
    if (data.petId) {
      petId = toId(data.petId, 'No se encontró la mascota')
      if (!await one('select 1 from vet.pets where id = $1 and owner_id = $2', [petId, ownerId], db)) {
        throw new ApiError('No se encontró la mascota', 404)
      }
    } else {
      petId = await createPet(data.pet, ownerId, db)
    }

    const { id } = await one(
      `insert into vet.appointments (pet_id, owner_id, date, start_min, duration, notes)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [petId, ownerId, date, start, s.duration, text(data, 'notes', null, 2000)],
      db,
    )
    for (const service of services) {
      await query(
        'insert into vet.appointment_services (appointment_id, service_id, name) values ($1, $2, $3)',
        [id, service.id, service.name],
        db,
      )
    }
    await record(id, 'agendada', req.user, db)
    return (await serialize.appointments('a.id = $1', [id], undefined, db))[0]
  })
  res.status(201).json(created)
})

router.patch('/appointments/:id', requireUser, async (req, res) => {
  const id = toId(req.params.id, 'No se encontró la cita')
  const { status } = body(req)
  if (!['completada', 'cancelada'].includes(status)) {
    throw new ApiError('El estado debe ser completada o cancelada')
  }
  const updated = await transaction(async (db) => {
    // La condición sobre el estado evita que dos personas cierren la misma cita
    const changed = await one(
      `update vet.appointments set status = $2 where id = $1 and status = 'agendada' returning id`,
      [id, status],
      db,
    )
    if (!changed) {
      if (!await one('select 1 from vet.appointments where id = $1', [id], db)) {
        throw new ApiError('No se encontró la cita', 404)
      }
      throw new ApiError('Solo se puede cambiar el estado de una cita agendada', 409)
    }
    await record(id, status, req.user, db)
    return (await serialize.appointments('a.id = $1', [id], undefined, db))[0]
  })
  res.json(updated)
})

router.get('/availability', requireUser, async (req, res) => {
  const date = toDate(req.query.date)
  const s = await settings()
  let duration = s.duration
  const asked = req.query.duration
  if (asked) {
    if (!/^\d{1,3}$/.test(asked) || Number(asked) < 30 || Number(asked) > 540) {
      throw new ApiError('La duración no es válida')
    }
    duration = Number(asked)
  }
  if (weekday(date) === 0) return res.json([])
  const taken = await busy(date)
  // Hora actual de la clínica, en una sola consulta para todos los horarios
  const { now } = await one(`select to_char(now() at time zone $1, 'YYYY-MM-DD HH24:MI') as now`, [s.timezone])
  const slots = []
  for (let start = s.open; start <= s.close - duration; start += STEP) {
    const available = !overlaps(taken, start, duration) && `${date} ${hhmm(start)}` > now
    slots.push({ time: hhmm(start), available })
  }
  res.json(slots)
})

export default router
