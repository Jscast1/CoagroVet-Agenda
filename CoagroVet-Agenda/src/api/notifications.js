// ============================================================
// AVISOS
//   GET  /notifications          -> historial (más recientes primero)
//   GET  /notifications/stream   -> Server-Sent Events o WebSocket con los avisos nuevos
//   POST /notifications/read     -> marcar como leídos (el estado "leído" se guarda por usuario)
//
// Hoy los avisos viajan entre pestañas del mismo navegador. Con el backend, el SERVIDOR
// crea el aviso cada vez que se agenda, completa o cancela una cita (el frontend ya no
// llama a publishEvent), y deben llegar entre computadoras distintas.
// Cuando los clientes agenden desde casa, el servidor emite el mismo evento con
//   source: 'client' y by: { id: null, name: 'Un cliente' }.
//
// Evento: { id, type: 'agendada'|'completada'|'cancelada', by: {id, name}, source,
//           appointmentId, patient, client, date, time, at }
// ============================================================

import { onEvent, readEvents, readLastRead, writeLastRead } from './mock/events.js'

export const listEvents = readEvents

// Recibe cada aviso nuevo. Devuelve la función para cancelar la suscripción.
export const subscribe = onEvent

export const getLastRead = readLastRead

export const markRead = writeLastRead
