// ============================================================
// EVENTOS Y AVISOS
// Hoy los avisos viajan entre pestañas del mismo navegador (localStorage).
//
// TODO API: con el backend los avisos deben llegar entre computadoras distintas:
//   GET  /notifications            -> historial del usuario (más recientes primero)
//   GET  /notifications/stream     -> Server-Sent Events o WebSocket con los avisos nuevos
//   POST /notifications/read       -> marcar como leídos (el estado "leído" se guarda por usuario)
// El servidor crea el aviso cada vez que se agenda, completa o cancela una cita.
// Cuando los clientes agenden desde casa, el servidor emite el mismo evento con
//   source: 'client' y by: { id: null, name: 'Un cliente' }.
// ============================================================

import { formatShortDate, formatTime } from './dates.js'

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

// Más recientes primero
export function listEvents() {
  return parse(localStorage.getItem(KEY)).slice().reverse()
}

// Recibe cada aviso nuevo. Devuelve la función para cancelar la suscripción.
export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getLastRead(userId) {
  return localStorage.getItem(readKey(userId)) ?? ''
}

export function markRead(userId) {
  const now = new Date().toISOString()
  localStorage.setItem(readKey(userId), now)
  return now
}

const VERBS = {
  agendada: 'agendó una cita para',
  completada: 'completó la cita de',
  cancelada: 'canceló la cita de',
}

export function describeEvent(event) {
  return {
    title: `${event.by.name} ${VERBS[event.type]} ${event.patient}`,
    detail: `${formatShortDate(event.date)} · ${formatTime(event.time)} · Dueño: ${event.client}`,
  }
}