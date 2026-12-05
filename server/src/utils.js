import { one, query } from './db.js'

export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

// Formato ISO en UTC que espera el frontend
export const iso = (column) => `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`

export const normalize = (text) =>
  (text || '').normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim()
export const normalizeDni = (text) => (text || '').replace(/[^0-9a-zA-Z]/g, '').toUpperCase()
export const digits = (text) => (text || '').replace(/\D/g, '')
export const hhmm = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function body(req) {
  const data = req.body ?? {}
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError('El cuerpo de la petición debe ser un objeto JSON')
  }
  return data
}

export function text(data, key, required = null, max = 200) {
  let value = data[key] ?? ''
  if (typeof value !== 'string') throw new ApiError(`El campo «${key}» debe ser texto`)
  value = value.trim()
  if (required && !value) throw new ApiError(required)
  if (value.length > max) throw new ApiError(`El campo «${key}» es demasiado largo`)
  return value
}

export function toId(value, message = 'No se encontró el registro') {
  if (['string', 'number'].includes(typeof value) && /^[0-9]{1,9}$/.test(String(value))) {
    return Number(value)
  }
  throw new ApiError(message, 404)
}

export function toDate(value, message = 'La fecha no es válida') {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = new Date(`${value}T00:00:00Z`)
    const year = d.getUTCFullYear()
    if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) && year >= 2000 && year <= 2100) {
      return value
    }
  }
  throw new ApiError(message)
}

export const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() // 0 = domingo

export function checkContact(phone, email) {
  if (digits(phone).length < 8) throw new ApiError('Escribe un teléfono de al menos 8 dígitos')
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ApiError('Revisa el formato del correo')
}

export async function settings(client) {
  const rows = await query('select key, value from vet.settings', [], client)
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return {
    duration: Number(map.appointment_duration) || 150,
    open: Number(map.open_minute) || 480,
    close: Number(map.close_minute) || 1020,
    timezone: map.timezone || 'America/Tegucigalpa',
  }
}

// ¿La hora de inicio ya pasó en la zona horaria de la clínica?
export async function isPast(date, startMin, timezone, client) {
  const row = await one(
    `select ($1::date + make_interval(mins => $2::int)) <= (now() at time zone $3) as past`,
    [date, startMin, timezone],
    client,
  )
  return row.past
}
