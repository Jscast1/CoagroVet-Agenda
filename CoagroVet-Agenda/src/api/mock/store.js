// ============================================================
// MOCK · almacenamiento en el navegador (localStorage)
// Todo lo que hay en la carpeta `mock/` es temporal: desaparece cuando
// cada módulo de `src/api/` pase a llamar al servidor real.
// ============================================================

const DB_KEY = 'coagrovet:db:v1'

export function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw)
  } catch (e) {
    console.error('No se pudo leer el almacenamiento local', e)
  }
  return { owners: [], pets: [], appointments: [] }
}

export function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

// Id temporal. Con el backend real los ids los genera la base de datos.
export const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// Simula la demora de la red
export const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms))

// Une la cita con los datos del dueño y la mascota (lo que usa la Agenda).
// Con el backend real, el servidor devuelve la cita ya con estos campos.
export function expandAppointment(db, a) {
  const owner = db.owners.find((o) => o.id === a.ownerId)
  const pet = db.pets.find((p) => p.id === a.petId)
  return {
    ...a,
    client: owner?.name ?? 'Cliente eliminado',
    phone: owner?.phone ?? '',
    patient: pet?.name ?? 'Mascota eliminada',
    species: pet?.species ?? '',
    service: a.services.map((s) => s.name).join(', '),
  }
}
