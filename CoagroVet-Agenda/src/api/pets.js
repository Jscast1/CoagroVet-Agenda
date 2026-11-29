// ============================================================
// MASCOTAS (expedientes)
//   GET    /pets/:id/record            -> { pet, owner, appointments, services }
//   GET    /pets/:id/deletion-impact   -> { pets, appointments, scheduled }
//   DELETE /pets/:id                   { adminPassword } -> 204
//
// Las mascotas nuevas se crean junto con la cita (POST /appointments).
// ============================================================

import { verifyAdminPassword } from './auth.js'
import { requireAdmin } from './mock/guards.js'
import { loadDb, saveDb, wait } from './mock/store.js'

// Expediente completo: datos, dueño, historial de citas y servicios brindados.
export async function getPetRecord(petId) {
  const db = loadDb()
  const pet = db.pets.find((p) => p.id === petId)
  if (!pet) throw new Error('No se encontró el expediente')
  const owner = db.owners.find((o) => o.id === pet.ownerId)

  const appointments = db.appointments
    .filter((a) => a.petId === petId)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))

  // Servicios brindados = los de citas completadas
  const counts = {}
  appointments
    .filter((a) => a.status === 'completada')
    .forEach((a) =>
      a.services.forEach((s) => {
        if (!counts[s.name]) counts[s.name] = { name: s.name, count: 0, last: a.date }
        counts[s.name].count += 1
      })
    )

  return { pet, owner, appointments, services: Object.values(counts) }
}

// Cuánto afecta eliminar el expediente (solo administrador)
export async function getPetDeletionImpact(id) {
  requireAdmin()
  await wait(100)
  const db = loadDb()
  const apts = db.appointments.filter((a) => a.petId === id)
  return { pets: 1, appointments: apts.length, scheduled: apts.filter((a) => a.status === 'agendada').length }
}

// Solo administrador. No se puede eliminar si hay citas agendadas.
export async function deletePet(id, adminPassword) {
  requireAdmin()
  await verifyAdminPassword(adminPassword)
  const db = loadDb()
  if (!db.pets.some((p) => p.id === id)) throw new Error('No se encontró el expediente')

  const mine = db.appointments.filter((a) => a.petId === id)
  const scheduled = mine.filter((a) => a.status === 'agendada').length
  if (scheduled > 0) throw new Error('Tiene citas agendadas. Cancélalas antes de eliminar')

  mine.forEach((a) => {
    a.petId = null
    a.notes = ''
  })
  db.pets = db.pets.filter((p) => p.id !== id)
  saveDb(db)
}
