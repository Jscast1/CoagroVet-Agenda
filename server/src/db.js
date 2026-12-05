import { readFileSync } from 'node:fs'
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) throw new Error('Falta DATABASE_URL (copia server/.env.example a server/.env)')

// En local no hay SSL. Contra Supabase se verifica el certificado del proyecto.
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url)
const ca = process.env.DATABASE_CA_CERT
const ssl = local ? false : ca ? { ca: readFileSync(ca, 'utf8') } : true

export const pool = new pg.Pool({ connectionString: url, ssl, max: 10 })
pool.on('error', (e) => console.error('Conexión inactiva con la base falló:', e.message))

export const query = async (sql, params = [], client = pool) => (await client.query(sql, params)).rows
export const one = async (sql, params, client) => (await query(sql, params, client))[0]

// Ejecuta fn dentro de una transacción: o se guarda todo o nada
export async function transaction(fn) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    const result = await fn(client)
    await client.query('commit')
    return result
  } catch (e) {
    await client.query('rollback').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}
