# Arquitectura del Proyecto — Monolito Modular + Arquitectura Limpia

Este repositorio utiliza un **monorepo con npm workspaces** (`Opción A mejorada`) que agrupa el frontend (**Angular 22**), el backend (**NestJS 12**), los contratos compartidos (`@app/shared`), la configuración local de **Supabase** y el pipeline de CI.

## Estructura de carpetas

```text
.
├── .github/
│   └── workflows/
│       └── ci.yml                  # Build, lint y tests (unit + E2E) en CI
├── apps/
│   ├── api/                        # Backend NestJS 12 (Monolito modular)
│   │   ├── src/
│   │   │   ├── config/             # Validación de variables de entorno (Zod)
│   │   │   ├── integrations/       # Integraciones externas (pagos, SMTP, OAuth...)
│   │   │   ├── shared/             # Kernel transversal (domain, application, infrastructure)
│   │   │   │   ├── domain/
│   │   │   │   │   ├── entities/
│   │   │   │   │   ├── errors/
│   │   │   │   │   └── value-objects/
│   │   │   │   ├── application/
│   │   │   │   │   ├── ports/
│   │   │   │   │   └── results/
│   │   │   │   └── infrastructure/
│   │   │   │       ├── decorators/     # @CurrentUser()
│   │   │   │       ├── filters/        # GlobalExceptionFilter
│   │   │   │       ├── guards/         # SupabaseAuthGuard
│   │   │   │       ├── interceptors/   # ResponseTransformInterceptor
│   │   │   │       ├── logger/         # ConsoleLogger estructurado (JSON en prod)
│   │   │   │       └── supabase/       # SupabaseModule & SupabaseService
│   │   │   ├── modules/            # Contextos delimitados (feature modules)
│   │   │   │   └── health/         # Módulo de referencia con 4 capas
│   │   │   │       ├── domain/
│   │   │   │       │   ├── entities/
│   │   │   │       │   ├── repositories/
│   │   │   │       │   └── value-objects/
│   │   │   │       ├── application/
│   │   │   │       │   ├── dto/
│   │   │   │       │   ├── ports/
│   │   │   │       │   └── use-cases/
│   │   │   │       ├── infrastructure/
│   │   │   │       │   ├── adapters/
│   │   │   │       │   └── mappers/
│   │   │   │       ├── presentation/
│   │   │   │       │   ├── controllers/
│   │   │   │       │   └── dto/
│   │   │   │       └── health.module.ts
│   │   │   ├── app.module.ts       # Config, Throttler, Supabase y módulos de negocio
│   │   │   ├── app.setup.ts        # Helmet, CORS, /api/v1, Pipes, Filters, Swagger
│   │   │   └── main.ts
│   │   └── test/
│   │       └── app.e2e-spec.ts     # Pruebas E2E usando configureApp()
│   │
│   └── web/                        # Frontend Angular 22 (Standalone)
│       ├── eslint.config.mjs       # ESLint + angular-eslint + límites de Clean Architecture
│       ├── proxy.conf.json         # Proxy local /api -> http://localhost:3000
│       └── src/
│           ├── app/
│           │   ├── core/           # Singletons: config, auth, guards, interceptors, layout
│           │   ├── shared/         # Componentes UI reutilizables, pipes, directivas, utils
│           │   ├── features/       # Módulos funcionales en Arquitectura Limpia
│           │   │   └── home/
│           │   │       ├── domain/
│           │   │       │   ├── models/
│           │   │       │   └── repositories/   # Interfaces puras (sin @angular/*)
│           │   │       ├── application/
│           │   │       │   ├── tokens/         # InjectionToken del feature
│           │   │       │   └── use-cases/
│           │   │       ├── infrastructure/
│           │   │       │   ├── adapters/
│           │   │       │   └── mappers/
│           │   │       ├── presentation/
│           │   │       │   ├── components/
│           │   │       │   └── pages/
│           │   │       └── home.routes.ts
│           │   ├── app.config.ts
│           │   └── app.routes.ts
│           └── environments/
│
├── packages/
│   └── shared/                     # Contratos TypeScript compartidos (@app/shared)
├── supabase/                       # Configuración, migraciones y seed de Supabase CLI
└── docs/
    ├── ARCHITECTURE.md
    └── adr/
        └── 0001-monolith-clean-architecture.md
```

## Regla de dependencia (Clean Architecture)

Las dependencias siempre apuntan **hacia adentro**:

```text
presentation ──▶ application ──▶ domain ◀── infrastructure
```

- **Domain**: TypeScript puro. Sin imports de NestJS, Angular, RxJS ni Supabase. En `apps/web`, esto se valida automáticamente con ESLint (`no-restricted-imports` en [eslint.config.mjs](file:///d:/prueba%20test/apps/web/eslint.config.mjs)).
- **Application**: Casos de uso que orquestan entidades y puertos del dominio. En Angular, los `InjectionToken` viven en `application/tokens/`.
- **Infrastructure**: Implementaciones concretas (adaptadores HTTP/Supabase, mappers, filtros, guards, interceptores, decoradores, logger).
- **Presentation**: Controladores NestJS (con Swagger y DTOs validados) / páginas y componentes Angular. No acceden directamente a Supabase ni contienen lógica de negocio.

## Estándares de API y seguridad

- **Prefijo y versionado**: todas las rutas se exponen bajo `/api/v1` (por ejemplo, `GET /api/v1/health`).
- **Documentación OpenAPI (Swagger)**: disponible en `http://localhost:3000/api/docs` en desarrollo.
- **Seguridad base**: `helmet` para cabeceras HTTP, `@nestjs/throttler` (`100 req / 60 s`) global y `ValidationPipe` estricto (`whitelist`, `forbidNonWhitelisted`, `transform`).
- **Observabilidad**: logger estructurado en `apps/api/src/shared/infrastructure/logger/logger.config.ts` (formato JSON en producción).
- **Proxy local en Angular**: `proxy.conf.json` reenvía `/api` a `http://localhost:3000`, evitando problemas de CORS en desarrollo y replicando el esquema de reverse proxy de producción.
- **Tipado de Supabase**: cuando tengas Supabase local corriendo, genera tipos con `npm run supabase:types` hacia `packages/shared/src/database.types.ts`.

## Reglas del monolito modular

1. Cada módulo en `apps/api/src/modules/<feature>` representa un contexto delimitado.
2. Un módulo **no** debe importar repositorios ni adaptadores internos de otro módulo; la comunicación entre módulos ocurre mediante sus **casos de uso / puertos exportados**.
3. Las integraciones con proveedores externos transversales (SMTP, pagos, OAuth, etc.) viven en `apps/api/src/integrations/`.
4. Los tipos DTO compartidos entre backend y frontend viven en `packages/shared` (`@app/shared`).
5. Las migraciones de base de datos se versionan en `supabase/migrations/`.
6. Mantener `SUPABASE_SERVICE_ROLE_KEY` **exclusivamente** en el backend (`apps/api/.env`). El frontend solo usa `SUPABASE_ANON_KEY`.

## Decisiones de arquitectura (ADR)

- [ADR 0001 — Monolito Modular con Clean Architecture sobre npm workspaces](adr/0001-monolith-clean-architecture.md)
