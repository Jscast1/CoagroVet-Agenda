// MOCK · cuentas, registro de accesos y catálogo de servicios guardados en localStorage.

import { SEED_SERVICES, SEED_USERS } from './seeds.js'

const USERS_KEY = 'coagrovet:users:v1'
const LOG_KEY = 'coagrovet:logins:v1'
const SERVICES_KEY = 'coagrovet:services:v1'

// ---- Usuarios ----
export function readUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* si falla, se vuelve a crear con las cuentas iniciales */
  }
  localStorage.setItem(USERS_KEY, JSON.stringify(SEED_USERS))
  return SEED_USERS
}

export const writeUsers = (users) => localStorage.setItem(USERS_KEY, JSON.stringify(users))

// ---- Registro de accesos (más antiguo primero) ----
export function readLog() {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY)) ?? []
  } catch {
    return []
  }
}

export const writeLog = (log) => localStorage.setItem(LOG_KEY, JSON.stringify(log))

// ---- Servicios ----
export function readServices() {
  try {
    const raw = localStorage.getItem(SERVICES_KEY)
    if (raw) return JSON.parse(raw)
  } catch (e) {
    console.error('No se pudo leer el catálogo de servicios', e)
  }
  localStorage.setItem(SERVICES_KEY, JSON.stringify(SEED_SERVICES))
  return SEED_SERVICES
}

export const writeServices = (list) => localStorage.setItem(SERVICES_KEY, JSON.stringify(list))
