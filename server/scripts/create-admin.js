// Crea el administrador, o le cambia la contraseña si ya existe.
//   npm run create-admin
import { createInterface } from 'node:readline/promises'
import { one, pool, query } from '../src/db.js'

const rl = createInterface({ input: process.stdin, output: process.stdout })
const username = (await rl.question('Usuario [admin]: ')).trim().toLowerCase() || 'admin'
const name = (await rl.question('Nombre [Administrador]: ')).trim() || 'Administrador'
const password = await rl.question('Contraseña (mínimo 8, se verá al escribir): ')
rl.close()

try {
  if (!/^[a-z0-9._-]{3,}$/.test(username)) throw new Error('El usuario necesita 3 o más letras o números')
  if (password.length < 8 || password.length > 128) throw new Error('La contraseña debe tener de 8 a 128 caracteres')
  const existing = await one('select role from vet.users where username = $1', [username])
  if (existing && existing.role !== 'admin') throw new Error('Ese usuario ya existe y es un empleado')
  await query(
    `insert into vet.users (name, username, password_hash, role)
     values ($1, $2, extensions.crypt($3, extensions.gen_salt('bf', 10)), 'admin')
     on conflict (username) do update set name = excluded.name, password_hash = excluded.password_hash, active = true`,
    [name, username, password],
  )
  await query(
    'update vet.sessions set ended_at = now() where ended_at is null and user_id = (select id from vet.users where username = $1)',
    [username],
  )
  console.log(`Listo. Ya puedes entrar con «${username}».`)
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  await pool.end()
}
