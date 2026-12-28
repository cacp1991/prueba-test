# Arquitectura del Proyecto — Saber Pro Simulator (Monolito Modular + Clean Architecture)

Este repositorio utiliza un **monorepo con npm workspaces** (`apps/web`, `apps/api`, `packages/shared`) con **Angular 22**, **NestJS 12**, **Supabase** y el paquete de contratos compartidos `@app/shared`.

## Módulos de negocio implementados

### Backend (`apps/api/src/modules/`)
Cada módulo implementa las 4 capas de Arquitectura Limpia (`domain`, `application`, `infrastructure`, `presentation`):
- **`health`**: monitoreo `/api/v1/health` (usado por Render/Docker healthcheck).
- **`auth`**: sincronización y actualización de perfiles (`/api/v1/auth/me`) con soporte para metadatos de Google OAuth (`avatar_url` / `picture`) y validación estricta de protocolo en `avatarUrl`.
- **`exam-modules`**: catálogo de los 9 módulos activos y estadísticas por usuario (`/api/v1/modules` público con `OptionalSupabaseAuthGuard`, `/api/v1/modules/:slug` autenticado).
- **`attempts`**: historial completo antirepetición por usuario/módulo (IDs + firmas estructurales de estímulos/plantillas), generación síncrona previa cuando faltan preguntas inéditas, aleatorización (`ExamRandomizerService`), autoguardado, calificación (opción múltiple + ensayo), revisión y descarga PDF sanitizada (`/api/v1/attempts/**`).
- **`history`**: historial filtrable, KPIs y repetición (`retry_full` / `retry_incorrect`) vinculada mediante `parent_attempt_id` (`/api/v1/history/**`).
- **`content-ingestion`**: ingesta JSON masiva deduplicada por `fingerprint` y enunciado normalizado, y sincronización desde fuentes abiertas/IA/paramétricas (protegido con `AdminRoleGuard`).

### Integraciones (`apps/api/src/integrations/`)
- **`ai-generator`**: `AiGeneratorService` con prioridad configurable (`AI_PROVIDER_ORDER`: `gemini,groq,openrouter`), modelos separados por coma, `reasoning_effort: 'low'` + fallback sin `response_format` en Groq `gpt-oss`, reintento breve ante `HTTP 503` en Gemini, `module-expert-profiles` (9 módulos en español por defecto, Inglés en inglés) y `question-similarity.util` (detección estructural de clones por ciudad/país/periodo/plantilla).
- **`quantitative-engine`**: motor determinista en TypeScript (`decimal.js`, `simple-statistics`, `mathjs`) que valida aritmética, regresión lineal y tablas sin depender del cálculo del LLM.
- **`parametric-generator`**: generador local de respaldo (solo invocado cuando IA y fuentes abiertas no producen ítems nuevos).
- **`essay-evaluator`**: rúbrica heurística local de 3 dimensiones para *Comunicación escrita*.
- **`pdf-report`**: generación de reportes PDF multipágina con `pdfkit`.
- **`public-sources`**: adaptadores con caché TTL y reintentos (`OpenAlex`, `Gutendex`, `WorldBank`, `DatosGov`, `OpenMeteo`, `Wikipedia`, `Datamuse`, `AiExpert`) gestionados por `PublicSourcesRegistry`.

### Frontend (`apps/web/src/app/features/`)
Con dominio 100% puro verificado por ESLint (`no-restricted-imports`), Signals + `OnPush` y lazy loading:
- **`auth`**: Email/Password, **Google OAuth PKCE** (`flowType: 'pkce'`, `returnUrl` sanitizado contra *open redirect*, callback resistente al doble canje), Recuperación y Reset.
- **`dashboard`**: tarjetas de los 9 módulos activos con filtros por categoría y progreso del estudiante.
- **`exam`**: ejecutor de examen (panel dividido, gráficos `Chart.js`, cronómetro, mapa de preguntas, autoguardado, editor de ensayo) + revisión inmediata y descarga PDF.
- **`history`**: filtros, métricas globales, descarga PDF y repetición completa o de preguntas falladas.
- **Seguridad HTTP**: `authInterceptor` adjunta `Authorization: Bearer` exclusivamente a peticiones dirigidas a `config.apiBaseUrl`.

## Base de datos, seguridad y rendimiento (`supabase/`)
- `20261221000001_initial_schema.sql`: 10 tablas, índices, triggers `handle_new_user` / `set_updated_at` y políticas RLS.
- `20261221000002_harden_trigger_functions.sql`: `search_path = public` fijo y `revoke execute` sobre `handle_new_user()`.
- `20261221000003`–`000006`: mínimos y defaults de 20 preguntas para *Lectura Crítica* y *Razonamiento Cuantitativo*.
- `20261228000001_google_oauth_profile_sync.sql`: fallback a `picture` y `full_name` recortado al crear usuarios desde Google OAuth.
- `20261228000002_harden_attempt_items_rls.sql`: `WITH CHECK` de propiedad en `attempt_items_update_own`.
- `20261228000003_optimize_rls_initplan_and_fk_indexes.sql`: `(select auth.uid())` en políticas RLS e índices de cobertura en las 8 llaves foráneas.
- **API hardening**: `trust proxy`, `helmet` (`no-referrer`, `DENY`, `same-origin`), CORS estricto por arreglo de orígenes, `Cache-Control: no-store` en endpoints privados, `ValidationPipe` (`whitelist` + `forbidNonWhitelisted`) y `ThrottlerGuard`.

## Despliegue en producción (Render + Vercel)

### Backend — Render ([render.yaml](file:///d:/prueba-test/render.yaml), [Dockerfile](file:///d:/prueba-test/apps/api/Dockerfile))
- Servicio Docker con `dockerContext: .`, `dockerfilePath: ./apps/api/Dockerfile`, `healthCheckPath: /api/v1/health`, usuario no-root (`node`), escucha en `0.0.0.0` usando `PORT` (fallback `API_PORT`).
- Variables requeridas en Render: `NODE_ENV=production`, `WEB_ORIGIN` (URL de Vercel), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, y al menos una clave IA (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) con sus modelos.

### Frontend — Vercel ([vercel.json](file:///d:/prueba-test/vercel.json), [configure-env.mjs](file:///d:/prueba-test/apps/web/scripts/configure-env.mjs))
- `Build Command`: `npm run build --workspace=packages/shared && npm run build:vercel --workspace=apps/web`
- `Output Directory`: `apps/web/dist/web/browser`
- Variables requeridas en Vercel: `API_BASE_URL` (ej. `https://tu-api.onrender.com/api/v1`). Opcionales para sobrescribir en build: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GOOGLE_CLIENT_ID`.
