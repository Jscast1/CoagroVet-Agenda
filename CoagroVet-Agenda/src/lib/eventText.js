import { formatShortDate, formatTime } from './dates.js'

const VERBS = {
  agendada: 'agendó una cita para',
  completada: 'completó la cita de',
  cancelada: 'canceló la cita de',
}

// Texto de un aviso para mostrar en la campana y en los avisos emergentes
export function describeEvent(event) {
  return {
    title: `${event.by.name} ${VERBS[event.type]} ${event.patient}`,
    detail: `${formatShortDate(event.date)} · ${formatTime(event.time)} · Dueño: ${event.client}`,
  }
}
