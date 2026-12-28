-- =============================================================================
-- Lectura Crítica — Establecer 20 preguntas por defecto al iniciar prueba nueva
-- =============================================================================

update public.exam_modules
set default_question_count = 20
where slug = 'lectura-critica'
  and default_question_count < 20;
