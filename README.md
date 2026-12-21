# Angular + NestJS + Supabase — Monolito Modular (Clean Architecture)

Entorno base con estándar empresarial (**Opción A mejorada**: `npm workspaces` + monolito modular + Arquitectura Limpia) listo para iniciar desarrollo.

## Requisitos

- **Node.js** `>= 20.19.0`
- **npm** `>= 10.0.0`
- **Docker** (requerido solo si vas a levantar Supabase localmente con `supabase start`)

## Configuración inicial

1. **Instalar dependencias:**
   ```powershell
   npm install
   ```

2. **Configurar variables de entorno:**
   - Copia `apps/api/.env.example` a `apps/api/.env`.
   - Configura `supabaseUrl` y `supabaseAnonKey` en `apps/web/src/environments/environment.development.ts`.

3. **Compilar los contratos compartidos (`@app/shared`):**
   ```powershell
   npm run build --workspace=packages/shared
   ```

## Cómo iniciar Backend, Frontend y Supabase

> **Nota para Windows PowerShell**: si tu instalación de Node tiene `npm.ps1.cmd` en lugar de `npm.cmd`, usa los comandos directos con `--workspace=...` (abajo). Para habilitar también los scripts compuestos del `package.json` raíz (`npm run dev`, `npm run build`, `npm run lint`), puedes ejecutar una vez `npm config set script-shell "powershell.exe"` o reparar Node.js para restaurar `npm.cmd`.

### 1. Supabase local (opcional, requiere Docker Desktop activo)
```powershell
npx supabase start
npx supabase status
```

### 2. Backend — NestJS (Terminal 1)
```powershell
npm run start:dev --workspace=apps/api
```
- API Health: `http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/api/docs`

### 3. Frontend — Angular (Terminal 2)
```powershell
npm run start --workspace=apps/web
```
- Web App: `http://localhost:4200` (el proxy reenvía `/api` → `http://localhost:3000`)

## Comandos de verificación (build, lint y tests)

```powershell
# Compilar
npm run build --workspace=packages/shared
npm run build --workspace=apps/api
npm run build --workspace=apps/web

# Linter (incluye reglas de Arquitectura Limpia en Angular)
npm run lint --workspace=apps/api
npm run lint --workspace=apps/web

# Pruebas unitarias y E2E
npm run test --workspace=apps/api
npm run test:e2e --workspace=apps/api
npm run test --workspace=apps/web -- --watch=false

# Generar tipos de TypeScript desde tu Supabase local
npm run supabase:types
```

## Documentación

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Estructura completa, regla de dependencia y estándares.
- [docs/adr/0001-monolith-clean-architecture.md](docs/adr/0001-monolith-clean-architecture.md) — Decisiones técnicas principales.
