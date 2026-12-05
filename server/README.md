# Servidor de Coagro Vet (Express + Supabase)

Es la puerta entre el frontend y la base de datos. Reemplaza a `veterinaria-API/` (Odoo)
y respeta el mismo contrato (ver `veterinaria-API/API.md`).

## Puesta en marcha
1. Crea el proyecto en Supabase.
2. En **SQL Editor**, ejecuta completo `supabase/schema.sql`.
3. En esta carpeta:

       npm install
       cp .env.example .env     # en PowerShell: copy .env.example .env

4. Completa `.env`:
   - `DATABASE_URL`: botón **Connect** > **Session pooler**.
   - `DATABASE_CA_CERT`: descarga el certificado en Database > Settings > SSL Configuration.
     No agregues `sslmode` a la URL: anularía el certificado.
5. Crea el administrador y arranca:

       npm run create-admin
       npm run dev

6. Comprueba http://localhost:3000/api/health
7. En la raíz del proyecto, crea `.env` con `VITE_API_URL=http://localhost:3000/api`
   y ejecuta `npm run dev`.

## Publicar
- Usa un servicio que ejecute Node (Render, Railway u otro) con carpeta raíz `server`,
  instalación `npm install` y arranque `npm start`.
- Variables: `DATABASE_URL`, `DATABASE_CA_CERT`, `CORS_ORIGIN` (URL del frontend), `TRUST_PROXY=1`.
- En Vercel (frontend): `VITE_API_URL=https://TU-SERVIDOR/api` y vuelve a desplegar.
- El freno de intentos de login vive en memoria: usa una sola instancia.

## Cosas a saber
- Las tablas están en el esquema `vet`. No lo agregues a los "Exposed schemas" de Supabase.
- Los usuarios son propios (tabla `vet.users`, contraseñas con bcrypt), no Supabase Auth.
- Horario, duración y zona horaria: tabla `vet.settings` (minutos desde medianoche).
- No migra datos desde Odoo: la base empieza vacía.
