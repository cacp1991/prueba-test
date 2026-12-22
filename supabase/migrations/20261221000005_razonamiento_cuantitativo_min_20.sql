-- =============================================================================
-- Razonamiento Cuantitativo — Banco mínimo garantizado de 20 preguntas
-- (4 existentes en seed.sql + 16 nuevas verificadas matemáticamente)
-- =============================================================================

do $$
declare
  v_rc uuid;
  v_comp_interp uuid;
  v_comp_form uuid;
  v_comp_arg uuid;
  v_stim_id uuid;
  v_q_id uuid;
begin
  select id into v_rc from public.exam_modules where slug = 'razonamiento-cuantitativo';
  if v_rc is null then
    return;
  end if;

  select id into v_comp_interp from public.competencies where module_id = v_rc and name = 'Interpretación y representación';
  select id into v_comp_form from public.competencies where module_id = v_rc and name = 'Formulación y ejecución';
  select id into v_comp_arg from public.competencies where module_id = v_rc and name = 'Argumentación cuantitativa';

  -- =========================================================================
  -- ESTÍMULO 1: Energía eléctrica generada por fuente (GWh) (rc-005..008)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-rc-005') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_rc,
      'Energía eléctrica generada por fuente (GWh)',
      'table',
      E'La tabla presenta la generación eléctrica anual (en GWh) registrada por un operador regional entre 2021 y 2024.\n\n| Año | Hidroeléctrica | Térmica | Solar | Eólica | Total |\n| --- | --- | --- | --- | --- | --- |\n| 2021 | 500 | 220 | 40 | 40 | 800 |\n| 2022 | 520 | 200 | 60 | 60 | 840 |\n| 2023 | 540 | 190 | 90 | 80 | 900 |\n| 2024 | 550 | 200 | 120 | 130 | 1.000 |',
      'Serie tabular verificada elaborada para Saber Pro Simulator (uso educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_interp, v_stim_id, 'single_choice', 'low',
      'En el año 2024, ¿qué porcentaje de la generación eléctrica total correspondió conjuntamente a las fuentes **solar y eólica**?',
      'En 2024, Solar (120 GWh) + Eólica (130 GWh) = 250 GWh sobre un total de 1.000 GWh. Por lo tanto, (250 / 1.000) × 100 = 25 %.',
      'Suma primero las categorías solicitadas antes de dividir entre el total de la fila correspondiente.',
      'curated', 'seed-rc-005'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '12 %', false, 'Corresponde únicamente a la participación de la energía solar (120 / 1.000).', 1),
      (v_q_id, 'B', '13 %', false, 'Corresponde únicamente a la participación de la energía eólica (130 / 1.000).', 2),
      (v_q_id, 'C', '25 %', true, 'Correcta: (120 + 130) / 1.000 = 250 / 1.000 = 25 %.', 3),
      (v_q_id, 'D', '20 %', false, 'Corresponde a la participación de la energía térmica en 2024 (200 / 1.000).', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'medium',
      'Entre 2021 y 2024, ¿cuál fue el aumento porcentual en la generación de energía **solar**?',
      'La energía solar pasó de 40 GWh en 2021 a 120 GWh en 2024. Variación porcentual = ((120 − 40) / 40) × 100 = (80 / 40) × 100 = 200 %.',
      'Recuerda dividir la diferencia (Final − Inicial) entre el valor inicial, nunca entre el final.',
      'curated', 'seed-rc-006'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '80 %', false, 'Confunde el aumento absoluto en GWh (120 − 40 = 80) con un porcentaje.', 1),
      (v_q_id, 'B', '200 %', true, 'Correcta: ((120 − 40) / 40) × 100 = 200 % (se triplicó, es decir, creció el doble del valor inicial).', 2),
      (v_q_id, 'C', '66,7 %', false, 'Usa erróneamente el valor final (120) como base del cálculo (80 / 120).', 3),
      (v_q_id, 'D', '300 %', false, 'Corresponde al factor total final/inicial (120 / 40) sin restar el 100 % de base.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'medium',
      'Entre 2021 y 2024, la generación total creció un **25 %** (de 800 a 1.000 GWh). Si mantiene exactamente esa misma tasa porcentual de crecimiento trienal entre 2024 y 2027, ¿cuál será la generación total en 2027?',
      'Aplicar un crecimiento del 25 % sobre la nueva base (1.000 GWh) equivale a multiplicar por 1,25: 1.000 × 1,25 = 1.250 GWh.',
      'Una tasa porcentual constante se proyecta multiplicando por (1 + tasa), no sumando la diferencia absoluta anterior.',
      'curated', 'seed-rc-007'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '1.200 GWh', false, 'Suma el incremento absoluto de 200 GWh en lugar de aplicar el 25 % sobre 1.000 GWh.', 1),
      (v_q_id, 'B', '1.125 GWh', false, 'Aplica erróneamente la mitad de la tasa (12,5 %) sobre la base de 2024.', 2),
      (v_q_id, 'C', '1.250 GWh', true, 'Correcta: 1.000 × (1 + 0,25) = 1.250 GWh.', 3),
      (v_q_id, 'D', '1.500 GWh', false, 'Duplica la tasa proyectando un aumento del 50 %.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_arg, v_stim_id, 'single_choice', 'high',
      'Un analista afirma que la **participación porcentual** de la fuente hidroeléctrica aumentó entre 2021 y 2024 porque su producción pasó de 500 a 550 GWh. Esta afirmación es:',
      'Aunque el valor absoluto subió de 500 a 550 GWh, su participación respecto al total bajó de 500/800 = 62,5 % en 2021 a 550/1.000 = 55,0 % en 2024.',
      'Un crecimiento absoluto no garantiza mayor participación porcentual cuando el total crece más rápido.',
      'curated', 'seed-rc-008'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Verdadera, porque cualquier incremento en GWh eleva automáticamente el porcentaje del total.', false, 'Omite que el denominador (total anual) creció más rápido que la generación hidroeléctrica.', 1),
      (v_q_id, 'B', 'Falsa, porque su participación bajó de 62,5 % en 2021 a 55,0 % en 2024.', true, 'Correcta: 500/800 = 62,5 % > 550/1.000 = 55,0 %.', 2),
      (v_q_id, 'C', 'Verdadera, porque la energía hidroeléctrica sigue siendo la mayor fuente en 2024.', false, 'Ser la mayor fuente no implica que su participación haya aumentado.', 3),
      (v_q_id, 'D', 'Indeterminable, porque no se reportan los costos de operación por GWh.', false, 'Los costos no son necesarios para comparar participaciones porcentuales.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 2: Indicadores académicos y becas en 4 facultades (rc-009..012)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-rc-009') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_rc,
      'Indicadores académicos y becas por facultad',
      'table',
      E'Una universidad consolidó el número de estudiantes, becados, promedio académico y presupuesto anual (en millones COP) de cuatro facultades.\n\n| Facultad | Estudiantes | Becados | Promedio | Presupuesto (millones) |\n| --- | --- | --- | --- | --- |\n| Ingeniería | 400 | 80 | 3,4 | 1.200 |\n| Ciencias | 200 | 60 | 4,4 | 800 |\n| Salud | 250 | 90 | 4,0 | 1.000 |\n| Humanidades | 150 | 70 | 4,2 | 450 |',
      'Datos tabulares verificados para Saber Pro Simulator (uso educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_interp, v_stim_id, 'single_choice', 'low',
      '¿Cuál facultad presenta la **mayor proporción** de estudiantes becados respecto a su propio número de matriculados?',
      'Ingeniería: 80/400 = 20 %. Ciencias: 60/200 = 30 %. Salud: 90/250 = 36 %. Humanidades: 70/150 ≈ 46,7 %. Humanidades tiene la mayor proporción.',
      'No confundas la cantidad absoluta más grande con la mayor tasa o proporción.',
      'curated', 'seed-rc-009'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Salud, porque cuenta con 90 estudiantes becados.', false, 'Confunde el mayor conteo absoluto (90) con la mayor proporción (90/250 = 36 %).', 1),
      (v_q_id, 'B', 'Humanidades, con aproximadamente 46,7 % de sus estudiantes becados.', true, 'Correcta: 70 / 150 ≈ 46,7 %, superior a las demás facultades.', 2),
      (v_q_id, 'C', 'Ciencias, con 30,0 % de cobertura en becas.', false, '30 % es inferior al 36 % de Salud y al 46,7 % de Humanidades.', 3),
      (v_q_id, 'D', 'Ingeniería, porque tiene la mayor población total (400 estudiantes).', false, 'Su proporción es la más baja de la tabla: 80 / 400 = 20 %.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'high',
      '¿Cuál es el **promedio académico ponderado** de los 1.000 estudiantes de las cuatro facultades?',
      'Suma ponderada = (400×3,4) + (200×4,4) + (250×4,0) + (150×4,2) = 1.360 + 880 + 1.000 + 630 = 3.870. Dividiendo entre 1.000 estudiantes se obtiene 3,87.',
      'Cuando los grupos tienen tamaños distintos, multiplica cada promedio por el tamaño de su grupo antes de dividir por el total.',
      'curated', 'seed-rc-010'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '4,00', false, 'Corresponde al promedio simple (3,4 + 4,4 + 4,0 + 4,2) / 4 sin ponderar por número de estudiantes.', 1),
      (v_q_id, 'B', '3,87', true, 'Correcta: 3.870 / 1.000 = 3,87.', 2),
      (v_q_id, 'C', '3,75', false, 'Subestima el peso de las facultades con promedios iguales o superiores a 4,0.', 3),
      (v_q_id, 'D', '4,10', false, 'Sobrestima el promedio global al darle peso excesivo a Ciencias y Humanidades.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'low',
      'Considerando las cuatro facultades en conjunto, ¿qué porcentaje del total de estudiantes recibe beca?',
      'Total becados = 80 + 60 + 90 + 70 = 300. Total estudiantes = 400 + 200 + 250 + 150 = 1.000. Porcentaje global = (300 / 1.000) × 100 = 30,0 %.',
      'Para hallar un porcentaje global nunca promedies porcentajes de grupos de distinto tamaño: divide el total de casos sobre el total general.',
      'curated', 'seed-rc-011'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '30,0 %', true, 'Correcta: 300 becados / 1.000 estudiantes = 30,0 %.', 1),
      (v_q_id, 'B', '33,2 %', false, 'Resulta de promediar sin ponderar los porcentajes individuales (20 %, 30 %, 36 % y 46,7 %).', 2),
      (v_q_id, 'C', '20,0 %', false, 'Corresponde únicamente a la tasa de becas de Ingeniería.', 3),
      (v_q_id, 'D', '46,7 %', false, 'Corresponde únicamente a la tasa de becas de Humanidades.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_arg, v_stim_id, 'single_choice', 'high',
      'Un directivo sostiene que **Ingeniería** es la facultad con mayor inversión por estudiante porque tiene el presupuesto más alto (1.200 millones). Esta conclusión es:',
      'Presupuesto por estudiante: Ingeniería = 1.200/400 = 3,0M; Ciencias = 800/200 = 4,0M; Salud = 1.000/250 = 4,0M; Humanidades = 450/150 = 3,0M. Ciencias y Salud superan a Ingeniería.',
      'Siempre transforma montos totales en tasas por unidad (per cápita) antes de comparar eficiencia o inversión.',
      'curated', 'seed-rc-012'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Correcta, porque 1.200 millones supera a todos los demás presupuestos.', false, 'Ignora que Ingeniería también concentra el doble de estudiantes que Ciencias.', 1),
      (v_q_id, 'B', 'Falsa, porque Ingeniería invierte 3,0 millones por estudiante, menos que Ciencias y Salud (4,0 millones).', true, 'Correcta: 1.200/400 = 3,0M < 800/200 = 4,0M y 1.000/250 = 4,0M.', 2),
      (v_q_id, 'C', 'Falsa, porque Humanidades es la única facultad con mayor inversión por estudiante.', false, 'Humanidades también invierte exactamente 3,0 millones por estudiante (450/150).', 3),
      (v_q_id, 'D', 'Indeterminable, porque no se especifica cuánto reciben solo los becados.', false, 'El indicador inversión por estudiante se calcula directamente con presupuesto / estudiantes.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 3: Salarios mensuales en una pyme tecnológica (rc-013..016)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-rc-013') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_rc,
      'Estructura salarial mensual de una pyme tecnológica',
      'table',
      E'La tabla resume la planta de personal (14 empleados) y el salario mensual por cargo (en millones COP) de una empresa tecnológica.\n\n| Cargo | Empleados | Salario mensual (millones) |\n| --- | --- | --- |\n| Auxiliar operativo | 6 | 2,0 |\n| Analista | 4 | 3,5 |\n| Líder técnico | 3 | 6,0 |\n| Gerente general | 1 | 24,0 |',
      'Datos tabulares verificados para Saber Pro Simulator (uso educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_interp, v_stim_id, 'single_choice', 'low',
      '¿Cuál es el valor total de la **nómina mensual** de los 14 empleados de la empresa?',
      'Nómina = (6 × 2,0) + (4 × 3,5) + (3 × 6,0) + (1 × 24,0) = 12,0 + 14,0 + 18,0 + 24,0 = 68,0 millones COP.',
      'Multiplica el salario de cada cargo por la cantidad de empleados antes de sumar.',
      'curated', 'seed-rc-013'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '35,5 millones', false, 'Suma únicamente una vez cada salario sin multiplicar por el número de empleados.', 1),
      (v_q_id, 'B', '68,0 millones', true, 'Correcta: 12,0 + 14,0 + 18,0 + 24,0 = 68,0 millones COP.', 2),
      (v_q_id, 'C', '44,0 millones', false, 'Omite el salario mensual del gerente general (24,0 millones).', 3),
      (v_q_id, 'D', '56,0 millones', false, 'Omite la nómina completa de los seis auxiliares operativos (12,0 millones).', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'medium',
      '¿Cuál es la **mediana salarial** mensual de los 14 empleados?',
      'Al ordenar los 14 salarios de menor a mayor, las posiciones 1–6 valen 2,0 y las posiciones 7–10 valen 3,5. Como n = 14 es par, la mediana es el promedio de las posiciones 7 y 8: (3,5 + 3,5) / 2 = 3,5 millones.',
      'En tablas de frecuencia, usa frecuencias acumuladas para ubicar las posiciones centrales.',
      'curated', 'seed-rc-014'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '4,86 millones', false, 'Corresponde a la media aritmética (68,0 / 14), no a la mediana.', 1),
      (v_q_id, 'B', '3,5 millones', true, 'Correcta: tanto el dato 7 como el dato 8 corresponden al cargo de Analista (3,5 millones).', 2),
      (v_q_id, 'C', '4,75 millones', false, 'Promedia los dos salarios centrales de la lista de 4 cargos sin considerar las frecuencias.', 3),
      (v_q_id, 'D', '2,0 millones', false, 'Corresponde a la moda (el salario más frecuente), no a la mediana.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'medium',
      'La empresa decide aumentar en **10 %** únicamente el salario de los **auxiliares operativos y analistas**. ¿En cuánto aumenta la nómina mensual total?',
      'Subtotal actual de auxiliares (6 × 2,0 = 12,0) + analistas (4 × 3,5 = 14,0) = 26,0 millones. El 10 % de 26,0 millones es 2,6 millones.',
      'Aplica el porcentaje únicamente sobre el subgrupo afectado por la medida.',
      'curated', 'seed-rc-015'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '2,6 millones', true, 'Correcta: 0,10 × (12,0 + 14,0) = 2,6 millones adicionales al mes.', 1),
      (v_q_id, 'B', '6,8 millones', false, 'Calcula el 10 % sobre toda la nómina incluyendo líderes y gerente.', 2),
      (v_q_id, 'C', '0,55 millones', false, 'Calcula el 10 % de un auxiliar y un analista (2,0 + 3,5) sin multiplicar por las cantidades.', 3),
      (v_q_id, 'D', '1,2 millones', false, 'Incluye únicamente el aumento de los auxiliares operativos y omite a los analistas.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_arg, v_stim_id, 'single_choice', 'high',
      'La media salarial es de **4,86 millones** (68 / 14). Si se quiere comunicar el salario típico que recibe la mayoría de empleados, ¿por qué la **mediana (3,5 millones)** resulta más representativa que la media?',
      'El salario del gerente (24,0 millones) es un valor atípico extremo que eleva artificialmente la media; de hecho, 10 de los 14 empleados (71,4 %) ganan menos de 4,86 millones.',
      'En distribuciones con valores extremos (como salarios o precios de vivienda), la mediana es más robusta que la media.',
      'curated', 'seed-rc-016'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Porque el salario extremo del gerente (24,0 millones) sesga la media hacia arriba y 10 de 14 empleados ganan menos de 4,86 millones.', true, 'Correcta: la media es muy sensible a valores atípicos altos.', 1),
      (v_q_id, 'B', 'Porque la mediana siempre coincide con el salario más bajo de una empresa.', false, 'El salario más bajo es 2,0 millones; la mediana se ubica en el 50 % central (3,5 millones).', 2),
      (v_q_id, 'C', 'Porque la media solo puede calcularse cuando todos los cargos tienen igual número de empleados.', false, 'La media ponderada siempre es válida, aunque puede distorsionarse por valores extremos.', 3),
      (v_q_id, 'D', 'Porque la mediana aumenta automáticamente cada vez que sube el salario del gerente.', false, 'La mediana es resistente precisamente porque no cambia aunque el salario máximo se dispare.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 4: Control de calidad y probabilidad en dos plantas (rc-017..020)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-rc-017') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_rc,
      'Control de calidad en dos plantas de producción',
      'table',
      E'Un lote de 500 unidades fabricadas en dos plantas (Norte y Sur) pasó por inspección de calidad con los siguientes resultados.\n\n| Planta | Aprobados | Con defecto | Total |\n| --- | --- | --- | --- |\n| Norte | 270 | 30 | 300 |\n| Sur | 180 | 20 | 200 |\n| Total | 450 | 50 | 500 |',
      'Tabla de contingencia verificada para Saber Pro Simulator (uso educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_interp, v_stim_id, 'single_choice', 'low',
      'Si se selecciona una unidad al azar de **todo el lote**, ¿cuál es la probabilidad de que provenga de la planta **Sur y esté aprobada**?',
      'Hay 180 unidades aprobadas de la planta Sur sobre un total general de 500 unidades. P(Sur ∩ Aprobado) = 180 / 500 = 0,36 = 36 %.',
      'En probabilidades conjuntas ("y"), el denominador es siempre el gran total de la tabla.',
      'curated', 'seed-rc-017'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '36 %', true, 'Correcta: 180 / 500 = 36 %.', 1),
      (v_q_id, 'B', '40 %', false, 'Corresponde a la probabilidad total de ser de la planta Sur (200 / 500), sin filtrar aprobados.', 2),
      (v_q_id, 'C', '90 %', false, 'Corresponde a la probabilidad condicional de aprobación dado que es de Sur (180 / 200).', 3),
      (v_q_id, 'D', '54 %', false, 'Corresponde a las unidades aprobadas de la planta Norte (270 / 500).', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'high',
      'Se selecciona al azar una unidad y se comprueba que **tiene defecto**. ¿Cuál es la probabilidad de que haya sido fabricada en la planta **Norte**?',
      'Es una probabilidad condicional: se restringe el espacio muestral a las 50 unidades con defecto. De ellas, 30 provienen de Norte: P(Norte | Defecto) = 30 / 50 = 60 %.',
      'En probabilidades condicionales ("sabiendo que..." o "dado que..."), el denominador es únicamente el total de la condición.',
      'curated', 'seed-rc-018'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '6 %', false, 'Calcula la probabilidad conjunta P(Norte ∩ Defecto) = 30 / 500 en lugar de condicionar a defectos.', 1),
      (v_q_id, 'B', '10 %', false, 'Calcula la tasa de defectos dentro de Norte (30 / 300), invirtiendo la condición.', 2),
      (v_q_id, 'C', '60 %', true, 'Correcta: 30 / 50 = 0,60 = 60 %.', 3),
      (v_q_id, 'D', '40 %', false, 'Corresponde a la probabilidad de que el defecto provenga de la planta Sur (20 / 50).', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_arg, v_stim_id, 'single_choice', 'high',
      'Un supervisor concluye que la planta **Norte tiene peor calidad** que la planta Sur porque registró 30 unidades con defecto frente a 20 en Sur. Esta conclusión es:',
      'Al calcular las tasas relativas se obtiene: Norte = 30 / 300 = 10 % y Sur = 20 / 200 = 10 %. Ambas plantas presentan exactamente el mismo desempeño de calidad.',
      'Nunca compares frecuencias absolutas entre grupos de distinto tamaño; calcula siempre tasas porcentuales.',
      'curated', 'seed-rc-019'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Correcta, porque 30 defectos es un 50 % más alto que 20 defectos.', false, 'Ignora que la planta Norte también produjo exactamente un 50 % más de unidades (300 vs. 200).', 1),
      (v_q_id, 'B', 'Falsa, porque ambas plantas tienen exactamente la misma tasa de defectos (10 %).', true, 'Correcta: 30 / 300 = 10 % y 20 / 200 = 10 %.', 2),
      (v_q_id, 'C', 'Falsa, porque la planta Sur en realidad tiene el doble de tasa de defectos.', false, 'El cálculo 20 / 200 da 10 %, igual que Norte.', 3),
      (v_q_id, 'D', 'Indeterminable, porque no se conoce el precio de venta de cada unidad aprobada.', false, 'La tasa de defectos depende solo de las cantidades de inspección.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_rc, v_comp_form, v_stim_id, 'single_choice', 'medium',
      'Cada unidad con defecto genera un costo de reproceso de **$400.000**. Si un plan de mejora reduce los defectos de la planta **Norte en un 40 %**, ¿cuánto dinero ahorraría la empresa en reproceso en un lote similar?',
      'Reducción en Norte = 30 × 0,40 = 12 unidades defectuosas menos. Ahorro = 12 × $400.000 = $4.800.000.',
      'Primero halla el número de unidades ahorradas y luego multiplícalo por el costo unitario.',
      'curated', 'seed-rc-020'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', '$4.800.000', true, 'Correcta: 12 unidades menos × $400.000 = $4.800.000.', 1),
      (v_q_id, 'B', '$7.200.000', false, 'Corresponde al costo de las 18 unidades defectuosas restantes (60 %), no al ahorro.', 2),
      (v_q_id, 'C', '$12.000.000', false, 'Corresponde a eliminar el 100 % de los defectos de la planta Norte (30 × $400.000).', 3),
      (v_q_id, 'D', '$8.000.000', false, 'Aplica el 40 % sobre los 50 defectos de ambas plantas (20 × $400.000).', 4);
  end if;

  -- =========================================================================
  -- Recursos oficiales abiertos para Razonamiento Cuantitativo
  -- =========================================================================
  insert into public.study_resources (module_id, competency_id, title, resource_type, url, author_or_source, license, summary, is_official)
  values
    (
      v_rc,
      v_comp_interp,
      'Banco Mundial — Datos Abiertos de Colombia',
      'reading',
      'https://data.worldbank.org/country/colombia',
      'Banco Mundial Open Data',
      'CC BY 4.0',
      'Series históricas oficiales de Colombia (población, PIB per cápita, internet, energía y empleo) para practicar interpretación de tablas y tasas.',
      true
    ),
    (
      v_rc,
      v_comp_form,
      'Portal de Datos Abiertos de Colombia (datos.gov.co)',
      'reading',
      'https://www.datos.gov.co/',
      'Ministerio TIC — Gobierno de Colombia',
      'Open Data',
      'Repositorio nacional de conjuntos públicos reales (TRM, DIVIPOLA, movilidad, salud y educación) en formato tabular.',
      true
    )
  on conflict (module_id, url) do nothing;
end $$;
