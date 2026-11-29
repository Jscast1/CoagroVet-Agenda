// ============================================================
// CATÁLOGO DE SERVICIOS
//   GET    /services?includeInactive=true  -> servicio[] (cada uno con `uses`)
//   POST   /services                       { name, description, icon } -> servicio
//   PUT    /services/:id                   { name, description, icon } -> servicio
//   PATCH  /services/:id                   { active } -> 204
//   DELETE /services/:id                   -> 204
//
// Crear, editar, activar y eliminar: solo administrador (validar en el servidor).
// ============================================================

import { loadDb, wait } from './mock/store.js'
import { readServices, writeServices } from './mock/accounts.js'
import { requireAdmin } from './mock/guards.js'
import { normalize, slugify } from '../lib/text.js'

// Servicios con la cantidad de citas que los han usado.
// Por defecto solo los activos (lo que ven Agendar e Información); el admin pide todos.
export async function getServices({ includeInactive = false } = {}) {
  await wait(100)
  const db = loadDb()
  const list = readServices().map((s) => ({
    ...s,
    uses: db.appointments.filter((a) => a.services.some((x) => x.id === s.id)).length,
  }))
  return includeInactive ? list : list.filter((s) => s.active)
}

export async function createService(data) {
  requireAdmin()
  await wait()
  const list = readServices()
  if (list.some((s) => normalize(s.name) === normalize(data.name))) {
    throw new Error('Ya existe un servicio con ese nombre')
  }
  const base = slugify(data.name)
  let id = base
  while (list.some((s) => s.id === id)) id = `${base}-${Math.random().toString(36).slice(2, 5)}`

  const service = { id, name: data.name.trim(), description: data.description.trim(), icon: data.icon, active: true }
  writeServices([...list, service])
  return service
}

export async function updateService(id, data) {
  requireAdmin()
  await wait()
  const list = readServices()
  const index = list.findIndex((s) => s.id === id)
  if (index === -1) throw new Error('No se encontró el servicio')
  if (list.some((s) => s.id !== id && normalize(s.name) === normalize(data.name))) {
    throw new Error('Ya existe un servicio con ese nombre')
  }
  list[index] = { ...list[index], name: data.name.trim(), description: data.description.trim(), icon: data.icon }
  writeServices(list)
  return list[index]
}

export async function setServiceActive(id, active) {
  requireAdmin()
  await wait(100)
  const list = readServices()
  const service = list.find((s) => s.id === id)
  if (!service) throw new Error('No se encontró el servicio')
  if (!active && !list.some((s) => s.active && s.id !== id)) {
    throw new Error('Debe quedar al menos un servicio activo')
  }
  service.active = active
  writeServices(list)
}

// Solo se elimina si nunca se usó en una cita; si no, hay que desactivarlo.
export async function deleteService(id) {
  requireAdmin()
  await wait(100)
  const db = loadDb()
  const uses = db.appointments.filter((a) => a.services.some((x) => x.id === id)).length
  if (uses > 0) {
    throw new Error(`Este servicio ya se usó en ${uses} ${uses === 1 ? 'cita' : 'citas'}. Desactívalo en lugar de eliminarlo`)
  }
  const list = readServices()
  const target = list.find((s) => s.id === id)
  if (target?.active && !list.some((s) => s.active && s.id !== id)) {
    throw new Error('Debe quedar al menos un servicio activo')
  }
  writeServices(list.filter((s) => s.id !== id))
}
