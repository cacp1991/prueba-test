# ADR 0001 — Monolito Modular con Clean Architecture sobre npm workspaces

- **Estado**: Aceptado
- **Fecha**: 2026-12-20

## Contexto

El proyecto combina un backend (**NestJS 12**), un frontend (**Angular 22**), un paquete de contratos compartidos (`@app/shared`) y base de datos gestionada por **Supabase**. Se requiere una estructura profesional, mantenible y alineada con buenas prácticas empresariales sin añadir complejidad operativa innecesaria.

## Decisión

1. **Monorepo con `npm workspaces` (Opción A mejorada)**
   - Se mantiene `npm workspaces` (`apps/api`, `apps/web`, `packages/shared`) usando directamente Angular CLI y Nest CLI, evitando el acoplamiento a plugins de terceros (como Nx) mientras el repositorio tenga 1 API + 1 Web.
   - Se incorporan prácticas operativas de nivel producción: carpeta `src/integrations/` en API, logger estructurado, `@CurrentUser()`, CI en GitHub Actions y ESLint con reglas arquitectónicas.

2. **Capa `domain` libre de frameworks**
   - `domain/` contiene únicamente TypeScript puro (entidades, modelos, value objects, errores de dominio y puertos).
   - En `apps/web`, ESLint (`no-restricted-imports` en `eslint.config.mjs`) bloquea importaciones de `@angular/*`, `@supabase/*`, `rxjs` y capas externas (`application`, `infrastructure`, `presentation`) dentro de `features/*/domain/`.

3. **Inyección de dependencias pragmática en `application`**
   - Los casos de uso en `application/use-cases/` pueden utilizar decoradores/tokens de inyección del framework (`@Injectable`/`@Inject` en NestJS, `@Injectable`/`inject` e `InjectionToken` en `application/tokens/` en Angular) para mantener un código conciso e idiomático sin capas de factory manuales.

4. **Endurecimiento del API y contratos**
   - Bootstrap centralizado en `apps/api/src/app.setup.ts` reutilizado tanto en `main.ts` como en pruebas E2E.
   - Versionado URI por defecto (`/api/v1`).
   - Seguridad base con `helmet`, rate limiting con `@nestjs/throttler`, validación estricta (`ValidationPipe`) y logging estructurado JSON en producción.
   - Documentación OpenAPI/Swagger expuesta en `/api/docs` fuera de producción y tests.
   - Migraciones de base de datos y seed gestionados exclusivamente desde `supabase/`, con generación de tipos en `packages/shared/src/database.types.ts` (`npm run supabase:types`).

## Consecuencias

- **Positivas**: menor fricción con actualizaciones de Angular/Nest, fronteras arquitectónicas verificables en CI, pruebas E2E fieles a producción y contratos compartidos tipados.
- **Compromisos**: si el repositorio crece a múltiples aplicaciones y decenas de librerías con varios equipos independientes, se reevaluará migrar la orquestación a Nx o Turborepo.
