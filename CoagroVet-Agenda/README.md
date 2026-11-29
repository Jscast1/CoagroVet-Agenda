# Coagro Vet · Frontend de agendado de citas

Stack: React + Vite + Tailwind v4 + React Router.

## Iniciar
    npm install
    npm run dev

## Marca
Colores en `src/index.css` (bloque @theme): navy #163359, naranja #EC7B2D, gris #F2F2F2.
Logo: reemplazar `public/logo.svg` por el logo oficial.

## Estructura
- `src/api/`  todo el acceso a datos, un archivo por dominio (ver `src/api/README.md`)
- `src/config/`  datos fijos del negocio (nombre, horario, duración de cita)
- `src/lib/`  utilidades puras: fechas, texto, menú (`nav.js`), estilos
- `src/context/`  sesión, tema y avisos
- `src/components/layout/`  sidebar, topbar y layout base
- `src/components/`  componentes reutilizables
- `src/pages/`  una pantalla por módulo
