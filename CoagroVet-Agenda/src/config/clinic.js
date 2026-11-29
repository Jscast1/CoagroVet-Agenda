// Datos fijos del negocio. No son datos de la API: si el propietario quiere
// cambiarlos desde Ajustes, hay que crear GET /settings y leerlos de ahí.

export const CATEGORY = 'COAGROPET-SPA'

// Toda cita reserva el mismo tiempo, sin importar los servicios elegidos.
export const APPOINTMENT_DURATION = 150 // minutos (2 h 30 min)

// Texto que se muestra en la pantalla de Servicios
// (confirmar con el propietario; debe coincidir con SCHEDULE).
export const CLINIC_HOURS = 'Lunes a sábado, de 8:00 AM a 5:00 PM'

// Horario que usa el cálculo de disponibilidad.
export const SCHEDULE = {
  openMin: 8 * 60, // 8:00 AM, en minutos desde medianoche
  closeMin: 17 * 60, // 5:00 PM
  slotStepMin: 30, // cada cuánto se ofrece una hora
  closedWeekdays: [0], // 0 = domingo
}
