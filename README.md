# Saber Pro Practice & Exam Simulator — 9 Módulos

Plataforma SaaS / pública de simulación y práctica para **Saber Pro** construida sobre un **monolito modular con Arquitectura Limpia** (**Angular 22 + NestJS 12 + Supabase + `@app/shared`**).

## Capacidades principales

- **Autenticación Supabase Auth**: Email/Contraseña con verificación **SMTP**, recuperación de contraseña y **Google OAuth**.
- **9 Módulos de evaluación**: Lectura Crítica, Razonamiento Cuantitativo, Competencias Ciudadanas, Inglés CEFR A1–B2, Comunicación Escrita (ensayo argumentativo con rúbrica de 3 dimensiones), Diseño de Software, Formulación/Evaluación/Gestión de Proyectos, Pensamiento Científico y Simulacro Integral.
- **Motor aleatorio y alimentación sin gastar tokens pagos**:
  - Selección aleatoria no repetitiva con agrupación coherente de lecturas/casos y mezcla de opciones A–D.
  - Generador paramétrico determinista para módulos cuantitativos, proyectos y estadística.
  - Conectores de fuentes públicas abiertas (Wikipedia ES, Datamuse, OpenAlex) e importador masivo JSON (`/api/v1/content-ingestion/import`, admin).
- **Revisión inmediata y PDF**: validación en el mismo módulo con explicaciones de respuestas correctas, distractores y recursos públicos (`reading`, `video`, `audio`, `forum`), más descarga en **PDF** (`pdfkit`).
- **Módulo de Historial y Repetición**: filtros por módulo y calificación baja (`< 60%`), repetición completa o **solo de preguntas falladas** con comparativa de mejora (`intento anterior → nuevo`).

## Requisitos

- **Node.js** `>= 20.19.0`
- **npm** `>= 10.0.0`
- **Docker Desktop** (solo si usas Supabase local)

## Configuración inicial

1. **Instalar dependencias:**
   ```powershell
   npm install
   ```
2. **Levantar Supabase local y aplicar esquema + semilla de los 9 módulos:**
   ```powershell
   npx supabase start
   npx supabase db reset
   npx supabase status
   ```
   *(El servidor SMTP local de pruebas queda en `http://127.0.0.1:54324`.)*
3. **Variables de entorno:**
   - Copia `apps/api/.env.example` a `apps/api/.env` y completa `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`.
   - Completa `supabaseUrl` y `supabaseAnonKey` en `apps/web/src/environments/environment.development.ts`.
4. **Compilar contratos compartidos (`@app/shared`):**
   ```powershell
   npm run build --workspace=packages/shared
   ```

## Cómo iniciar Backend y Frontend

> **Nota para Windows PowerShell**: usa los comandos directos con `--workspace=...` si tu instalación de Node tiene `npm.ps1.cmd` en lugar de `npm.cmd`.

### Backend — NestJS (Terminal 1)
```powershell
npm run start:dev --workspace=apps/api
```
- API Health: `http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/api/docs`

### Frontend — Angular (Terminal 2)
```powershell
npm run start --workspace=apps/web
```
- Aplicación Web: `http://localhost:4200` (proxy `/api` → `http://localhost:3000`)

## Verificación (build, lint y tests)

```powershell
npm run build --workspace=packages/shared
npm run build --workspace=apps/api
npm run build --workspace=apps/web
npm run lint --workspace=apps/api
npm run lint --workspace=apps/web
npm run test --workspace=apps/api
npm run test:e2e --workspace=apps/api
npm run test --workspace=apps/web -- --watch=false
```

## Despliegue a producción

- **Frontend (`apps/web`)**: Vercel o Cloudflare Pages (incluye [apps/web/vercel.json](apps/web/vercel.json) para rutas SPA). Configura `apiBaseUrl`, `supabaseUrl` y `supabaseAnonKey` en `apps/web/src/environments/environment.ts`.
- **Backend (`apps/api`)**: Railway, Render o Fly.io usando [apps/api/Dockerfile](apps/api/Dockerfile) (healthcheck en `/api/v1/health`).
- **Supabase Cloud**: ejecuta las migraciones de `supabase/migrations/`, configura un proveedor SMTP productivo (**Resend / Brevo / Postmark** con SPF/DKIM/DMARC) y habilita **Google OAuth** con tu `Redirect URL`.

Consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/adr/0001-monolith-clean-architecture.md](docs/adr/0001-monolith-clean-architecture.md) para el detalle arquitectónico.
