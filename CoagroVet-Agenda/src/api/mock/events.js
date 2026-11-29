// MOCK · bus de avisos. Hoy los avisos viajan entre pestañas del mismo navegador
// (localStorage). Con el backend, el servidor crea el aviso cada vez que se agenda,
// completa o cancela una cita (ver src/api/notifications.js).

const KEY = 'coagrovet:notifications:v1'
const readKey = (userId) => `coagrovet:notifications:read:${userId}`
const MAX = 50
const listeners = new Set()

function parse(raw) {
  try {
    return JSON.parse(raw) ?? []
  } catch {
    return []
  }
}

function emit(event) {
  listeners.forEach((fn) => fn(event))
}

// Avisos que llegan desde otra pestaña
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return
    const before = new Set(parse(e.oldValue).map((x) => x.id))
    parse(e.newValue)
      .filter((x) => !before.has(x.id))
      .forEach(emit)
  })
}

// type: 'agendada' | 'completada' | 'cancelada'
// appointment: la cita ya expandida (con patient, client, date, time)
// by: { id, name } de quien hizo la acción
export function publishEvent(type, appointment, by) {
  const event = {
    id: `evt_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    type,
    by,
    source: 'staff',
    appointmentId: appointment.id,
    patient: appointment.patient,
    client: appointment.client,
    date: appointment.date,
    time: appointment.time,
    at: new Date().toISOString(),
  }
  const list = parse(localStorage.getItem(KEY))
  localStorage.setItem(KEY, JSON.stringify([...list, event].slice(-MAX)))
  emit(event)
}

export const readEvents = () => parse(localStorage.getItem(KEY)).slice().reverse()

export function onEvent(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const readLastRead = (userId) => localStorage.getItem(readKey(userId)) ?? ''

export function writeLastRead(userId) {
  const now = new Date().toISOString()
  localStorage.setItem(readKey(userId), now)
  return now
}
