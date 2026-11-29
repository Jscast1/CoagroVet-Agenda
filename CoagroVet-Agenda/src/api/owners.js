// ============================================================
// CLIENTES (dueños)
//   GET    /owners?dni=...                -> dueño | 404   (evita duplicados al agendar)
//   GET    /owners?search=...             -> dueño[] con sus mascotas (sin texto: todos)
//   GET    /owners/:id/deletion-impact    -> { pets, appointments, scheduled }
//   DELETE /owners/:id                    { adminPassword } -> 204
//
// Los dueños nuevos se crean junto con la cita (POST /appointments), no por separado.
// ============================================================

import { verifyAdminPassword } from './auth.js'
import { requireAdmin } from './mock/guards.js'
import { loadDb, saveDb, wait } from './mock/store.js'
import { normDni, normalize, onlyDigits } from '../lib/text.js'

// Busca un cliente por su número de identidad (para evitar duplicados)
export async function findOwnerByDni(dni) {
  const db = loadDb()
  return db.owners.find((o) => normDni(o.dni) === normDni(dni)) ?? null
}

// Busca clientes por nombre, número de identidad, teléfono o nombre de mascota.
// Cada cliente trae todas sus mascotas. Sin texto devuelve todos.
export async function searchOwners(query = '') {
  const db = loadDb()
  const q = normalize(query)
  const qDigits = onlyDigits(query)
  const qDni = normDni(query)

  const list = db.owners.map((o) => ({ ...o, pets: db.pets.filter((p) => p.ownerId === o.id) }))
  const found = !q
    ? list
    : list.filter(
        (o) =>
          normalize(o.name).includes(q) ||
          o.pets.some((p) => normalize(p.name).includes(q)) ||
          (qDni.length >= 3 && normDni(o.dni).includes(qDni)) ||
          (qDigits.length >= 3 && onlyDigits(o.phone).includes(qDigits))
      )
  return found.sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

// Cuánto afecta eliminar al cliente (solo administrador)
export async function getOwnerDeletionImpact(id) {
  requireAdmin()
  await wait(100)
  const db = loadDb()
  const apts = db.appointments.filter((a) => a.ownerId === id)
  return {
    pets: db.pets.filter((p) => p.ownerId === id).length,
    appointments: apts.length,
    scheduled: apts.filter((a) => a.status === 'agendada').length,
  }
}

// Solo administrador. No se puede eliminar si hay citas agendadas. Las citas ya
// completadas o canceladas se conservan para los informes, pero sin nombres.
// TODO API: se recomienda borrado lógico (archivar) en lugar de borrar la fila.
export async function deleteOwner(id, adminPassword) {
  requireAdmin()
  await verifyAdminPassword(adminPassword)
  const db = loadDb()
  if (!db.owners.some((o) => o.id === id)) throw new Error('No se encontró al cliente')

  const mine = db.appointments.filter((a) => a.ownerId === id)
  const scheduled = mine.filter((a) => a.status === 'agendada').length
  if (scheduled > 0) throw new Error('Tiene citas agendadas. Cancélalas antes de eliminar')

  // El historial se conserva sin datos personales
  mine.forEach((a) => {
    a.ownerId = null
    a.petId = null
    a.notes = ''
  })
  db.pets = db.pets.filter((p) => p.ownerId !== id)
  db.owners = db.owners.filter((o) => o.id !== id)
  saveDb(db)
}
