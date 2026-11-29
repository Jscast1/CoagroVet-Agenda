// ============================================================
// INFORMES (solo administrador; el servidor valida el rol)
//   GET /admin/reports?from=&to=  -> { totals, services, days, staff, appointments }
//   GET /admin/logins?from=&to=   -> [{ id, userId, name, role, loginAt, logoutAt }]
//
// Fechas en YYYY-MM-DD, ambas incluidas. Todo se calcula por la fecha de la cita.
// ============================================================

import { addDays, toISODate } from '../lib/dates.js'
import { readLog } from './mock/accounts.js'
import { expandAppointment, loadDb, wait } from './mock/store.js'

export async function getReport(from, to) {
  await wait()
  const db = loadDb()
  const list = db.appointments.filter((a) => a.date >= from && a.date <= to)
  const count = (status) => list.filter((a) => a.status === status).length
  const cancelada = count('cancelada')
  const inRange = (iso) => {
    const d = toISODate(new Date(iso))
    return d >= from && d <= to
  }

  // Servicios solicitados (las citas canceladas no cuentan)
  const serviceCount = {}
  list
    .filter((a) => a.status !== 'cancelada')
    .forEach((a) =>
      a.services.forEach((s) => {
        serviceCount[s.name] = (serviceCount[s.name] ?? 0) + 1
      })
    )

  // Citas por día, incluyendo los días sin citas
  const days = {}
  for (let d = from; d <= to; d = addDays(d, 1)) {
    days[d] = { date: d, agendada: 0, completada: 0, cancelada: 0 }
  }
  list.forEach((a) => {
    if (days[a.date]) days[a.date][a.status] += 1
  })

  // Actividad del personal: quién agendó, completó y canceló
  const field = { agendada: 'agendadas', completada: 'completadas', cancelada: 'canceladas' }
  const staff = {}
  list.forEach((a) =>
    (a.history ?? []).forEach((h) => {
      const key = h.by.id ?? h.by.name
      if (!staff[key]) staff[key] = { name: h.by.name, agendadas: 0, completadas: 0, canceladas: 0 }
      if (field[h.action]) staff[key][field[h.action]] += 1
    })
  )

  return {
    totals: {
      total: list.length,
      agendada: count('agendada'),
      completada: count('completada'),
      cancelada,
      cancelRate: list.length ? Math.round((cancelada / list.length) * 100) : 0,
      newOwners: db.owners.filter((o) => inRange(o.createdAt)).length,
      newPets: db.pets.filter((p) => inRange(p.createdAt)).length,
    },
    services: Object.entries(serviceCount)
      .map(([name, total]) => ({ name, count: total }))
      .sort((a, b) => b.count - a.count),
    days: Object.values(days),
    staff: Object.values(staff).sort((a, b) => a.name.localeCompare(b.name, 'es')),
    appointments: list
      .map((a) => expandAppointment(db, a))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
  }
}

// Inicios y cierres de sesión del personal entre dos fechas (el más reciente primero).
export async function getAccessLog(from, to) {
  await wait()
  return readLog()
    .reverse()
    .filter((e) => {
      const d = toISODate(new Date(e.loginAt))
      return d >= from && d <= to
    })
}
