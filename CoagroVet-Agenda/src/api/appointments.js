// ============================================================
// CITAS
//   GET   /appointments?date=YYYY-MM-DD   -> cita[] del día
//   GET   /appointments?month=YYYY-MM     -> cita[] del mes (el cliente las agrupa por día)
//   PATCH /appointments/:id               { status } -> { id, status, history }
//   GET   /availability?date=&duration=   -> [{ time: '08:00', available: true }, ...]
//   POST  /appointments                   (ver createAppointment) -> cita
//
// "cita" incluye los datos ya unidos: client, phone, patient, species, service e history.
// Toda petición lleva el token de sesión; el servidor toma de ahí quién hizo la acción.
// Estados: agendada | completada | cancelada.
// ============================================================

import { addDays, minutesToTime, timeToMinutes, toISODate } from '../lib/dates.js'
import { normDni } from '../lib/text.js'
import { SCHEDULE } from '../config/clinic.js'
import { actor } from './mock/guards.js'
import { expandAppointment, loadDb, saveDb, uid, wait } from './mock/store.js'
import { publishEvent } from './mock/events.js'

// Dos citas se pisan si una empieza antes de que termine la otra
const overlaps = (startA, durA, startB, durB) => startA < startB + durB && startB < startA + durA

// Citas de un día. date = 'YYYY-MM-DD'
export async function getAppointmentsByDate(date) {
  await wait()
  const db = loadDb()
  return db.appointments.filter((a) => a.date === date).map((a) => expandAppointment(db, a))
}

// Citas de un mes agrupadas por día. month = 'YYYY-MM'
// Resultado: { '2026-10-05': [cita, cita], ... }
// TODO API: para el calendario basta con id, date, time, patient y status; el servidor
// puede devolver una versión resumida.
export async function getAppointmentsByMonth(month) {
  await wait()
  const db = loadDb()
  const result = {}
  db.appointments
    .filter((a) => a.date.startsWith(`${month}-`))
    .forEach((a) => {
      ;(result[a.date] ||= []).push(expandAppointment(db, a))
    })
  return result
}

// status: 'agendada' | 'completada' | 'cancelada'. Devuelve el historial actualizado.
export async function updateAppointmentStatus(id, status) {
  await wait()
  const db = loadDb()
  const appointment = db.appointments.find((a) => a.id === id)
  if (!appointment) throw new Error('No se encontró la cita')
  appointment.status = status
  appointment.history = [
    ...(appointment.history ?? []),
    { action: status, by: actor(), at: new Date().toISOString() },
  ]
  saveDb(db)
  publishEvent(status, expandAppointment(db, appointment), actor())
  return { id, status, history: appointment.history }
}

// Horarios de un día para una duración dada (minutos).
// El servidor decide qué horas están libres según el horario de la clínica, los días
// cerrados, la cantidad de groomers y las citas activas (no canceladas), y no ofrece
// horas que ya pasaron.
export async function getAvailableSlots(date, duration) {
  await wait()
  const [y, m, d] = date.split('-').map(Number)
  if (SCHEDULE.closedWeekdays.includes(new Date(y, m - 1, d).getDay())) return []

  const db = loadDb()
  // Las citas canceladas no ocupan horario: ese tiempo vuelve a quedar libre
  const busy = db.appointments.filter((a) => a.date === date && a.status !== 'cancelada')
  const now = new Date()
  const slots = []
  for (let start = SCHEDULE.openMin; start + duration <= SCHEDULE.closeMin; start += SCHEDULE.slotStepMin) {
    const taken = busy.some((a) => overlaps(start, duration, timeToMinutes(a.time), a.duration))
    // Una hora que ya pasó (o es ahora mismo) no se puede agendar
    const isPast = new Date(y, m - 1, d, Math.floor(start / 60), start % 60) <= now
    slots.push({ time: minutesToTime(start), available: !taken && !isPast })
  }
  return slots
}

// Crea la cita. Si el cliente es nuevo, crea también su expediente (dueño + mascota).
// payload: { date, time, duration, services, notes,
//            ownerId | owner,   // cliente existente o datos del nuevo
//            petId | pet }      // mascota existente o datos de la nueva
//
// El servidor debe hacerlo todo en UNA transacción: crear el dueño si es nuevo (dni único),
// crear la mascota si es nueva, validar que el horario siga libre y que no sea una hora
// pasada, y guardar la cita con quién la creó.
export async function createAppointment(payload) {
  await wait(400)
  const db = loadDb()

  const start = timeToMinutes(payload.time)
  const [py, pm, pd] = payload.date.split('-').map(Number)
  const startsAt = new Date(py, pm - 1, pd, Math.floor(start / 60), start % 60)
  if (startsAt <= new Date()) throw new Error('Esa hora ya pasó. Elige un horario posterior')

  const clash = db.appointments.some(
    (a) =>
      a.date === payload.date &&
      a.status !== 'cancelada' &&
      overlaps(start, payload.duration, timeToMinutes(a.time), a.duration)
  )
  if (clash) throw new Error('Ese horario ya fue ocupado. Elige otra hora')

  let owner
  if (payload.ownerId) {
    owner = db.owners.find((o) => o.id === payload.ownerId)
    if (!owner) throw new Error('No se encontró al cliente')
  } else {
    if (db.owners.some((o) => normDni(o.dni) === normDni(payload.owner.dni))) {
      throw new Error('Ya existe un cliente con ese número de identidad')
    }
    const o = payload.owner
    owner = {
      id: uid('own'),
      name: o.name.trim(),
      dni: o.dni.trim(),
      phone: o.phone.trim(),
      email: o.email.trim(),
      address: o.address.trim(),
      createdAt: new Date().toISOString(),
    }
    db.owners.push(owner)
  }

  let pet
  if (payload.petId) {
    pet = db.pets.find((p) => p.id === payload.petId && p.ownerId === owner.id)
    if (!pet) throw new Error('No se encontró la mascota')
  } else {
    pet = {
      id: uid('pet'),
      ownerId: owner.id,
      ...payload.pet,
      name: payload.pet.name.trim(),
      ageRecordedAt: toISODate(new Date()),
      createdAt: new Date().toISOString(),
    }
    db.pets.push(pet)
  }

  const appointment = {
    id: uid('apt'),
    date: payload.date,
    time: payload.time,
    duration: payload.duration,
    status: 'agendada',
    ownerId: owner.id,
    petId: pet.id,
    services: payload.services,
    notes: payload.notes.trim(),
    createdAt: new Date().toISOString(),
    createdBy: actor(),
    history: [{ action: 'agendada', by: actor(), at: new Date().toISOString() }],
  }
  db.appointments.push(appointment)
  saveDb(db)
  const full = expandAppointment(db, appointment)
  publishEvent('agendada', full, actor())
  return full
}
