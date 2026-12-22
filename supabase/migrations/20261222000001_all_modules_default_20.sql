-- =============================================================================
-- Establecer 20 preguntas por defecto en todos los módulos activos de opción múltiple
-- (Comunicación Escrita mantiene 1 ensayo por intento)
-- =============================================================================

update public.exam_modules
set default_question_count = 20
where is_active = true
  and supports_essay = false
  and default_question_count < 20;
