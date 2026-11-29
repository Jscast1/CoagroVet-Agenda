// ============================================================
// CUENTAS DE EMPLEADOS (solo administrador; el servidor valida el rol en cada petición)
//   GET    /admin/employees      -> lista con último acceso, sin contraseña
//   POST   /admin/employees      -> crear (el servidor guarda la contraseña cifrada)
//   PUT    /admin/employees/:id  -> editar (password vacía = conservar la actual)
//   DELETE /admin/employees/:id  -> quitar
//
// data: { name, username, dni, phone, email, password }
// ============================================================

import { getSession } from './session.js'
import { verifyAdminPassword } from './auth.js'
import { readLog, readUsers, writeUsers } from './mock/accounts.js'
import { requireAdmin } from './mock/guards.js'
import { wait } from './mock/store.js'
import { normDni } from '../lib/text.js'

// Empleados con su último acceso. Nunca devuelve la contraseña.
export async function getEmployees() {
  requireAdmin()
  await wait(150)
  const log = readLog()
  return readUsers()
    .filter((u) => u.role === 'employee')
    .map(({ password, ...u }) => ({
      ...u,
      lastLogin: log
        .filter((e) => e.userId === u.id)
        .reduce((max, e) => (!max || e.loginAt > max ? e.loginAt : max), null),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export async function createEmployee(data) {
  requireAdmin()
  await wait(300)
  const users = readUsers()
  const username = data.username.trim().toLowerCase()

  if (users.some((u) => u.username === username)) {
    throw new Error('Ese nombre de usuario ya existe. Elige otro')
  }
  if (users.some((u) => u.dni && normDni(u.dni) === normDni(data.dni))) {
    throw new Error('Ya existe una cuenta con ese número de identidad')
  }

  const employee = {
    id: `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: data.name.trim(),
    username,
    password: data.password, // MOCK: el servidor debe guardarla cifrada, nunca en texto plano
    role: 'employee',
    dni: data.dni.trim(),
    phone: data.phone.trim(),
    email: data.email.trim(),
    createdAt: new Date().toISOString(),
    createdBy: getSession().name,
  }
  writeUsers([...users, employee])
  const { password, ...safe } = employee
  return safe
}

export async function updateEmployee(id, data) {
  requireAdmin()
  await wait(300)
  const users = readUsers()
  const index = users.findIndex((u) => u.id === id && u.role === 'employee')
  if (index === -1) throw new Error('No se encontró la cuenta')

  const username = data.username.trim().toLowerCase()
  if (users.some((u) => u.id !== id && u.username === username)) {
    throw new Error('Ese nombre de usuario ya existe. Elige otro')
  }
  if (users.some((u) => u.id !== id && u.dni && normDni(u.dni) === normDni(data.dni))) {
    throw new Error('Ya existe una cuenta con ese número de identidad')
  }

  const updated = {
    ...users[index],
    name: data.name.trim(),
    username,
    dni: data.dni.trim(),
    phone: data.phone.trim(),
    email: data.email.trim(),
    password: data.password ? data.password : users[index].password,
    updatedAt: new Date().toISOString(),
    updatedBy: getSession().name,
  }
  users[index] = updated
  writeUsers(users)
  const { password, ...safe } = updated
  return safe
}

// Quita la cuenta. Las citas que agendó se conservan con su nombre.
export async function deleteEmployee(id) {
  requireAdmin()
  await wait(300)
  const users = readUsers()
  const user = users.find((u) => u.id === id)
  if (!user) throw new Error('No se encontró la cuenta')
  if (user.role === 'admin') throw new Error('La cuenta de administrador no se puede quitar')
  writeUsers(users.filter((u) => u.id !== id))
}

// Devuelve la contraseña de un empleado, solo si el administrador confirma con la suya.
// TODO API: con contraseñas cifradas esto no se puede hacer. Cambiar este botón por
// "Restablecer contraseña" (POST /admin/employees/:id/reset-password).
export async function revealEmployeePassword(id, adminPassword) {
  await verifyAdminPassword(adminPassword)
  const employee = readUsers().find((u) => u.id === id && u.role === 'employee')
  if (!employee) throw new Error('No se encontró la cuenta')
  return employee.password
}
