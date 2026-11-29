// Datos iniciales del modo simulado. En la base de datos real son filas
// de las tablas de usuarios y servicios (ver scripts SQL).

// Contraseñas en texto plano: SOLO para desarrollo.
export const SEED_USERS = [
  { id: 'usr_admin', name: 'Administrador', username: 'admin', password: 'coagro123', role: 'admin', dni: '', phone: '', email: '', createdAt: new Date().toISOString(), createdBy: null },
  { id: 'usr_1', name: 'Empleado 1', username: 'empleado1', password: 'coagro123', role: 'employee', dni: '', phone: '', email: '', createdAt: new Date().toISOString(), createdBy: null },
  { id: 'usr_2', name: 'Empleado 2', username: 'empleado2', password: 'coagro123', role: 'employee', dni: '', phone: '', email: '', createdAt: new Date().toISOString(), createdBy: null },
]

export const SEED_SERVICES = [
  { id: 'bano', name: 'Baño', icon: 'droplets', active: true, description: 'Limpieza completa con shampoo adecuado al tipo de pelo y piel de tu mascota, con enjuague y secado.' },
  { id: 'bano-medicado', name: 'Baño medicado', icon: 'shield', active: true, description: 'Baño con productos terapéuticos para mascotas con alguna condición de piel. Se recomienda contar con indicación del veterinario.' },
  { id: 'corte-pelo', name: 'Corte de pelo', icon: 'scissors', active: true, description: 'Corte según la raza, el estilo que prefieras y las necesidades de tu mascota.' },
  { id: 'unas', name: 'Corte de uñas y limado', icon: 'paw', active: true, description: 'Recorte y limado de uñas para que tu mascota camine cómoda y evitar lastimaduras.' },
  { id: 'oidos', name: 'Limpieza de oídos', icon: 'ear', active: true, description: 'Higiene del oído externo para ayudar a prevenir malos olores, acumulación de cera e irritaciones.' },
  { id: 'dental', name: 'Higiene dental', icon: 'sparkles', active: true, description: 'Limpieza de dientes para reducir el sarro y el mal aliento.' },
  { id: 'deslanado', name: 'Deslanado', icon: 'wind', active: true, description: 'Retiro del pelo muerto del subpelo en razas de doble capa, para reducir la muda y mantener el pelaje fresco.' },
  { id: 'cepillado', name: 'Cepillado', icon: 'brush', active: true, description: 'Desenredado y retiro de pelo suelto para mantener el pelaje suave y sin nudos.' },
  { id: 'colorimetria', name: 'Colorimetría', icon: 'palette', active: true, description: 'Coloración y detalles de color con productos seguros para mascotas.' },
]
