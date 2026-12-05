import { Router } from 'express'
import { requireUser } from '../auth.js'
import { one, query } from '../db.js'
import { ApiError, hhmm, iso } from '../utils.js'

const router = Router()

// Cada entrada del historial de citas es un aviso para las demás personas
router.get('/notifications', requireUser, async (req, res) => {
  const { after } = req.query
  if (after !== undefined && !/^\d{1,9}$/.test(after)) throw new ApiError('El parámetro after no es válido')
  const rows = await query(
    `select h.id, h.action, h.user_id, h.user_name, a.id as appointment_id, a.date::text as date,
            a.start_min, p.name as patient, o.name as client, ${iso('h.at')} as at
       from vet.appointment_history h
       join vet.appointments a on a.id = h.appointment_id
       left join vet.pets p on p.id = a.pet_id
       left join vet.owners o on o.id = a.owner_id
      where h.user_id is distinct from $1 and h.id > $2
      order by h.id desc limit 50`,
    [req.user.id, Number(after ?? 0)],
  )
  const me = await one(`select ${iso('last_read')} as "lastRead" from vet.users where id = $1`, [req.user.id])
  res.json({
    items: rows.map((r) => ({
      id: String(r.id),
      type: r.action,
      by: { id: r.user_id ? String(r.user_id) : null, name: r.user_name },
      source: 'staff',
      appointmentId: String(r.appointment_id),
      patient: r.patient || 'Mascota eliminada',
      client: r.client || 'Cliente eliminado',
      date: r.date,
      time: hhmm(r.start_min),
      at: r.at,
    })),
    lastRead: me.lastRead || '',
  })
})

router.post('/notifications/read', requireUser, async (req, res) => {
  const row = await one(
    `update vet.users set last_read = now() where id = $1 returning ${iso('last_read')} as "lastRead"`,
    [req.user.id],
  )
  res.json(row)
})

export default router
