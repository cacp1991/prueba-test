-- =============================================================================
-- Saber Pro Practice & Exam Simulator — Seed Data (100% Original Content)
-- Idempotent: safe to run multiple times via `npx supabase db reset`
-- =============================================================================

-- 1. Nine Exam Modules (aligned with saber+ / Lovable and requirements PDF)
update public.exam_modules
set is_active = false
where slug in ('pensamiento-cientifico', 'simulacro-integral');

insert into public.exam_modules (slug, name, category, description, icon, default_question_count, default_duration_minutes, supports_essay, is_active, sort_order)
values
  ('lectura-critica', 'Lectura Crítica', 'generic', 'Lee entre líneas. Comprende, interpreta y construye tu propio criterio.', 'book-open', 20, 60, false, true, 1),
  ('razonamiento-cuantitativo', 'Razonamiento Cuantitativo', 'generic', 'Interpreta datos y encuentra soluciones a problemas cotidianos.', 'calculator', 20, 60, false, true, 2),
  ('competencias-ciudadanas', 'Competencias Ciudadanas', 'generic', 'Reflexiona sobre tu entorno y la vida en comunidad.', 'users', 20, 60, false, true, 3),
  ('comunicacion-escrita', 'Comunicación escrita', 'generic', 'Dale estructura, claridad y propósito a tus ideas.', 'pen-line', 1, 40, true, true, 4),
  ('ingles', 'Inglés', 'generic', 'Conecta con el mundo a través de un nuevo idioma.', 'languages', 20, 60, false, true, 5),
  ('diseno-de-software', 'Diseño de Software', 'specific', 'Transforma necesidades en soluciones de software.', 'code', 20, 60, false, true, 6),
  ('estudio-proyectual', 'Estudio Proyectual', 'specific', 'Explora ideas y construye propuestas con sentido.', 'shapes', 20, 60, false, true, 7),
  ('formulacion-proyectos-ingenieria', 'Formulación de Proyectos de Ingeniería', 'specific', 'Convierte una idea en un proyecto de ingeniería.', 'construction', 20, 60, false, true, 8),
  ('formulacion-proyectos', 'Formulación, Evaluación y Gestión de Proyectos', 'specific', 'Planea, evalúa y lleva tus proyectos al siguiente nivel.', 'kanban', 20, 60, false, true, 9)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  description = excluded.description,
  icon = excluded.icon,
  default_question_count = excluded.default_question_count,
  default_duration_minutes = excluded.default_duration_minutes,
  supports_essay = excluded.supports_essay,
  is_active = true,
  sort_order = excluded.sort_order;

-- 2. Competencies, Stimuli, Questions, Options and Study Resources
do $$
declare
  v_lc uuid;
  v_rc uuid;
  v_cc uuid;
  v_en uuid;
  v_ce uuid;
  v_ds uuid;
  v_fp uuid;
  v_ep uuid;
  v_fpi uuid;
  v_pc uuid;
  v_si uuid;

  v_comp_id uuid;
  v_stim_id uuid;
  v_q_id uuid;
