// Convierte filas de la base a la forma JSON que espera el frontend
import { query } from './db.js'
import { hhmm, iso } from './utils.js'

const person = (id, name) => ({ id: id ? String(id) : null, name })

// where y order son texto fijo del código; los datos del usuario van en params
export async function appointments(where, params, order = 'a.date, a.start_min', client) {
  const rows = await query(
    `select a.id, a.date::text as date, a.start_min, a.duration, a.status, a.notes,
            ${iso('a.created_at')} as created_at, a.owner_id, a.pet_id,
            o.name as client, o.phone, p.name as patient, sp.name as species,
            coalesce((select json_agg(json_build_object('id', s.code, 'name', l.name) order by l.id)
                        from vet.appointment_services l join vet.services s on s.id = l.service_id
                       where l.appointment_id = a.id), '[]') as services,
            coalesce((select json_agg(json_build_object(
                               'action', h.action, 'userId', h.user_id, 'name', h.user_name,
                               'at', ${iso('h.at')}) order by h.id)
                        from vet.appointment_history h where h.appointment_id = a.id), '[]') as history
       from vet.appointments a
       left join vet.owners o on o.id = a.owner_id
       left join vet.pets p on p.id = a.pet_id
       left join vet.species sp on sp.id = p.species_id
      where ${where}
      order by ${order}`,
    params,
    client,
  )
  return rows.map((r) => {
    const history = r.history.map((h) => ({ action: h.action, by: person(h.userId, h.name), at: h.at }))
    return {
      id: String(r.id),
      date: r.date,
      time: hhmm(r.start_min),
      duration: r.duration,
      status: r.status,
      ownerId: r.owner_id ? String(r.owner_id) : null,
      petId: r.pet_id ? String(r.pet_id) : null,
      services: r.services,
      notes: r.notes,
      createdAt: r.created_at,
      createdBy: history[0]?.by ?? null,
      history,
      client: r.client || 'Cliente eliminado',
      phone: r.phone || '',
      patient: r.patient || 'Mascota eliminada',
      species: r.species || '',
      service: r.services.map((s) => s.name).join(', '),
    }
  })
}

export async function pets(where, params, client) {
  const rows = await query(
    `select p.id, p.owner_id, p.record_number, p.name, sp.name as species, b.name as breed,
            p.sex, p.age_value, p.age_unit, p.temperament, p.vaccinated, p.health, p.description,
            ${iso('p.created_at')} as created_at,
            coalesce(p.age_recorded_at, p.created_at::date)::text as recorded_at
       from vet.pets p
       join vet.species sp on sp.id = p.species_id
       left join vet.breeds b on b.id = p.breed_id
      where ${where}
      order by p.id`,
    params,
    client,
  )
  return rows.map((r) => ({
    id: String(r.id),
    ownerId: String(r.owner_id),
    recordNumber: r.record_number,
    name: r.name,
    species: r.species,
    breed: r.breed || '',
    sex: r.sex,
    ageValue: r.age_value,
    ageUnit: r.age_unit,
    // El frontend suma el tiempo transcurrido desde ageRecordedAt
    ageInMonths: r.age_value ? r.age_value * (r.age_unit === 'years' ? 12 : 1) : null,
    ageRecordedAt: r.recorded_at,
    temperament: r.temperament,
    vaccinated: r.vaccinated,
    health: r.health,
    description: r.description,
    createdAt: r.created_at,
  }))
}

export async function owners(where = 'true', params = [], { withPets = false } = {}) {
  const rows = await query(
    `select id, name, dni, dni_norm, phone, email, address, ${iso('created_at')} as "createdAt"
       from vet.owners where ${where}`,
    params,
  )
  const all = withPets && rows.length
    ? await pets('p.owner_id = any($1::int[])', [rows.map((r) => r.id)])
    : []
  return rows.map(({ dni_norm, ...r }) => ({
    ...r,
    id: String(r.id),
    ...(withPets && { pets: all.filter((p) => p.ownerId === String(r.id)) }),
  }))
}

export const USER_COLUMNS = `
  u.id::text as id, u.name, u.username, u.role, u.dni, u.phone, u.email,
  ${iso('u.created_at')} as "createdAt", u.created_by as "createdBy",
  ${iso('u.updated_at')} as "updatedAt", u.updated_by as "updatedBy"`
