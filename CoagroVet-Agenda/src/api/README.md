# Capa de API de Coagro Vet

Todo lo que la interfaz necesita del "servidor" pasa por esta carpeta. Los componentes
**nunca** leen `localStorage` ni hablan con el backend directamente: solo importan
funciones de `src/api/<dominio>.js`.

Hoy cada función guarda y lee en el navegador (modo simulado). Cuando exista el backend
se reemplaza **el cuerpo** de cada función por una llamada HTTP; nombres, parámetros y
lo que devuelven no cambian, así que ningún componente se toca.

## Mapa

| Archivo | Qué contiene | Endpoints previstos |
|---|---|---|
| `appointments.js` | citas del día y del mes, cambio de estado, disponibilidad, crear cita | `GET/POST /appointments`, `PATCH /appointments/:id`, `GET /availability` |
| `owners.js` | buscar clientes, buscar por DNI, eliminar | `GET /owners`, `GET /owners/:id/deletion-impact`, `DELETE /owners/:id` |
| `pets.js` | expediente de la mascota, eliminar | `GET /pets/:id/record`, `GET /pets/:id/deletion-impact`, `DELETE /pets/:id` |
| `services.js` | catálogo de servicios (CRUD + activar) | `GET/POST /services`, `PUT/PATCH/DELETE /services/:id` |
| `reports.js` | informes y registro de accesos (admin) | `GET /admin/reports`, `GET /admin/logins` |
| `auth.js` | login, logout, perfil, verificar contraseña del admin | `POST /auth/login`, `POST /auth/logout`, `GET /me`, `POST /admin/verify-password` |
| `employees.js` | cuentas de empleados (admin) | `GET/POST /admin/employees`, `PUT/DELETE /admin/employees/:id` |
| `notifications.js` | avisos entre usuarios | `GET /notifications`, `GET /notifications/stream`, `POST /notifications/read` |
| `session.js` | sesión actual (hoy `sessionStorage`; luego el token) | — |
| `mock/` | **Temporal.** Almacenamiento en el navegador, datos iniciales y reglas simuladas | — |

Cada archivo empieza con un bloque que lista sus endpoints y lo que devuelven.

## Cómo conectar el backend (un dominio a la vez)

1. Crear `src/api/http.js` con un `request(method, path, body)` que agregue
   `VITE_API_URL`, el token de `session.js`, convierta errores del servidor en
   `Error(message)` y cierre la sesión si responde 401.
2. En el dominio elegido, reemplazar el cuerpo de cada función por `request(...)`.
3. Borrar de ese archivo los imports de `./mock/*` que ya no use.
4. Cuando ningún archivo importe `mock/`, eliminar la carpeta.

## Reglas que el servidor debe aplicar (hoy las simula `mock/guards.js`)

- El rol y la identidad salen del **token**, nunca de lo que mande el navegador.
- Solo el administrador: servicios (crear, editar, activar, eliminar), empleados,
  informes, accesos y eliminar clientes o expedientes.
- Las contraseñas se guardan cifradas (bcrypt o argon2). Por eso
  `revealEmployeePassword` no podrá existir: se cambia por restablecer contraseña.
- Crear cita es una sola transacción: dueño nuevo (DNI único) + mascota nueva +
  validar horario libre y no pasado + guardar quién la creó.
- Los avisos los crea el servidor al agendar, completar o cancelar; el frontend deja de
  publicarlos.

## Fuera de esta carpeta

- `src/config/clinic.js`: nombre del negocio, duración de la cita y horario.
- `src/lib/`: utilidades puras (fechas, texto, estilos). No hablan con datos.
