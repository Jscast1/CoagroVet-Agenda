// Utilidades de texto para búsquedas y comparaciones

// Sin tildes, en minúsculas y sin espacios en los extremos
export const normalize = (s = '') =>
  s.toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Número de identidad comparable: solo letras y números, en mayúsculas
export const normDni = (s = '') => s.replace(/[^0-9a-z]/gi, '').toUpperCase()

export const onlyDigits = (s = '') => s.replace(/\D/g, '')

export const slugify = (s) =>
  normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'servicio'