begin
  select id into v_lc from public.exam_modules where slug = 'lectura-critica';
  select id into v_rc from public.exam_modules where slug = 'razonamiento-cuantitativo';
  select id into v_cc from public.exam_modules where slug = 'competencias-ciudadanas';
  select id into v_en from public.exam_modules where slug = 'ingles';
  select id into v_ce from public.exam_modules where slug = 'comunicacion-escrita';
  select id into v_ds from public.exam_modules where slug = 'diseno-de-software';
  select id into v_fp from public.exam_modules where slug = 'formulacion-proyectos';
  select id into v_ep from public.exam_modules where slug = 'estudio-proyectual';
  select id into v_fpi from public.exam_modules where slug = 'formulacion-proyectos-ingenieria';
  select id into v_pc from public.exam_modules where slug = 'pensamiento-cientifico';
  select id into v_si from public.exam_modules where slug = 'simulacro-integral';

  -- =========================================================================
  -- COMPETENCIES
  -- =========================================================================
  insert into public.competencies (module_id, name, affirmation, evidence) values
    (v_lc, 'Comprensión local', 'Identifica y entiende los contenidos locales que conforman un texto.', 'Reconoce el significado de palabras, expresiones y conectores según el contexto.'),
    (v_lc, 'Articulación global', 'Comprende cómo se articulan las partes de un texto para darle un sentido global.', 'Identifica tesis, argumentos secundarios y relación entre párrafos.'),
    (v_lc, 'Reflexión y evaluación', 'Reflexiona a partir de un texto y evalúa su contenido.', 'Reconoce implicaciones, supuestos, sesgos y estrategias argumentativas del autor.'),

    (v_rc, 'Interpretación y representación', 'Comprende y transforma la información cuantitativa y esquemática presentada en distintos formatos.', 'Extrae datos relevantes de tablas, gráficos y enunciados con tasas o porcentajes.'),
    (v_rc, 'Formulación y ejecución', 'Frente a un problema que involucre información cuantitativa, plantea e implementa estrategias.', 'Ejecuta cálculos proporcionales, promedios y proyecciones consistentes.'),
    (v_rc, 'Argumentación cuantitativa', 'Valida procedimientos y estrategias matemáticas utilizadas para dar solución a problemas.', 'Evalúa afirmaciones sobre probabilidad, tendencia e independencia de eventos.'),

    (v_cc, 'Conocimientos constitucionales', 'Comprende la estructura y garantías de la Constitución Política.', 'Reconoce situaciones en las que se protegen o vulneran derechos fundamentales.'),
    (v_cc, 'Pensamiento sistémico', 'Comprende que los problemas y sus soluciones involucran distintas dimensiones.', 'Identifica conflictos entre intereses sociales, económicos, ambientales y políticos.'),
    (v_cc, 'Multiperspectivismo y argumentación', 'Analiza posturas enfrentadas y valora la solidez de argumentos.', 'Distingue los intereses de cada actor sin emitir juicios personales.'),

    (v_en, 'Vocabulario y definiciones', 'Asocia definiciones sencillas con vocabulario frecuente (A1–B1).', 'Selecciona la palabra precisa según contexto semántico.'),
    (v_en, 'Interacción comunicativa', 'Completa intercambios cotidianos de manera coherente y pragmática.', 'Elige la respuesta adecuada a la intención comunicativa del interlocutor.'),
    (v_en, 'Gramática y lectura en contexto', 'Aplica estructuras gramaticales y comprende ideas principales en textos breves.', 'Selecciona formas verbales, conectores y preposiciones correctas en formato cloze.'),

    (v_ce, 'Producción argumentativa', 'Produce textos argumentativos coherentes, legibles y bien estructurados.', 'Sustenta una postura clara con introducción, desarrollo, conclusión y uso adecuado del idioma.'),

    (v_ds, 'Especificación y requisitos', 'Analiza una situación contextualizada para formular especificaciones técnicas y restricciones.', 'Diferencia decisiones bajo control propio de restricciones externas de terceros.'),
    (v_ds, 'Modelado y arquitectura', 'Propone modelos de dominio, casos de uso y arquitecturas coherentes con los requerimientos.', 'Aplica correctamente relaciones UML (generalización, composición, include, extend) y atributos de calidad.'),

    (v_fp, 'Formulación de proyectos', 'Identifica los componentes de los estudios de mercado, técnico, administrativo y legal.', 'Clasifica correctamente variables según el estudio correspondiente.'),
    (v_fp, 'Evaluación financiera', 'Estructura flujos de caja e indicadores para evaluar la viabilidad de un proyecto.', 'Distingue inversión inicial, gastos preoperativos, costos fijos y variables.'),
    (v_fp, 'Gestión y proyección', 'Proyecta recursos y presupuestos utilizando evidencia histórica.', 'Combina línea base con tasas de crecimiento para planificar capacidad.'),

    (v_ep, 'Comprensión proyectual y urbana', 'Comprende el proyecto arquitectónico y urbano de manera integral desde dimensiones espaciales, técnicas, urbanas y teóricas.', 'Reconoce criterios bioclimáticos, estructurales y de ordenamiento territorial (POT/PBOT/EOT) aplicables a una intervención.'),
    (v_ep, 'Argumentación espacial y normativa', 'Argumenta el proyecto arquitectónico y urbano a partir de relaciones entre las dimensiones espaciales, técnicas, urbanas y teóricas.', 'Justifica decisiones de diseño considerando la NSR-10, la Ley 388 de 1997 y el contexto urbano.'),

    (v_fpi, 'Responsabilidad disciplinar y ética', 'Reconoce su papel y responsabilidad disciplinar, social y ética como ingeniero en un contexto de desempeño profesional.', 'Evalúa dilemas éticos, de seguridad y de sostenibilidad ambiental en el ejercicio de la ingeniería.'),
    (v_fpi, 'Entorno y caracterización del proyecto', 'Reconoce e identifica condiciones políticas, legislativas, socioeconómicas, técnicas y ambientales del entorno.', 'Analiza restricciones regulatorias, sociales y técnicas relevantes para la formulación.'),
    (v_fpi, 'Formulación y evaluación metodológica', 'Formula y evalúa el proyecto apoyándose en un marco metodológico pertinente a partir del entorno y alternativas.', 'Calcula ruta crítica (AON/CPM), costos fijos/variables y criterios de viabilidad técnica y financiera.'),

    (v_pc, 'Análisis estadístico', 'Interpreta medidas de tendencia central, dispersión y distribuciones de datos.', 'Evalúa sesgo, mediana, desviación y validez de inferencias muestrales.'),
    (v_pc, 'Modelación y probabilidad', 'Modela fenómenos aleatorios y funcionales con rigor matemático.', 'Aplica probabilidad condicional, independencia y razones de cambio.'),

    (v_si, 'Integración multi-módulo', 'Integra competencias genéricas y específicas en condiciones similares al examen real.', 'Resuelve ítems interdisciplinares bajo restricción de tiempo.')
  on conflict (module_id, name) do nothing;

  -- =========================================================================
  -- 1. LECTURA CRITICA (4 original items + 1 shared stimulus)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-lc-001') then
    select id into v_comp_id from public.competencies where module_id = v_lc and name = 'Comprensión local';
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_lc,
      'Ciudades digitales y silencio público',
      'text',
      'En las últimas dos décadas, los espacios urbanos han incorporado pantallas, sensores y sistemas de notificación continua. Aunque estas herramientas facilitan la movilidad y el acceso inmediato a la información, no obstante, han reducido de manera notable los momentos de pausa compartida en parques y bibliotecas. Diversos urbanistas advierten que una ciudad hiperconectada sin lugares de descanso cognitivo incrementa el estrés ciudadano. Por consiguiente, planificar el silencio urbano no significa rechazar la tecnología, sino equilibrar su presencia con entornos que favorezcan la atención profunda y el diálogo presencial.',
      'Texto original elaborado para Saber Pro Simulator (uso educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_id, v_stim_id, 'single_choice', 'low',
      '¿Qué función cumple la expresión "no obstante" en la segunda oración del texto?',
      'El conector "no obstante" introduce un contraste entre una ventaja (facilitar movilidad e información) y una consecuencia negativa (reducción de momentos de pausa compartida).',
      'Identifica los conectores adversativos (sin embargo, no obstante, pero) buscando siempre la idea previa que se contrasta.',
      'curated', 'seed-lc-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Introducir un ejemplo que ilustra cómo las pantallas mejoran la movilidad urbana.', false, 'No ejemplifica la movilidad; por el contrario, introduce un efecto adverso.', 1),
      (v_q_id, 'B', 'Contrastar el beneficio de la conectividad con la pérdida de pausas compartidas.', true, 'Correcta: opone el aporte funcional de la tecnología a su impacto negativo en los espacios de descanso.', 2),
      (v_q_id, 'C', 'Reemplazar la hipótesis sobre el estrés urbano por una conclusión definitiva.', false, 'La hipótesis del estrés se menciona después y no sustituye la idea anterior.', 3),
      (v_q_id, 'D', 'Indicar una relación de causa y efecto entre el silencio y las bibliotecas.', false, 'No establece causalidad sino oposición entre dos aspectos de un mismo fenómeno.', 4);

    select id into v_comp_id from public.competencies where module_id = v_lc and name = 'Articulación global';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_id, v_stim_id, 'single_choice', 'medium',
      '¿Cuál de las siguientes afirmaciones expresa la tesis central defendida por el autor?',
      'La oración final sintetiza la postura del texto: no se trata de eliminar la tecnología, sino de equilibrarla con espacios urbanos de silencio y diálogo.',
      'Para hallar la tesis, revisa qué idea es defendida como propuesta o conclusión principal del párrafo.',
      'curated', 'seed-lc-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Las ciudades deben prohibir las pantallas en parques para evitar el estrés.', false, 'El autor aclara explícitamente que planificar el silencio no significa rechazar la tecnología.', 1),
      (v_q_id, 'B', 'La movilidad urbana depende exclusivamente de los sensores instalados en la calle.', false, 'El texto menciona que facilitan la movilidad, pero no que dependa exclusivamente de ellos.', 2),
      (v_q_id, 'C', 'El diseño urbano debe equilibrar la tecnología con espacios que protejan la atención y el encuentro.', true, 'Correcta: resume fielmente la propuesta central del último enunciado.', 3),
      (v_q_id, 'D', 'Las bibliotecas públicas han desaparecido debido a las notificaciones digitales.', false, 'Exagera el texto; solo afirma que han disminuido los momentos de pausa compartida.', 4);

    select id into v_comp_id from public.competencies where module_id = v_lc and name = 'Reflexión y evaluación';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_id, v_stim_id, 'single_choice', 'high',
      'Una alcaldía decide cerrar la red Wi-Fi gratuita de todas las plazas públicas para "promover el silencio urbano". De acuerdo con el texto, esta decisión sería:',
      'El autor propone un equilibrio entre tecnología y entornos de calma, no la supresión total del acceso digital en el espacio público.',
      'Evalúa si una medida extrema es coherente o contradice los matices planteados por el autor.',
      'curated', 'seed-lc-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Incompatible con la propuesta del texto, porque elimina la tecnología en vez de equilibrarla.', true, 'Correcta: el texto rechaza explícitamente interpretar el silencio urbano como un rechazo a la tecnología.', 1),
      (v_q_id, 'B', 'Totalmente coherente, porque el autor considera que la tecnología impide cualquier forma de diálogo.', false, 'Falso: el autor solo advierte sobre la ausencia de espacios de descanso cognitivo.', 2),
      (v_q_id, 'C', 'Indiferente, ya que el texto únicamente estudia el funcionamiento interno de las bibliotecas.', false, 'El texto abarca parques, bibliotecas y espacios urbanos en general.', 3),
      (v_q_id, 'D', 'Obligatoria, pues los urbanistas exigen retirar todos los sensores de las ciudades modernas.', false, 'Los urbanistas mencionados advierten sobre el estrés, pero no exigen retirar sensores.', 4);

    select id into v_comp_id from public.competencies where module_id = v_lc and name = 'Articulación global';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_id, null, 'single_choice', 'medium',
      'Considere la afirmación: "Toda política de salud preventiva reduce la demanda futura de hospitalización". ¿Cuál enunciado la contradice directamente?',
      'La contradicción lógica de una proposición universal afirmativa ("Toda A es B") es una particular negativa ("Alguna A no es B").',
      'Distingue entre contrarios extremos y contradicciones lógicas mínimas.',
      'curated', 'seed-lc-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Algunas campañas preventivas se enfocan en hábitos alimentarios.', false, 'No contradice la afirmación; solo describe un ejemplo de campaña.', 1),
      (v_q_id, 'B', 'Al menos una política de salud preventiva no reduce la demanda futura de hospitalización.', true, 'Correcta: un solo contraejemplo basta para negar una afirmación universal.', 2),
      (v_q_id, 'C', 'La hospitalización suele ser más costosa que la prevención primaria.', false, 'Es un enunciado compatible sobre costos, no una negación.', 3),
      (v_q_id, 'D', 'Ciertas enfermedades crónicas requieren controles periódicos en clínicas.', false, 'No refuta la relación planteada en la premisa inicial.', 4);
  end if;

  -- =========================================================================
  -- 2. RAZONAMIENTO CUANTITATIVO (4 original items + parametric generator)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-rc-001') then
    select id into v_comp_id from public.competencies where module_id = v_rc and name = 'Interpretación y representación';
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_rc,
      'Uso trimestral de transporte público por modalidad',
      'table',
      E'| Trimestre | Bus | Metro | Bicicleta pública | Total |\n| --- | --- | --- | --- | --- |\n| T1 | 120.000 | 80.000 | 20.000 | 220.000 |\n| T2 | 110.000 | 95.000 | 25.000 | 230.000 |\n| T3 | 105.000 | 115.000 | 30.000 | 250.000 |\n| T4 | 100.000 | 125.000 | 35.000 | 260.000 |',
      'Datos sintéticos creados para Saber Pro Simulator.',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_id, v_stim_id, 'single_choice', 'low',
      'Según la tabla, entre T1 y T4 el uso de bicicleta pública aumentó en:',
      'Pasa de 20.000 en T1 a 35.000 en T4. Variación porcentual = (35.000 - 20.000) / 20.000 = 15.000 / 20.000 = 75%.',
      'Para calcular variación porcentual usa siempre ((Final - Inicial) / Inicial) × 100.',
      'curated', 'seed-rc-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '15 %', false, 'Confunde la diferencia en miles (15.000) con el porcentaje respecto a la base.', 1),
      (v_q_id, 'B', '42,9 %', false, 'Divide por el valor final (35.000) en lugar del valor inicial (20.000).', 2),
      (v_q_id, 'C', '75 %', true, 'Correcta: (35.000 − 20.000) / 20.000 = 0,75 = 75 %.', 3),
      (v_q_id, 'D', '175 %', false, 'Corresponde al factor relativo total (35.000 / 20.000), no al aumento.', 4);

    select id into v_comp_id from public.competencies where module_id = v_rc and name = 'Formulación y ejecución';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_id, v_stim_id, 'single_choice', 'medium',
      '¿Qué porcentaje del total de viajes del año correspondieron al servicio de Metro?',
      'Total Metro = 80 + 95 + 115 + 125 = 415 mil. Total anual = 220 + 230 + 250 + 260 = 960 mil. Proporción = 415 / 960 ≈ 43,2 %. ',
      'Suma columnas con cuidado antes de dividir parte sobre todo.',
      'curated', 'seed-rc-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '36,4 %', false, 'Subestima el acumulado del Metro en los cuatro trimestres.', 1),
      (v_q_id, 'B', '43,2 %', true, 'Correcta: 415.000 / 960.000 ≈ 0,4323 (43,2 %).', 2),
      (v_q_id, 'C', '48,1 %', false, 'Usa únicamente los datos de T4 (125 / 260 = 48,1 %) en lugar del total anual.', 3),
      (v_q_id, 'D', '54,0 %', false, 'No corresponde a la proporción del Metro en la tabla.', 4);

    select id into v_comp_id from public.competencies where module_id = v_rc and name = 'Argumentación cuantitativa';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Un analista afirma que en todos los trimestres el número de viajes en bus disminuyó a la misma tasa porcentual. Esta afirmación es:',
      'T1→T2 baja 10/120 (8,33 %), T2→T3 baja 5/110 (4,55 %), T3→T4 baja 5/105 (4,76 %). Las tasas no son iguales.',
      'No confundas disminuciones absolutas parecidas con tasas porcentuales constantes.',
      'curated', 'seed-rc-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Verdadera, porque siempre baja en múltiplos de 5.000 viajes.', false, 'Primero baja 10.000 y luego 5.000; además una diferencia fija sobre bases distintas cambia la tasa.', 1),
      (v_q_id, 'B', 'Falsa, porque tanto la reducción absoluta como la base cambian entre trimestres.', true, 'Correcta: 10/120 ≠ 5/110 ≠ 5/105.', 2),
      (v_q_id, 'C', 'Verdadera, porque el total de viajes crece en todos los trimestres.', false, 'El crecimiento del total no implica tasa constante en el bus.', 3),
      (v_q_id, 'D', 'Indeterminable, pues faltan datos de fines de semana.', false, 'Los totales trimestrales sí permiten calcular directamente las tasas.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_id, null, 'single_choice', 'high',
      'Al lanzar un dado equilibrado tres veces seguidas, se obtuvo un 6 en los dos primeros lanzamientos. ¿Cuál es la probabilidad de obtener un 6 en el tercer lanzamiento?',
      'Los lanzamientos de un dado justo son eventos independientes; el historial no altera la probabilidad del siguiente evento (1/6).',
      'Evita la falacia del apostador: en eventos independientes la probabilidad permanece constante.',
      'curated', 'seed-rc-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '1/216, porque debe multiplicarse por los resultados anteriores.', false, '1/216 es la probabilidad conjunta antes de lanzar, no la condicional del tercer lanzamiento.', 1),
      (v_q_id, 'B', '1/6, porque los lanzamientos son eventos independientes.', true, 'Correcta: cada lanzamiento tiene probabilidad 1/6 sin importar los anteriores.', 2),
      (v_q_id, 'C', 'Menor que 1/6, porque ya salieron dos veces el número 6.', false, 'Incurre en la falacia del apostador; el dado no tiene memoria.', 3),
      (v_q_id, 'D', '1/3, porque el 6 mantiene una racha favorable.', false, 'La frecuencia previa no modifica la probabilidad teórica de un dado equilibrado.', 4);
  end if;

  -- =========================================================================
  -- 3. COMPETENCIAS CIUDADANAS (4 original items)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-cc-001') then
    select id into v_comp_id from public.competencies where module_id = v_cc and name = 'Conocimientos constitucionales';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_cc, v_comp_id, null, 'single_choice', 'low',
      'Una entidad pública niega a un ciudadano la entrega de información sobre un contrato de obras municipales que no tiene reserva legal. ¿Qué mecanismo constitucional es el más idóneo para solicitarla formalmente?',
      'El derecho de petición (Art. 23 de la Constitución Política) permite solicitar información pública de interés general o particular; para exigir su cumplimiento judicial existe el recurso de insistencia / tutela según el caso.',
      'Repasa los mecanismos de participación y protección: petición, tutela, acción popular y acción de cumplimiento.',
      'curated', 'seed-cc-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'El hábeas corpus.', false, 'Protege exclusivamente el derecho a la libertad personal ante detenciones arbitrarias.', 1),
      (v_q_id, 'B', 'El derecho de petición de información.', true, 'Correcta: garantiza el acceso oportuno a documentos públicos sin reserva legal.', 2),
      (v_q_id, 'C', 'La acción de repetición.', false, 'Es una acción del Estado contra un servidor público por dolo o culpa grave.', 3),
      (v_q_id, 'D', 'El referendo derogatorio.', false, 'Sirve para someter normas a votación ciudadana, no para pedir un contrato.', 4);

    select id into v_comp_id from public.competencies where module_id = v_cc and name = 'Pensamiento sistémico';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_cc, v_comp_id, null, 'single_choice', 'medium',
      'Un municipio propone peatonalizar el centro histórico para reducir emisiones contaminantes y mejorar el turismo. Los comerciantes de carga pesada se oponen porque afirman que aumentarán sus costos logísticos. ¿Qué dimensiones se encuentran en conflicto directo?',
      'La medida busca favorecer lo ambiental/turístico, pero choca con los costos operativos de los transportadores y comerciantes.',
      'Identifica los pares de dimensiones cuyas metas no pueden maximizarse simultáneamente sin compensaciones.',
      'curated', 'seed-cc-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'La preservación ambiental y la estructura de costos de distribución comercial.', true, 'Correcta: son las dos dimensiones directamente tensionadas por la restricción vehicular.', 1),
      (v_q_id, 'B', 'El turismo cultural y la reducción de emisiones contaminantes.', false, 'Ambas dimensiones se ven favorecidas de manera conjunta por la peatonalización.', 2),
      (v_q_id, 'C', 'La historia arquitectónica y las políticas de energía renovable.', false, 'No representan el conflicto descrito entre el municipio y los comerciantes.', 3),
      (v_q_id, 'D', 'El horario de atención turística y el salario de los funcionarios municipales.', false, 'El enunciado no menciona conflictos salariales ni horarios de funcionarios.', 4);

    select id into v_comp_id from public.competencies where module_id = v_cc and name = 'Multiperspectivismo y argumentación';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_cc, v_comp_id, null, 'single_choice', 'medium',
      'En una audiencia pública, un comité vecinal exige cancelar la construcción de una estación eléctrica por temor al ruido nocturno, mientras la empresa energética señala que sin la estación aumentarán los cortes de servicio en tres barrios. ¿Cuál frase resume mejor la divergencia entre ambos actores?',
      'Ambos defienden intereses legítimos pero distintos: tranquilidad local inmediata frente a continuidad del servicio regional.',
      'Evita opciones que caricaticen o atribuyan malas intenciones no declaradas a alguna de las partes.',
      'curated', 'seed-cc-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Los vecinos rechazan el progreso tecnológico y la empresa ignora deliberadamente la ley.', false, 'Atribuye intenciones exageradas que no están respaldadas por el caso.', 1),
      (v_q_id, 'B', 'Los vecinos priorizan la calidad acústica de su entorno, mientras la empresa prioriza la estabilidad del suministro eléctrico.', true, 'Correcta: describe objetivamente los intereses de ambas partes.', 2),
      (v_q_id, 'C', 'La empresa quiere subir las tarifas y los vecinos buscan administrar la planta.', false, 'Introduce afirmaciones ausentes en el enunciado.', 3),
      (v_q_id, 'D', 'Ambos grupos coinciden en que el ruido no afecta el descanso nocturno.', false, 'Contradice el motivo central de la protesta vecinal.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_cc, v_comp_id, null, 'single_choice', 'high',
      '"Las decisiones sobre presupuesto participativo deben responder a las necesidades priorizadas por las comunidades y no a favores políticos". ¿Cuál práctica es coherente con esta afirmación?',
      'Publicar criterios técnicos y permitir votación abierta garantiza transparencia y prioridad comunitaria.',
      'Verifica coherencia directa entre la norma enunciada y el comportamiento concreto de cada opción.',
      'curated', 'seed-cc-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Asignar recursos únicamente a los barrios cuyos líderes apoyaron la campaña ganadora.', false, 'Contradice directamente la afirmación al privilegiar favores políticos.', 1),
      (v_q_id, 'B', 'Priorizar proyectos mediante mesas ciudadanas abiertas con criterios técnicos públicos.', true, 'Correcta: vincula la inversión directamente con las necesidades priorizadas por la comunidad.', 2),
      (v_q_id, 'C', 'Mantener en secreto el listado de obras seleccionadas hasta terminar el periodo.', false, 'La opacidad impide verificar si las obras responden a la comunidad.', 3),
      (v_q_id, 'D', 'Reemplazar la consulta ciudadana por contratos otorgados sin convocatoria.', false, 'Elimina la participación comunitaria exigida en la premisa.', 4);
  end if;

  -- =========================================================================
  -- 4. INGLES CEFR A1-B2 (4 original items)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-en-001') then
    select id into v_comp_id from public.competencies where module_id = v_en and name = 'Vocabulario y definiciones';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_en, v_comp_id, null, 'matching', 'low',
      'Read the description and choose the matching word: "You need this document to travel internationally to another country."',
      'A passport is the official government document required for international travel.',
      'In Saber Pro English Part 1, look for keywords like document, place, or feeling to eliminate distractors fast.',
      'curated', 'seed-en-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'receipt', false, 'A receipt proves a purchase in a store, not international travel.', 1),
      (v_q_id, 'B', 'passport', true, 'Correct: a passport allows citizens to enter and leave foreign countries.', 2),
      (v_q_id, 'C', 'schedule', false, 'A schedule lists times and dates of events or transport.', 3),
      (v_q_id, 'D', 'backpack', false, 'A backpack is a bag carried on your back, not a document.', 4);

    select id into v_comp_id from public.competencies where module_id = v_en and name = 'Interacción comunicativa';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_en, v_comp_id, null, 'single_choice', 'low',
      'Complete the conversation:\n— "Would you mind opening the window? It is quite warm in here."\n— "____"',
      '"Not at all" is the polite, natural way to agree to a "Would you mind...?" request.',
      'Remember: "Would you mind...?" asks if it bothers you, so "No / Not at all" means yes, I can do it.',
      'curated', 'seed-en-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Not at all, I will do it right away.', true, 'Correct: politely agrees that opening the window is no trouble.', 1),
      (v_q_id, 'B', 'Yesterday afternoon, around five.', false, 'Answers a "when" question, unrelated to the request.', 2),
      (v_q_id, 'C', 'No, I never buy windows there.', false, 'Does not fit the pragmatic context of the room being warm.', 3),
      (v_q_id, 'D', 'Because the bus arrived late.', false, 'Answers a "why" question unrelated to the conversation.', 4);

    select id into v_comp_id from public.competencies where module_id = v_en and name = 'Gramática y lectura en contexto';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_en, v_comp_id, null, 'cloze', 'medium',
      'Complete the sentence:\n"By the time we arrived at the station, the last train ____ already left."',
      'The past perfect ("had left") describes an action completed before another past action ("arrived").',
      'Time markers like "by the time" + simple past usually signal past perfect.',
      'curated', 'seed-en-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'has', false, 'Present perfect does not match the past reference "arrived".', 1),
      (v_q_id, 'B', 'had', true, 'Correct: past perfect "had already left" happened before "we arrived".', 2),
      (v_q_id, 'C', 'is', false, 'Present tense is incompatible with the past participle "left" in active voice here.', 3),
      (v_q_id, 'D', 'will', false, 'Future tense contradicts the completed past action.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_en, v_comp_id, null, 'single_choice', 'medium',
      'Complete the sentence:\n"She decided to keep studying ____ she was extremely tired after work."',
      '"Although" introduces a contrast between feeling exhausted and continuing to study.',
      'Match the logical connector: contrast (although), cause (because), result (so).',
      'curated', 'seed-en-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'because', false, 'Being tired is not the reason she decided to keep studying.', 1),
      (v_q_id, 'B', 'although', true, 'Correct: expresses concession/contrast between two opposite facts.', 2),
      (v_q_id, 'C', 'therefore', false, 'Indicates consequence, which does not make sense logically here.', 3),
      (v_q_id, 'D', 'unless', false, 'Introduces a negative condition ("if not"), not a fact in the past.', 4);
  end if;

  -- =========================================================================
  -- 5. COMUNICACION ESCRITA (2 original essay prompts)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-ce-001') then
    select id into v_comp_id from public.competencies where module_id = v_ce and name = 'Producción argumentativa';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, rubric_json, origin, fingerprint)
    values (
      v_ce, v_comp_id, null, 'essay', 'medium',
      'Algunas universidades han propuesto sustituir los exámenes finales escritos por proyectos aplicados en equipo. Quienes apoyan la medida afirman que acerca a los estudiantes a problemas reales; quienes se oponen señalan que dificulta evaluar el aprendizaje individual.\n\n**¿Está de acuerdo con que las universidades reemplacen totalmente los exámenes finales por proyectos en equipo?**\n\nRedacte un texto argumentativo con introducción, desarrollo y conclusión (mínimo 200 palabras recomendadas).',
      'En Comunicación Escrita no existe una postura única correcta: se evalúa la claridad de la expresión, la defensa consistente de un planteamiento definido y la organización lógica del escrito.',
      'Dedica los primeros minutos a definir tu tesis y dos argumentos de soporte antes de redactar.',
      '{"dimensions":["forma_expresion","planteamiento_definido","organizacion_texto"],"minRecommendedWords":200}'::jsonb,
      'curated', 'seed-ce-001'
    );

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, rubric_json, origin, fingerprint)
    values (
      v_ce, v_comp_id, null, 'essay', 'medium',
      'El trabajo remoto se ha consolidado en múltiples sectores profesionales. Algunos defensores destacan el ahorro en desplazamientos y la conciliación familiar; sus críticos advierten sobre la desconexión entre equipos y la dificultad de separar la vida laboral del descanso.\n\n**¿Considera que el trabajo 100 % remoto debería ser la modalidad principal para las profesiones digitales?**\n\nRedacte un texto argumentativo con introducción, desarrollo y conclusión.',
      'Recuerda responder directamente la pregunta desde el primer párrafo o al cierre, sosteniendo tus razones con conectores claros y ortografía cuidada.',
      'Revisa puntuación, tildes y que cada párrafo desarrolle una idea central distinta.',
      '{"dimensions":["forma_expresion","planteamiento_definido","organizacion_texto"],"minRecommendedWords":200}'::jsonb,
      'curated', 'seed-ce-002'
    );
  end if;

  -- =========================================================================
  -- 6. DISENO DE SOFTWARE (4 original items + shared case)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-ds-001') then
    select id into v_comp_id from public.competencies where module_id = v_ds and name = 'Especificación y requisitos';
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_ds,
      'Caso: Plataforma Clínica AgendaMed',
      'text',
      'AgendaMed permite a pacientes reservar citas médicas y pagar la cuota moderadora mediante una pasarela bancaria externa (BankPay). En horas pico, BankPay tarda entre 8 y 15 segundos en confirmar una transacción, por lo que los usuarios presionan repetidamente el botón "Confirmar pago" generando cargos duplicados y saturación.',
      'Caso de estudio original para Saber Pro Simulator.',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ds, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Dado que BankPay es un servicio externo fuera del control de AgendaMed, ¿cuál estrategia de diseño evita cobros duplicados y mejora la experiencia del paciente?',
      'Cuando la latencia proviene de un tercero, la solución arquitectónica está del lado del cliente/backend propio: idempotencia, deshabilitar reenvío y confirmación asíncrona.',
      'Diferencia las decisiones sobre infraestructura propia de las restricciones impuestas por integraciones externas.',
      'curated', 'seed-ds-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Duplicar los servidores de base de datos interna de BankPay.', false, 'BankPay es una plataforma externa; AgendaMed no controla su infraestructura.', 1),
      (v_q_id, 'B', 'Implementar claves de idempotencia, bloquear el botón tras el primer envío y confirmar el estado de forma asíncrona.', true, 'Correcta: mitiga la restricción externa y garantiza exactamente un cobro por reserva.', 2),
      (v_q_id, 'C', 'Reducir el tamaño de las imágenes del sitio web principal de AgendaMed.', false, 'No ataca la causa del doble envío ni la latencia de la pasarela.', 3),
      (v_q_id, 'D', 'Aumentar el ancho de banda de la red Wi-Fi de los consultorios.', false, 'No resuelve la latencia de confirmación del proveedor externo de pagos.', 4);

    select id into v_comp_id from public.competencies where module_id = v_ds and name = 'Modelado y arquitectura';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ds, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'En el modelo de dominio, "Paciente" y "Médico" comparten atributos de "Usuario" (correo, nombre), mientras un "Médico" tiene especialidad y registro profesional. Además, una "HistoriaClínica" no puede existir sin un "Paciente". ¿Qué relaciones UML corresponden?',
      'Compartir atributos comunes define generalización (herencia); la dependencia existencial estricta define composición.',
      'Recuerda: herencia = "es un", agregación = "tiene un" (independiente), composición = "parte indivisible de".',
      'curated', 'seed-ds-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Generalización entre Usuario y Paciente/Médico; composición entre Paciente e HistoriaClínica.', true, 'Correcta: refleja fielmente la jerarquía y la dependencia del ciclo de vida.', 1),
      (v_q_id, 'B', 'Composición entre Usuario y Médico; generalización entre Paciente e HistoriaClínica.', false, 'Un médico es un tipo de usuario (no parte contenida), y una historia clínica no es un tipo de paciente.', 2),
      (v_q_id, 'C', 'Asociación simple sin dependencia en ambos casos.', false, 'No captura la herencia de atributos ni la dependencia existencial requerida.', 3),
      (v_q_id, 'D', 'Dependencia temporal entre Usuario y Paciente; herencia entre Médico y Cita.', false, 'Una cita no es una especialización de médico.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ds, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Al reservar una cita, el sistema siempre debe validar disponibilidad; además, el paciente puede opcionalmente solicitar recordatorio por SMS. En un diagrama de casos de uso UML, ¿cómo se modelan estas relaciones respecto a "Reservar cita"?',
      'Un comportamiento obligatorio compartido usa «include»; un comportamiento opcional condicional usa «extend».',
      'En UML, «include» apunta del caso base al incluido; «extend» apunta de la extensión al caso base.',
      'curated', 'seed-ds-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '"Validar disponibilidad" con «include» y "Solicitar recordatorio SMS" con «extend».', true, 'Correcta: validar es obligatorio y el recordatorio SMS es opcional.', 1),
      (v_q_id, 'B', '"Validar disponibilidad" con «extend» y "Solicitar recordatorio SMS" con «include».', false, 'Invierte los significados de obligatoriedad y opcionalidad.', 2),
      (v_q_id, 'C', 'Ambos como generalización de "Reservar cita".', false, 'No son subtipos especializados de reservar cita.', 3),
      (v_q_id, 'D', 'Ambos con «extend» porque solo ocurren si falla el servidor.', false, 'La validación ocurre siempre que se reserva.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ds, v_comp_id, null, 'single_choice', 'high',
      'En Arquitectura Limpia (Clean Architecture), ¿cuál de las siguientes dependencias viola la regla fundamental de dependencia?',
      'La capa de dominio debe permanecer independiente de frameworks, bases de datos y detalles HTTP externos.',
      'Todas las flechas de importación deben apuntar siempre hacia el dominio.',
      'curated', 'seed-ds-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Un controlador REST que invoca un caso de uso.', false, 'Es correcto: presentation depende de application.', 1),
      (v_q_id, 'B', 'Un adaptador Supabase que implementa una interfaz del dominio.', false, 'Es correcto: infrastructure depende de domain.', 2),
      (v_q_id, 'C', 'Una entidad de dominio que importa directamente el cliente de Supabase para guardarse a sí misma.', true, 'Correcta: viola la regla porque domain no debe conocer detalles de infrastructure.', 3),
      (v_q_id, 'D', 'Un caso de uso que utiliza una entidad de dominio y un puerto.', false, 'Es correcto: application depende de domain.', 4);
  end if;

  -- =========================================================================
  -- 7. FORMULACION, EVALUACION Y GESTION DE PROYECTOS (4 original items)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-fp-001') then
    select id into v_comp_id from public.competencies where module_id = v_fp and name = 'Formulación de proyectos';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fp, v_comp_id, null, 'single_choice', 'low',
      'Una cooperativa cafetera evalúa instalar una planta de tostión. ¿Cuál pareja de variables corresponde específicamente al **estudio técnico** del proyecto?',
      'El estudio técnico analiza ingeniería del proceso, capacidad instalada, maquinaria y localización óptima de la planta.',
      'Separa claramente mercado (demanda/precio), técnico (proceso/planta/capacidad), legal y financiero (TIR/VPN).',
      'curated', 'seed-fp-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Estrategia de marca y elasticidad precio de la demanda.', false, 'Corresponden al estudio de mercado.', 1),
      (v_q_id, 'B', 'Localización óptima y capacidad de producción de la maquinaria.', true, 'Correcta: ambos son componentes centrales del estudio técnico o de ingeniería.', 2),
      (v_q_id, 'C', 'Valor Presente Neto (VPN) y Tasa Interna de Retorno (TIR).', false, 'Son indicadores de la evaluación financiera.', 3),
      (v_q_id, 'D', 'Tipo de sociedad jurídica y régimen tributario aplicable.', false, 'Corresponden al estudio legal.', 4);

    select id into v_comp_id from public.competencies where module_id = v_fp and name = 'Evaluación financiera';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fp, v_comp_id, null, 'single_choice', 'low',
      'Antes de iniciar operaciones, una empresa incurre en gastos de registro, licencias ambientales y estudios de factibilidad. En el flujo de caja del proyecto, ¿en qué rubro deben ubicarse?',
      'Los gastos preoperativos ocurren antes de la puesta en marcha y forman parte de la inversión inicial (periodo 0).',
      'Clasifica los desembolsos según la etapa: preoperativa (inversión) vs. operación (costos y gastos).',
      'curated', 'seed-fp-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Inversión inicial (activos diferidos / preoperativos).', true, 'Correcta: son necesarios para dejar el proyecto listo antes de operar.', 1),
      (v_q_id, 'B', 'Costos variables de producción.', false, 'Los costos variables cambian según el volumen producido durante la operación.', 2),
      (v_q_id, 'C', 'Ingresos no operacionales.', false, 'Son salidas de dinero, no ingresos.', 3),
      (v_q_id, 'D', 'Depreciación de planta y equipo.', false, 'La depreciación es una partida contable sin salida de efectivo.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fp, v_comp_id, null, 'single_choice', 'medium',
      'Un proyecto tiene costos fijos mensuales de $12.000.000, precio de venta unitario de $50.000 y costo variable unitario de $30.000. ¿Cuántas unidades debe vender al mes para alcanzar el punto de equilibrio?',
      'Punto de equilibrio = Costos Fijos / (Precio - Costo Variable) = 12.000.000 / (50.000 - 30.000) = 12.000.000 / 20.000 = 600 unidades.',
      'El denominador siempre es el margen de contribución unitario (Precio − Costo Variable).',
      'curated', 'seed-fp-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '240 unidades', false, 'Divide costos fijos entre el precio total sin restar el costo variable.', 1),
      (v_q_id, 'B', '400 unidades', false, 'Divide costos fijos entre el costo variable unitario.', 2),
      (v_q_id, 'C', '600 unidades', true, 'Correcta: 12.000.000 / 20.000 = 600 unidades.', 3),
      (v_q_id, 'D', '800 unidades', false, 'Supera el punto de equilibrio generando utilidad positiva.', 4);

    select id into v_comp_id from public.competencies where module_id = v_fp and name = 'Gestión y proyección';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fp, v_comp_id, null, 'single_choice', 'medium',
      'Durante un proyecto en ejecución, el indicador de desempeño del costo (CPI) es 0,80 y el de cronograma (SPI) es 0,90. ¿Qué diagnostica esta situación?',
      'Valores menores a 1 en Gestión del Valor Ganado (EVM) indican sobrecosto (CPI < 1) y retraso respecto al plan (SPI < 1).',
      'En EVM recuerda: > 1 es favorable (bajo presupuesto / adelantado), < 1 es desfavorable.',
      'curated', 'seed-fp-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'El proyecto está por debajo del presupuesto y adelantado.', false, 'Eso ocurriría si tanto CPI como SPI fueran mayores que 1.', 1),
      (v_q_id, 'B', 'El proyecto presenta sobrecosto y retraso en el cronograma.', true, 'Correcta: CPI = 0,80 < 1 (sobrecosto) y SPI = 0,90 < 1 (atraso).', 2),
      (v_q_id, 'C', 'El proyecto está exactamente en línea con el plan base.', false, 'En línea con el plan ambos indicadores serían iguales a 1,0.', 3),
      (v_q_id, 'D', 'El proyecto ahorra dinero pero avanza con retraso.', false, 'Para ahorrar dinero el CPI tendría que ser mayor que 1.', 4);
  end if;

  -- =========================================================================
  -- 8. PENSAMIENTO CIENTIFICO - MATEMATICAS Y ESTADISTICA (4 original items)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-pc-001') then
    select id into v_comp_id from public.competencies where module_id = v_pc and name = 'Análisis estadístico';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_pc, v_comp_id, null, 'single_choice', 'low',
      'Un estudio de salarios en una empresa reporta cinco sueldos (en millones): 2, 2, 3, 3 y 25. ¿Qué medida representa mejor el salario típico de la mayoría de empleados?',
      'La media se ve fuertemente afectada por el valor atípico (25 → media = 7), mientras que la mediana (3) representa mejor el centro real de los datos.',
      'En distribuciones con valores extremos o sesgo marcado, la mediana suele ser más robusta que el promedio.',
      'curated', 'seed-pc-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'La media aritmética (7 millones).', false, 'El valor extremo de 25 millones distorsiona fuertemente la media hacia arriba.', 1),
      (v_q_id, 'B', 'La mediana (3 millones).', true, 'Correcta: no se distorsiona por el valor atípico y describe mejor el centro típico.', 2),
      (v_q_id, 'C', 'El rango total (23 millones).', false, 'El rango mide dispersión, no tendencia central.', 3),
      (v_q_id, 'D', 'La desviación estándar.', false, 'Mide variabilidad alrededor de la media, no el salario típico.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_pc, v_comp_id, null, 'single_choice', 'medium',
      'Un investigador halla una correlación de r = 0,88 entre el consumo de helados y el número de quemaduras solares en verano. ¿Cuál conclusión es científicamente válida?',
      'Una correlación fuerte no implica causalidad directa; en este caso existe una variable de confusión (la radiación solar / calor).',
      'Verifica siempre si puede existir una tercera variable explicativa antes de aceptar causalidad.',
      'curated', 'seed-pc-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Comer helados causa directamente quemaduras en la piel.', false, 'Confunde correlación con causalidad.', 1),
      (v_q_id, 'B', 'Existe una asociación lineal positiva fuerte, probablemente explicada por una variable común como la temperatura o exposición al sol.', true, 'Correcta: interpreta adecuadamente la correlación sin asumir causalidad errónea.', 2),
      (v_q_id, 'C', 'Prohibir la venta de helados eliminará las quemaduras solares.', false, 'No tendría efecto sobre la variable confusora real (radiación UV).', 3),
      (v_q_id, 'D', 'La correlación es negativa porque ambas variables aumentan.', false, 'Un signo positivo indica que ambas varían en el mismo sentido.', 4);

    select id into v_comp_id from public.competencies where module_id = v_pc and name = 'Modelación y probabilidad';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_pc, v_comp_id, null, 'single_choice', 'medium',
      '¿De cuántas maneras distintas pueden sentarse 4 personas en una fila de 4 sillas numeradas?',
      'Se trata de una permutación sin repetición de 4 elementos: 4! = 4 × 3 × 2 × 1 = 24.',
      'Si el orden importa y usas todos los elementos, aplica factorial n!.',
      'curated', 'seed-pc-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '8 maneras', false, 'Multiplica 4 × 2 en lugar de calcular el factorial.', 1),
      (v_q_id, 'B', '16 maneras', false, 'Calcula 4², ignorando que las sillas no pueden ser ocupadas por la misma persona.', 2),
      (v_q_id, 'C', '24 maneras', true, 'Correcta: 4! = 4 × 3 × 2 × 1 = 24.', 3),
      (v_q_id, 'D', '120 maneras', false, 'Corresponde a 5!, no a 4!.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_pc, v_comp_id, null, 'single_choice', 'high',
      'Un experimento duplica la concentración de un reactivo y observa que el tiempo de reacción se reduce exactamente a la mitad. ¿Qué tipo de relación modela mejor este comportamiento?',
      'Cuando al multiplicar una variable por k la otra se divide por k (producto constante), la relación es inversamente proporcional.',
      'Prueba pares de valores: si x·y = constante, entonces es proporcionalidad inversa.',
      'curated', 'seed-pc-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Directamente proporcional.', false, 'En proporcionalidad directa, ambas magnitudes crecen en la misma proporción.', 1),
      (v_q_id, 'B', 'Inversamente proporcional.', true, 'Correcta: concentración × tiempo permanece constante.', 2),
      (v_q_id, 'C', 'Logarítmica creciente.', false, 'Un logaritmo crece al aumentar la variable, no decrece.', 3),
      (v_q_id, 'D', 'Constante independiente.', false, 'El tiempo sí cambia al modificar la concentración.', 4);
  end if;

  -- =========================================================================
  -- ESTUDIO PROYECTUAL (4 original items + shared stimulus)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-ep-001') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_ep,
      'Caso: Renovación del Centro Cívico en Zona de Expansión',
      'text',
      E'Un municipio intermedio en Colombia plantea la renovación de un lote público de 12.000 m² para construir un centro cívico y biblioteca bioclimática. De acuerdo con la Ley 388 de 1997, el Plan de Ordenamiento Territorial (POT) exige que toda nueva dotación pública articule espacio público efectivo, movilidad peatonal y cesiones obligatorias.\n\nEl equipo proyectual evalúa el clima cálido-húmedo del sitio (temperatura media de 28 °C y vientos predominantes de oriente a occidente) junto con las exigencias de la norma sismorresistente NSR-10, que clasifica la edificación en el Grupo de Uso III (edificaciones de atención a la comunidad) con un coeficiente de importancia mayor para garantizar su desempeño tras un sismo.\n\nLa propuesta inicial contempla muros cortina acristalados orientados hacia el occidente sin protección solar y un único sistema de pórticos flexibles sin arriostramiento adicional, mientras una alternativa bioclimática propone ventilación cruzada, celosías horizontales y pórticos con muros estructurales de concreto reforzado.',
      'Caso arquitectónico y normativo original elaborado para saber+ (referencias: Ley 388 de 1997 y NSR-10).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    select id into v_comp_id from public.competencies where module_id = v_ep and name = 'Argumentación espacial y normativa';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ep, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Desde la perspectiva bioclimática descrita en el caso, ¿por qué resulta inadecuada la fachada de muros cortina acristalados sin protección solar orientada al occidente?',
      'En climas cálido-húmedos, el sol de la tarde incide con ángulos bajos desde el occidente, produciendo una fuerte ganancia térmica por radiación (efecto invernadero) en fachadas acristaladas desprotegidas.',
      'En diseño bioclimático tropical, prioriza orientación norte-sur, protección solar vertical en fachadas oriente-occidente y ventilación cruzada.',
      'curated', 'seed-ep-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Incrementa la ganancia térmica vespertina y la demanda de climatización mecánica.', true, 'Correcta: la radiación solar directa de la tarde sobre vidrio sin control solar sobrecalienta el interior.', 1),
      (v_q_id, 'B', 'Impide completamente la iluminación natural durante las horas de la mañana.', false, 'El vidrio sí permite el paso de luz; el problema central es la sobrecarga térmica vespertina.', 2),
      (v_q_id, 'C', 'Incumple las normas de cesión de espacio público efectivo de la Ley 388.', false, 'La cesión de espacio público se refiere a áreas urbanas abiertas, no al tipo de vidrio de la fachada.', 3),
      (v_q_id, 'D', 'Reduce la velocidad de los vientos predominantes provenientes del oriente.', false, 'La orientación de la fachada no detiene el viento exterior, sino que la hermeticidad impide la ventilación cruzada.', 4);

    select id into v_comp_id from public.competencies where module_id = v_ep and name = 'Comprensión proyectual y urbana';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ep, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Dado que el centro cívico se clasifica en el Grupo de Uso III de la NSR-10, ¿qué criterio estructural justifica priorizar pórticos con muros estructurales sobre un sistema excesivamente flexible?',
      'Las edificaciones de atención comunitaria requieren un desempeño sísmico más estricto; combinar pórticos con muros estructurales aumenta la rigidez lateral y controla las derivas.',
      'Relaciona el sistema estructural con el grupo de uso, la rigidez lateral y el control de desplazamientos (derivas).',
      'curated', 'seed-ep-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Permite eliminar los estudios de suelos y cimentaciones profundas.', false, 'Ningún sistema estructural reemplaza la obligación de realizar estudios geotécnicos.', 1),
      (v_q_id, 'B', 'Aumenta la rigidez lateral y reduce las derivas para proteger la continuidad de uso comunitario.', true, 'Correcta: los muros estructurales aportan rigidez clave para cumplir el desempeño esperado en el Grupo III.', 2),
      (v_q_id, 'C', 'Facilita construir fachadas acristaladas sin necesidad de protección solar.', false, 'La elección estructural no resuelve las cargas térmicas solares.', 3),
      (v_q_id, 'D', 'Disminuye la exigencia del coeficiente de importancia sísmica asignado.', false, 'El coeficiente de importancia depende del uso de la edificación, no del sistema estructural elegido.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ep, v_comp_id, v_stim_id, 'single_choice', 'low',
      'De acuerdo con la Ley 388 de 1997 y el contexto del lote, ¿cuál decisión proyectual fortalece directamente la dimensión urbana del proyecto?',
      'Integrar plazoletas sombreadas, recorridos peatonales accesibles y conexión con las vías circundantes materializa el espacio público efectivo exigido por el POT.',
      'La dimensión urbana estudia cómo el edificio dialoga con el tejido existente, la movilidad peatonal y el espacio público.',
      'curated', 'seed-ep-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Cerrar el lote perimetralmente con muros ciegos para controlar el acceso peatonal.', false, 'Los muros ciegos fragmentan el espacio urbano y desincentivan el uso comunitario.', 1),
      (v_q_id, 'B', 'Destinar todo el primer nivel exclusivamente a parqueaderos privados subterráneos y rampa frontal.', false, 'Priorizar vehículos sobre peatones debilita la vitalidad urbana exigida en una dotación pública.', 2),
      (v_q_id, 'C', 'Articular una plazoleta pública arborizada en el primer piso conectada a la red peatonal del barrio.', true, 'Correcta: aporta espacio público efectivo, accesibilidad y confort microclimático.', 3),
      (v_q_id, 'D', 'Elevar el edificio sobre un podio inaccesible sin rampas ni continuidad de andenes.', false, 'Aísla la biblioteca del entorno e incumple criterios de accesibilidad universal.', 4);

    select id into v_comp_id from public.competencies where module_id = v_ep and name = 'Argumentación espacial y normativa';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_ep, v_comp_id, v_stim_id, 'single_choice', 'high',
      'Para aprovechar los vientos predominantes de oriente a occidente en la biblioteca, ¿cuál estrategia de implantación y sección resulta más efectiva?',
      'Disponer el eje longitudinal perpendicular al viento, con aberturas opuestas protegidas y cubierta ventilada (efecto chimenea), favorece la renovación continua del aire sin sobrecarga solar.',
      'Recuerda el principio de ventilación cruzada: entrada en zona de presión positiva y salida alta o en zona de presión negativa.',
      'curated', 'seed-ep-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Configurar plantas profundas sin patios ni aberturas opuestas para conservar aire frío.', false, 'Sin aberturas opuestas el aire se estanca y aumenta el bochorno interior.', 1),
      (v_q_id, 'B', 'Ubicar el volumen principal sellado contra el lindero oriental sin vanos.', false, 'Bloquear la cara de barlovento impide la entrada natural de los vientos predominantes.', 2),
      (v_q_id, 'C', 'Integrar aberturas orientadas al flujo de viento con salida en cubierta alta y protección solar exterior.', true, 'Correcta: combina ventilación cruzada con extracción térmica vertical y sombra.', 3),
      (v_q_id, 'D', 'Reemplazar las cubiertas ventiladas por una losa negra horizontal expuesta sin aislamiento.', false, 'Una superficie oscura horizontal maximiza la absorción de radiación solar y empeora el confort.', 4);
  end if;

  -- =========================================================================
  -- FORMULACION DE PROYECTOS DE INGENIERIA (4 original items + AON/CPM table)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-fpi-001') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_fpi,
      'Red de actividades (AON/CPM): Planta Comunitaria de Tratamiento de Agua',
      'table',
      E'Un equipo de ingeniería diseña e instala una planta modular de potabilización para una vereda. La planeación preliminar resume las actividades críticas en la siguiente tabla (duraciones en semanas):\n\n| Actividad | Descripción | Duración | Precedentes |\n| --- | --- | --- | --- |\n| A | Estudio de suelos y calidad de agua | 3 | — |\n| B | Trámites ambientales y permisos | 4 | A |\n| C | Diseño electromecánico e hidráulico | 6 | A |\n| D | Obra civil y cimentación | 5 | B |\n| E | Montaje, pruebas y puesta en marcha | 4 | C, D |\n\nAdicionalmente, un concejal propone omitir la actividad B para ahorrar cuatro semanas argumentando que la comunidad necesita el agua de inmediato.',
      'Caso parametrizado original de ingeniería para saber+ (metodología AON/CPM y ética profesional).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    select id into v_comp_id from public.competencies where module_id = v_fpi and name = 'Formulación y evaluación metodológica';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fpi, v_comp_id, v_stim_id, 'single_choice', 'medium',
      'Con base en la red de actividades presentada, ¿cuál es la ruta crítica y la duración mínima total del proyecto?',
      'Ruta A → B → D → E = 3 + 4 + 5 + 4 = 16 semanas. Ruta A → C → E = 3 + 6 + 4 = 13 semanas. La ruta crítica es la de mayor duración: A–B–D–E (16 semanas).',
      'La ruta crítica siempre corresponde al camino más largo a través de la red de precedencias.',
      'curated', 'seed-fpi-001'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'A–C–E con duración mínima de 13 semanas.', false, 'Es una ruta paralela más corta; no determina el tiempo mínimo total del proyecto.', 1),
      (v_q_id, 'B', 'A–B–D–E con duración mínima de 16 semanas.', true, 'Correcta: 3 + 4 + 5 + 4 = 16 semanas es el camino más largo y define la ruta crítica.', 2),
      (v_q_id, 'C', 'A–B–C–D–E con duración mínima de 22 semanas.', false, 'Suma todas las actividades en serie ignorando que C y (B→D) se ejecutan en paralelo.', 3),
      (v_q_id, 'D', 'B–D–E con duración mínima de 13 semanas.', false, 'Omite la actividad inicial A, predecesora obligatoria de B y C.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fpi, v_comp_id, v_stim_id, 'single_choice', 'medium',
      '¿Cuál es la holgura total disponible en la actividad C (diseño electromecánico e hidráulico)?',
      'La ruta A–C–E dura 13 semanas frente a las 16 semanas de la ruta crítica A–B–D–E. Por tanto, la actividad C tiene una holgura total de 16 − 13 = 3 semanas.',
      'Holgura total = duración de la ruta crítica menos la duración máxima de la ruta que contiene la actividad.',
      'curated', 'seed-fpi-002'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '0 semanas, porque pertenece a la ruta crítica.', false, 'C no pertenece a la ruta crítica (A–B–D–E).', 1),
      (v_q_id, 'B', '1 semana.', false, 'No coincide con la diferencia entre 16 y 13 semanas.', 2),
      (v_q_id, 'C', '3 semanas.', true, 'Correcta: C puede retrasarse hasta 3 semanas (16 − 13) sin afectar el fin del proyecto.', 3),
      (v_q_id, 'D', '6 semanas.', false, 'Confunde la holgura con la duración propia de la actividad C.', 4);

    select id into v_comp_id from public.competencies where module_id = v_fpi and name = 'Responsabilidad disciplinar y ética';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fpi, v_comp_id, v_stim_id, 'single_choice', 'low',
      'Frente a la propuesta de omitir los trámites y permisos ambientales (actividad B) para acelerar la obra, ¿cuál es la actuación éticamente responsable del ingeniero?',
      'La ética profesional y la normatividad exigen priorizar la salud pública, la sostenibilidad ambiental y el cumplimiento legal antes que presiones políticas de tiempo.',
      'En dilemas éticos de ingeniería, nunca sacrifiques seguridad, legalidad ni evaluación ambiental por ahorrar plazo o costo.',
      'curated', 'seed-fpi-003'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Aceptar la omisión porque la presión social justifica incumplir requisitos ambientales.', false, 'Vulnera el código ético de la ingeniería y expone a la comunidad a riesgos sanitarios y legales.', 1),
      (v_q_id, 'B', 'Rechazar la omisión y proponer soluciones temporales seguras o gestión paralela de trámites sin violar la ley.', true, 'Correcta: protege la legalidad, el ambiente y la salud comunitaria buscando alternativas técnicas viables.', 2),
      (v_q_id, 'C', 'Iniciar la obra civil en secreto y tramitar el permiso después de la inauguración.', false, 'Es una práctica ilegal que puede causar sanciones, demoliciones o contaminación.', 3),
      (v_q_id, 'D', 'Eliminar el estudio de calidad de agua (actividad A) para compensar el tiempo.', false, 'Agravaría el riesgo sanitario sobre los usuarios finales.', 4);

    select id into v_comp_id from public.competencies where module_id = v_fpi and name = 'Entorno y caracterización del proyecto';
    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_fpi, v_comp_id, v_stim_id, 'single_choice', 'high',
      'Durante la caracterización del entorno para formular la planta, ¿qué combinación agrupa condiciones técnicas, ambientales y socioeconómicas pertinentes?',
      'Una formulación integral articula variables técnicas (caudal/calidad), ambientales (vertimientos/fuente hídrica) y socioeconómicas (capacidad de pago/mantenimiento comunitario).',
      'Verifica que la opción incluya de forma equilibrada las tres dimensiones consultadas en el enunciado.',
      'curated', 'seed-fpi-004'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Caudal y calidad del agua cruda, impacto de lodos residuales y capacidad comunitaria de pago tarifario.', true, 'Correcta: integra simultáneamente criterios técnicos, ambientales y socioeconómicos.', 1),
      (v_q_id, 'B', 'Color de las tuberías, logotipo de la alcaldía y eslogan publicitario.', false, 'Son elementos estéticos o de comunicación sin peso técnico, ambiental ni socioeconómico.', 2),
      (v_q_id, 'C', 'Número de seguidores en redes sociales y marca del software de oficina.', false, 'No caracterizan la viabilidad física, ambiental ni social de una planta de tratamiento.', 3),
      (v_q_id, 'D', 'Únicamente la disponibilidad de madera para el mobiliario administrativo.', false, 'Omite por completo los factores hídricos, ambientales y económicos del proyecto.', 4);
  end if;

  -- Backfill stimuli on existing seeded questions so all 9 modules share Lectura Crítica UX
  if exists (select 1 from public.questions where fingerprint = 'seed-lc-004' and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_lc, 'Notas sobre salud pública y evaluación lógica', 'text', 'En el análisis de políticas públicas suelen formularse generalizaciones amplias sobre el impacto esperado de las intervenciones preventivas. Evaluar la validez lógica de una proposición universal exige identificar si admite o no excepciones comprobables en la práctica: basta un único contraejemplo empírico para refutar una regla formulada en términos absolutos ("toda", "ninguna", "siempre").', 'Texto original elaborado para saber+ (uso educativo abierto).', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where fingerprint = 'seed-lc-004';
  end if;

  if exists (select 1 from public.questions where fingerprint = 'seed-rc-004' and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_rc, 'Experimento de probabilidad con dados equilibrados', 'text', 'En un experimento de estadística básica se lanza un dado convencional de seis caras numeradas del 1 al 6, fabricado con distribución de masa uniforme (equilibrado). Se registra el resultado de cada lanzamiento de manera consecutiva sin alterar las condiciones físicas del dado ni de la superficie.', 'Contexto original elaborado para saber+.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where fingerprint = 'seed-rc-004';
  end if;

  if exists (select 1 from public.questions where module_id = v_cc and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_cc, 'Marco de convivencia, derechos y decisiones públicas', 'text', 'En un Estado social de derecho como el consagrado en la Constitución Política de Colombia, las decisiones administrativas y los conflictos comunitarios involucran múltiples actores con intereses legítimos en tensión (económicos, ambientales, de convivencia y de acceso a servicios). La resolución democrática exige transparencia, mecanismos constitucionales idóneos y análisis imparcial de cada perspectiva.', 'Síntesis educativa basada en la Constitución Política de Colombia.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where module_id = v_cc and stimulus_id is null;
  end if;

  if exists (select 1 from public.questions where module_id = v_ce and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_ce, 'Guía de redacción argumentativa', 'prompt', E'Para esta prueba cuentas con 40 minutos en total (se recomienda dedicar 10 minutos a planear tus ideas y 30 minutos a redactar y revisar).\n\nEstructura sugerida:\n• Introducción: contextualiza la situación problemática y presenta tu tesis clara.\n• Desarrollo: expón al menos dos argumentos sólidos sustentados con ejemplos o razones.\n• Conclusión: retoma tu postura y cierra con una reflexión coherente.\n\nCriterios de evaluación:\n1. Planteamiento definido (40%)\n2. Organización textual (30%)\n3. Forma de expresión, cohesión y claridad (30%)', 'Rúbrica pedagógica original para saber+.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where module_id = v_ce and stimulus_id is null;
  end if;

  if exists (select 1 from public.questions where module_id = v_en and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_en, 'English Practice Context (CEFR A1–B2)', 'conversation', E'Read each item carefully and focus on the communicative context, grammar clues, and vocabulary meaning.\n\n• Vocabulary & Definitions: identify the word that best matches the description.\n• Everyday Conversations: choose the most natural and polite response for the speaker.\n• Grammar in Context (Cloze): pay attention to verb tense markers (e.g., "by the time") and logical connectors (contrast, cause, result).', 'Practice guidelines created for saber+.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where module_id = v_en and stimulus_id is null;
  end if;

  if exists (select 1 from public.questions where fingerprint = 'seed-ds-004' and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_ds, 'Principios de Arquitectura Limpia (Clean Architecture)', 'text', 'En una arquitectura por capas estricta (Presentación → Aplicación → Dominio ← Infraestructura), la regla de dependencia establece que las dependencias del código fuente solo deben apuntar hacia adentro, hacia las políticas de alto nivel. El dominio contiene entidades y reglas de negocio puras, completamente aisladas de frameworks web, controladores REST o SDKs de bases de datos.', 'Síntesis técnica elaborada para saber+.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where fingerprint = 'seed-ds-004';
  end if;

  if exists (select 1 from public.questions where module_id = v_fp and stimulus_id is null) then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (v_fp, 'Marco de referencia: Formulación, Evaluación y Control de Proyectos', 'text', 'Un proyecto viable integra estudios complementarios (mercado, técnico, administrativo, legal y financiero). En el flujo de caja, los desembolsos previos a la operación constituyen la inversión inicial; durante la operación se analizan costos fijos, costos variables y punto de equilibrio; y en la ejecución se emplea la Gestión del Valor Ganado (EVM) mediante indicadores como CPI = EV/AC y SPI = EV/PV.', 'Síntesis metodológica elaborada para saber+.', 'CC BY 4.0')
    returning id into v_stim_id;
    update public.questions set stimulus_id = v_stim_id where module_id = v_fp and stimulus_id is null;
  end if;

  -- =========================================================================
  -- OPEN STUDY RESOURCES (reading, video, audio, forum — all 9 modules)
  -- =========================================================================
  insert into public.study_resources (module_id, title, resource_type, url, author_or_source, license, summary, is_official)
  values
    (v_ep, 'Ley 388 de 1997 — Ordenamiento Territorial (Función Pública)', 'reading', 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=339', 'Función Pública Colombia', 'Dominio público', 'Marco legal oficial sobre Planes de Ordenamiento Territorial (POT/PBOT/EOT) y espacio público.', true),
    (v_ep, 'Arquitectura bioclimática y urbana — Wikipedia ES', 'reading', 'https://es.wikipedia.org/wiki/Arquitectura_bioclim%C3%A1tica', 'Wikipedia en español', 'CC BY-SA 4.0', 'Principios de orientación, ventilación cruzada, control solar y sostenibilidad en el proyecto arquitectónico.', false),
    (v_fpi, 'Método de la ruta crítica (CPM) — Wikipedia ES', 'reading', 'https://es.wikipedia.org/wiki/M%C3%A9todo_de_la_ruta_cr%C3%ADtica', 'Wikipedia en español', 'CC BY-SA 4.0', 'Fundamentos de redes de actividades AON/CPM, precedencias, duraciones y cálculo de holguras.', false),
    (v_fpi, 'Código de ética para el ejercicio de la ingeniería — COPNIA', 'reading', 'https://www.copnia.gov.co/nuestra-entidad/normatividad/ley-842-de-2003', 'COPNIA Colombia', 'Acceso público oficial', 'Deberes y responsabilidad social, técnica, legal y ambiental del ingeniero en Colombia.', true),
    (v_lc, 'Guía de lectura crítica y argumentación — Wikiversidad', 'reading', 'https://es.wikiversity.org/wiki/Lectura_cr%C3%ADtica', 'Wikiversidad', 'CC BY-SA 4.0', 'Fundamentos abiertos sobre inferencia, conectores y evaluación de tesis.', false),
    (v_lc, 'Canal público sobre pensamiento crítico y falacias', 'video', 'https://www.youtube.com/results?search_query=lectura+critica+saber+pro', 'YouTube Educación', 'Público', 'Explicaciones en video sobre estrategias de lectura literal, inferencial y crítica.', false),
    (v_lc, 'Guías de orientación Saber Pro', 'reading', 'https://www.icfes.gov.co/evaluaciones-icfes/saber-pro/', 'ICFES', 'Acceso público oficial', 'Marco de referencia y características generales de los módulos Saber Pro.', true),

    (v_rc, 'Estadística y probabilidad básica — Khan Academy ES', 'video', 'https://es.khanacademy.org/math/statistics-probability', 'Khan Academy', 'CC BY-NC-SA', 'Lecciones interactivas gratuitas de tablas, porcentajes, media y probabilidad.', false),
    (v_rc, 'Razonamiento cuantitativo y porcentajes — OpenStax', 'reading', 'https://openstax.org/subjects/math', 'OpenStax', 'CC BY 4.0', 'Libros de matemáticas abiertas con ejercicios resueltos paso a paso.', false),

    (v_cc, 'Constitución Política de Colombia — Función Pública', 'reading', 'https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=4125', 'Función Pública Colombia', 'Dominio público', 'Texto oficial vigente de los derechos fundamentales y mecanismos de participación.', true),
    (v_cc, 'Podcast y audio sobre democracia y ciudadanía', 'audio', 'https://open.spotify.com/search/constitucion%20colombia%20competencias%20ciudadanas', 'Recursos de audio públicos', 'Público', 'Cápsulas sonoras para repasar derechos, tutela y pensamiento sistémico.', false),

    (v_en, 'BBC Learning English — 6 Minute English', 'audio', 'https://www.bbc.co.uk/learningenglish/english/features/6-minute-english', 'BBC Learning English', 'Acceso público', 'Audios cortos con vocabulario en contexto y transcripción (nivel B1–B2).', false),
    (v_en, 'British Council LearnEnglish Grammar & Reading', 'reading', 'https://learnenglish.britishcouncil.org/', 'British Council', 'Acceso público', 'Ejercicios de gramática, conversaciones y comprensión lectora por nivel MCER.', false),

    (v_ce, 'Centro de Escritura — Recursos de argumentación', 'reading', 'https://www.unirioja.es/apnoticias/servlet/Noticias', 'Recursos universitarios abiertos', 'CC BY 4.0', 'Estructura de ensayos argumentativos, tesis, premisas y cohesión.', false),
    (v_ce, 'Foro de redacción y gramática española — Stack Exchange', 'forum', 'https://spanish.stackexchange.com/', 'Spanish Stack Exchange', 'CC BY-SA 4.0', 'Consultas abiertas sobre ortografía, puntuación, conectores y estilo.', false),

    (v_ds, 'Architecture Decision Records & Clean Architecture Guide', 'reading', 'https://refactoring.guru/design-patterns', 'Refactoring.Guru', 'Acceso público', 'Catálogo visual de patrones de diseño y principios de arquitectura limpia.', false),
    (v_ds, 'Software Engineering Stack Exchange', 'forum', 'https://softwareengineering.stackexchange.com/', 'Stack Exchange', 'CC BY-SA 4.0', 'Debates reales de arquitectura, UML, escalabilidad y calidad de software.', false),

    (v_fp, 'Guía de formulación de proyectos — Metodología Marco Lógico', 'reading', 'https://www.cepal.org/es/publicaciones', 'CEPAL', 'Acceso público', 'Publicaciones abiertas sobre formulación, evaluación financiera y gestión de proyectos.', true),
    (v_fp, 'Curso gratuito de Gestión de Proyectos — MIT OpenCourseWare', 'video', 'https://ocw.mit.edu/', 'MIT OCW', 'CC BY-NC-SA', 'Clases y lecturas abiertas sobre cronogramas, costos, riesgos y EVM.', false),

    (v_pc, 'OpenStax Introductory Statistics', 'reading', 'https://openstax.org/details/books/introductory-statistics', 'OpenStax', 'CC BY 4.0', 'Libro abierto de estadística descriptiva, inferencia, correlación y probabilidad.', false),
    (v_pc, 'Cross Validated — Estadística y Ciencia de Datos', 'forum', 'https://stats.stackexchange.com/', 'Stack Exchange', 'CC BY-SA 4.0', 'Foro especializado en estadística, probabilidad y diseño experimental.', false),

    (v_si, 'Portal oficial de orientación Saber Pro', 'reading', 'https://www.icfes.gov.co/evaluaciones-icfes/saber-pro/', 'ICFES', 'Acceso público oficial', 'Información oficial sobre la estructura del examen y competencias evaluadas.', true),
    (v_si, 'Repaso general en video de módulos Saber Pro', 'video', 'https://www.youtube.com/results?search_query=simulacro+saber+pro+completo', 'YouTube Educación', 'Público', 'Sesiones integrales recomendadas para practicar gestión del tiempo.', false)
  on conflict (module_id, url) do nothing;
end $$;
