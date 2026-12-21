# Arquitectura del Proyecto — Saber Pro Simulator (Monolito Modular + Clean Architecture)

Este repositorio utiliza un **monorepo con npm workspaces** (`Opción A mejorada`) con **Angular 22**, **NestJS 12**, **Supabase** y el paquete de contratos compartidos `@app/shared`.

## Módulos de negocio implementados

### Backend (`apps/api/src/modules/`)
Cada módulo implementa las 4 capas de Arquitectura Limpia (`domain`, `application`, `infrastructure`, `presentation`):
- **`health`**: monitoreo `/api/v1/health`.
- **`auth`**: sincronización y actualización de perfiles (`/api/v1/auth/me`).
- **`exam-modules`**: catálogo de los 9 módulos y estadísticas por usuario (`/api/v1/modules`, `/api/v1/modules/:slug`).
- **`attempts`**: generación aleatoria (`ExamRandomizerService`), autoguardado, calificación (opción múltiple + ensayo), revisión y descarga PDF (`/api/v1/attempts/**`).
- **`history`**: historial filtrable, KPIs y repetición (`retry_full` / `retry_incorrect`) vinculada mediante `parent_attempt_id` (`/api/v1/history/**`).
- **`content-ingestion`**: ingesta JSON masiva y sincronización desde fuentes abiertas/paramétricas (protegido con `AdminRoleGuard`).

### Integraciones (`apps/api/src/integrations/`)
- **`parametric-generator`**: generación determinista sin tokens de ítems numéricos (`razonamiento-cuantitativo`, `formulacion-proyectos`, `pensamiento-cientifico`).
- **`essay-evaluator`**: rúbrica heurística local de 3 dimensiones para *Comunicación Escrita* (`forma_expresion`, `planteamiento_definido`, `organizacion_texto`).
- **`pdf-report`**: generación de reportes PDF multipágina con `pdfkit`.
- **`public-sources`**: adaptadores abiertos (`WikipediaEsSourceAdapter`, `DatamuseEnglishSourceAdapter`, `OpenAlexSourceAdapter`) y `PublicSourcesRegistry`.

### Frontend (`apps/web/src/app/features/`)
Con dominio 100% puro verificado por ESLint (`no-restricted-imports` en `apps/web/eslint.config.mjs`):
- **`auth`**: Login (Email + Google OAuth), Registro (SMTP), Recuperación, Reset y Callback OAuth.
- **`dashboard`**: tarjetas de los 9 módulos con filtros por categoría y progreso del estudiante.
- **`exam`**: ejecutor de examen (panel dividido, cronómetro, mapa de preguntas, autoguardado, editor de ensayo) + revisión inmediata en el mismo módulo y descarga PDF.
- **`history`**: filtros (módulo, baja calificación `< 60%`), métricas globales, descarga PDF y repetición completa o de preguntas falladas.

## Base de datos y seguridad (`supabase/`)
- **Migración**: [supabase/migrations/20261221000001_initial_schema.sql](file:///d:/prueba%20test/supabase/migrations/20261221000001_initial_schema.sql) (10 tablas, índices, triggers `handle_new_user` / `set_updated_at` y políticas RLS).
- **Semilla**: [supabase/seed.sql](file:///d:/prueba%20test/supabase/seed.sql) (9 módulos, competencias, ítems 100% originales con explicaciones completas y recursos públicos).
- **Anti-trampa**: `stimuli`, `questions` y `question_options` no tienen política de lectura directa para clientes; se consultan únicamente desde NestJS usando `service_role`, omitiendo `isCorrect` y `explanation` mientras `status === 'in_progress'`.
