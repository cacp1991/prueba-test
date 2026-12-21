-- =============================================================================
-- Lectura Crítica — Banco mínimo garantizado de 20 preguntas (4 existentes + 16 nuevas)
-- =============================================================================

do $$
declare
  v_lc uuid;
  v_comp_local uuid;
  v_comp_global uuid;
  v_comp_critica uuid;
  v_stim_id uuid;
  v_q_id uuid;
begin
  select id into v_lc from public.exam_modules where slug = 'lectura-critica';
  if v_lc is null then
    return;
  end if;

  select id into v_comp_local from public.competencies where module_id = v_lc and name = 'Comprensión local';
  select id into v_comp_global from public.competencies where module_id = v_lc and name = 'Articulación global';
  select id into v_comp_critica from public.competencies where module_id = v_lc and name = 'Reflexión y evaluación';

  -- =========================================================================
  -- ESTÍMULO 1: Filosofía política y confianza social (4 preguntas: lc-005..008)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-lc-005') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_lc,
      'El contrato implícito de la vida cotidiana',
      'text',
      'Quien sostiene que el orden social depende únicamente de la vigilancia y la sanción penal ignora la fuerza silenciosa de la confianza mutua. Cuando una persona cruza una calle con el semáforo en verde, o paga un pasaje sin que un inspector la observe permanentemente, no actúa solo por temor al castigo, sino porque presupone que los demás comparten la misma expectativa de reciprocidad. Sin duda, las leyes cumplen una función indispensable cuando ese acuerdo tácito se fractura; sin embargo, ninguna estructura coercitiva podría sostener a una comunidad en la que la desconfianza fuese la regla general. Por ello, fortalecer la cultura cívica no constituye un adorno retórico, sino la condición práctica que hace viables las propias instituciones.',
      'Texto filosófico-argumentativo original para Saber Pro Simulator (dominio educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_local, v_stim_id, 'single_choice', 'low',
      'En el texto, la expresión "acuerdo tácito" se refiere principalmente a:',
      'Un acuerdo tácito es una norma o expectativa compartida que no está escrita formalmente ni requiere vigilancia constante para ser respetada.',
      'Cuando te pregunten por una expresión, sustitúyela mentalmente por cada opción y comprueba si conserva el sentido del párrafo.',
      'curated', 'seed-lc-005'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Un contrato jurídico firmado ante notario por todos los ciudadanos.', false, 'El texto contrapone el acuerdo tácito a la sanción formal y las leyes escritas.', 1),
      (v_q_id, 'B', 'Una expectativa implícita de reciprocidad que guía el comportamiento social.', true, 'Correcta: retoma exactamente la idea de expectativa mutua mencionada en la oración anterior.', 2),
      (v_q_id, 'C', 'Una estrategia policial diseñada para vigilar el tránsito vehicular.', false, 'La vigilancia se describe como insuficiente para sostener el orden por sí sola.', 3),
      (v_q_id, 'D', 'Una promesa retórica sin consecuencias reales en la vida pública.', false, 'El autor afirma justo lo contrario: es la condición práctica que hace viables las instituciones.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Cuál es la relación entre la segunda oración (ejemplos cotidianos) y la tesis final del párrafo?',
      'Los ejemplos del semáforo y el pasaje aportan evidencia cotidiana que respalda la conclusión de que la confianza y la cultura cívica hacen viables las instituciones.',
      'Pregúntate qué papel cumple cada oración: premisa, ejemplo, objeción o conclusión.',
      'curated', 'seed-lc-006'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'La segunda oración contradice la tesis final al demostrar que las leyes son innecesarias.', false, 'El autor no afirma que las leyes sean innecesarias; reconoce su función indispensable.', 1),
      (v_q_id, 'B', 'La segunda oración ilustra con casos concretos la idea que sustenta la tesis final.', true, 'Correcta: los ejemplos muestran cómo opera en la práctica la confianza mutua.', 2),
      (v_q_id, 'C', 'La segunda oración plantea una excepción excepcional que invalida la cultura cívica.', false, 'Se presentan como situaciones cotidianas normales, no como excepciones.', 3),
      (v_q_id, 'D', 'La segunda oración introduce un tema económico ajeno al argumento principal.', false, 'El pago del pasaje ilustra reciprocidad cívica, no un análisis económico.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_critica, v_stim_id, 'single_choice', 'high',
      '¿Cuál de las siguientes posturas sería MÁS incompatible con el argumento del autor?',
      'El autor rechaza explícitamente la idea de que el orden social pueda sostenerse únicamente mediante vigilancia y castigo sin confianza cívica.',
      'Para hallar una postura incompatible, busca el enunciado que niegue el núcleo central del texto.',
      'curated', 'seed-lc-007'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Combinar normas claras con programas de educación ciudadana desde la escuela.', false, 'Esa propuesta es plenamente compatible con la postura del autor.', 1),
      (v_q_id, 'B', 'Aumentar las cámaras y multas como único mecanismo suficiente para garantizar la convivencia.', true, 'Correcta: contradice directamente la afirmación de que ninguna estructura coercitiva basta sin confianza mutua.', 2),
      (v_q_id, 'C', 'Aplicar sanciones cuando el respeto voluntario a las normas se rompe reiteradamente.', false, 'El texto reconoce que las leyes actúan cuando el acuerdo tácito se fractura.', 3),
      (v_q_id, 'D', 'Estudiar el impacto de la desconfianza interpersonal en el cumplimiento de las reglas.', false, 'Esta acción coincide con el análisis planteado en el texto.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_local, v_stim_id, 'single_choice', 'medium',
      '¿Qué matiz introduce la frase "Sin duda" al inicio de la tercera oración?',
      'Con "Sin duda", el autor realiza una concesión retórica: admite la importancia de las leyes antes de restringir su alcance con el conector "sin embargo".',
      'En textos argumentativos, las concesiones preparan el terreno para un contraargumento o matiz decisivo.',
      'curated', 'seed-lc-008'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Ironía para desacreditar por completo la existencia de los códigos penales.', false, 'No hay ironía; el reconocimiento de las leyes es serio y literal.', 1),
      (v_q_id, 'B', 'Una concesión que reconoce el papel de las leyes antes de precisar sus límites.', true, 'Correcta: concede la utilidad legal para luego contrastarla con la necesidad de confianza.', 2),
      (v_q_id, 'C', 'Una duda metódica sobre si los semáforos funcionan correctamente.', false, 'No expresa incertidumbre sino reafirmación previa al contraste.', 3),
      (v_q_id, 'D', 'Una orden directa dirigida a los legisladores.', false, 'El tono es argumentativo y explicativo, no imperativo.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 2: Divulgación científica y sesgo de confirmación (4 preguntas: lc-009..012)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-lc-009') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_lc,
      'Por qué cuesta tanto cambiar de opinión frente a la evidencia',
      'text',
      'Durante décadas se supuso que las personas adoptan creencias erróneas simplemente por falta de acceso a datos verificables. Bajo ese supuesto, bastaría con difundir cifras claras y correcciones públicas para disipar la desinformación. No obstante, investigaciones en psicología cognitiva muestran un panorama más complejo: el cerebro humano no evalúa la información como un juez neutral, sino que tiende a proteger las ideas vinculadas a la propia identidad o grupo de pertenencia. Este fenómeno, conocido como sesgo de confirmación, lleva a aceptar sin escrutinio los argumentos que confirman lo que ya creemos y a exigir estándares de prueba desproporcionados a los que nos contradicen. En consecuencia, una comunicación científica eficaz no solo debe presentar hechos precisos, sino también diseñar mensajes que reduzcan la sensación de amenaza y fomenten el pensamiento metacognitivo.',
      'Ensayo de divulgación científica original para Saber Pro Simulator (dominio educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_local, v_stim_id, 'single_choice', 'low',
      'Según el texto, ¿en qué consiste el "sesgo de confirmación"?',
      'El texto lo define explícitamente como la tendencia a aceptar sin mayor revisión lo que confirma creencias previas y exigir pruebas excesivas a lo que las contradice.',
      'Busca siempre si el texto incluye una definición explícita inmediatamente después de un término técnico.',
      'curated', 'seed-lc-009'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'En la incapacidad física de recordar cifras estadísticas después de leer una noticia.', false, 'El texto habla de criterios desiguales de evaluación, no de memoria física.', 1),
      (v_q_id, 'B', 'En evaluar con menos rigor lo que apoya nuestras creencias y con más exigencia lo que las contradice.', true, 'Correcta: parafrasea de forma exacta la definición dada en el texto.', 2),
      (v_q_id, 'C', 'En rechazar sistemáticamente cualquier hallazgo proveniente de la psicología cognitiva.', false, 'No se limita a una disciplina específica.', 3),
      (v_q_id, 'D', 'En la ausencia total de acceso a datos verificables en plataformas digitales.', false, 'Esa corresponde a la explicación antigua que el texto considera insuficiente.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Cuál es la estructura argumentativa general del párrafo?',
      'El párrafo parte de una hipótesis tradicional (falta de datos), la refuta con evidencia psicológica (sesgo de confirmación) y deriva una recomendación práctica para la comunicación científica.',
      'Resume cada bloque en 2 o 3 palabras para reconocer el patrón textual (problema-solución, hipótesis-refutación, etc.).',
      'curated', 'seed-lc-010'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Descripción cronológica de experimentos realizados en laboratorios durante el siglo XX.', false, 'No narra experimentos específicos ni fechas históricas.', 1),
      (v_q_id, 'B', 'Presentación de una creencia previa, contraste con evidencia y propuesta de mejora.', true, 'Correcta: describe fielmente la progresión desde "Durante décadas se supuso" hasta "En consecuencia".', 2),
      (v_q_id, 'C', 'Comparación imparcial entre dos teorías científicas sin tomar ninguna postura.', false, 'El autor sí adopta una postura clara a favor de considerar el sesgo cognitivo.', 3),
      (v_q_id, 'D', 'Lista de consejos prácticos sin explicación conceptual previa.', false, 'La recomendación aparece únicamente al final, fundamentada en el análisis previo.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_critica, v_stim_id, 'single_choice', 'high',
      'Una campaña de salud pública intenta corregir un mito difundiendo únicamente gráficos técnicos en tono burlón hacia quienes creen en él. Según el autor, esta campaña probablemente:',
      'Al ridiculizar a la audiencia, aumenta la sensación de amenaza identitaria, activando defensas cognitivas en lugar de favorecer la revisión reflexiva de las creencias.',
      'Aplica la conclusión del autor a un escenario nuevo para evaluar su eficacia esperada.',
      'curated', 'seed-lc-011'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Será plenamente exitosa porque utiliza cifras verificables y claras.', false, 'El texto advierte que los datos por sí solos no bastan si no se cuida la dimensión emocional e identitaria.', 1),
      (v_q_id, 'B', 'Resultará poco eficaz porque refuerza la sensación de amenaza y la actitud defensiva.', true, 'Correcta: contradice directamente la recomendación de reducir la amenaza y fomentar reflexión.', 2),
      (v_q_id, 'C', 'Eliminará el sesgo de confirmación de forma permanente en toda la población.', false, 'El sesgo de confirmación es una tendencia cognitiva difícil de erradicar con burlas.', 3),
      (v_q_id, 'D', 'Demostrará que la falta de datos es la única causa real de la desinformación.', false, 'Esta opción vuelve al supuesto inicial ya cuestionado.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Qué presupone el autor al emplear la metáfora "el cerebro humano no evalúa la información como un juez neutral"?',
      'La metáfora contrapone un ideal de objetividad imparcial (el juez neutral) con la realidad de una mente influida por emociones, identidad y pertenencia grupal.',
      'Las metáforas suelen condensar la idea clave de un párrafo: traduce la imagen a una afirmación literal.',
      'curated', 'seed-lc-012'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Que las personas están involucradas frecuentemente en procesos judiciales.', false, 'Es una analogía figurativa, no una afirmación literal sobre tribunales.', 1),
      (v_q_id, 'B', 'Que los procesos de razonamiento están condicionados por factores identitarios y afectivos.', true, 'Correcta: traduce con exactitud el contraste entre neutralidad ideal y evaluación sesgada.', 2),
      (v_q_id, 'C', 'Que el método científico es incapaz de producir conocimientos confiables.', false, 'El autor confía en la comunicación científica y en la evidencia verificable.', 3),
      (v_q_id, 'D', 'Que los jueces profesionales son inmunes al sesgo de confirmación.', false, 'El juez funciona aquí solo como figura ideal de imparcialidad.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 3: Literatura y memoria histórica (4 preguntas: lc-013..016)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-lc-013') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_lc,
      'La biblioteca que sobrevivió al polvo',
      'text',
      'Durante años, los habitantes del pueblo creyeron que la antigua biblioteca municipal solo guardaba papeles amarillentos sin utilidad práctica. Cuando se anunció su demolición para construir un estacionamiento, nadie protestó en la primera reunión. Sin embargo, el día previo al cierre, la archivista abrió una caja olvidada y expuso cartas escritas por familias que habían fundado el mercado, mapas de quebradas ya canalizadas y actas de las primeras escuelas rurales. De pronto, los vecinos dejaron de ver un edificio húmedo y empezaron a reconocer en aquellas páginas el rastro de sus propios apellidos. El silencio inicial se transformó en una asamblea improvisada: comprender que el pasado no es un objeto inmóvil sino una voz que ayuda a interpretar el presente bastó para que la comunidad defendiera su biblioteca.',
      'Relato literario original para Saber Pro Simulator (dominio educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_local, v_stim_id, 'single_choice', 'low',
      '¿Qué acontecimiento provoca el cambio de actitud de los habitantes frente a la demolición?',
      'El giro ocurre cuando la archivista muestra documentos históricos locales (cartas, mapas y actas) que conectan a los vecinos con su propia historia familiar.',
      'Ubica el conector de contraste ("Sin embargo") para identificar el punto de inflexión en un relato.',
      'curated', 'seed-lc-013'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'La promesa oficial de construir un estacionamiento gratuito.', false, 'Ese anuncio ocurrió antes y no generó protestas.', 1),
      (v_q_id, 'B', 'El hallazgo y la exposición de documentos que vinculaban el archivo con la memoria familiar.', true, 'Correcta: al verse reflejados en las cartas y actas, los vecinos valoraron la biblioteca.', 2),
      (v_q_id, 'C', 'La llegada de un equipo de arquitectos extranjeros interesados en la fachada.', false, 'El texto no menciona arquitectos extranjeros.', 3),
      (v_q_id, 'D', 'La presión de una multa económica impuesta por el municipio.', false, 'La reacción nace de la identificación cultural, no de una sanción.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Qué sentido simbólico adquiere el paso de "un edificio húmedo" a "una voz que ayuda a interpretar el presente"?',
      'Simboliza la transformación de un espacio percibido como inerte y obsoleto en un patrimonio vivo que aporta identidad y criterio a la comunidad.',
      'En textos narrativos, presta atención a cómo cambia la descripción de un mismo objeto entre el inicio y el final.',
      'curated', 'seed-lc-014'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Indica que la biblioteca fue remodelada con equipos de sonido modernos.', false, 'No describe una obra física sino un cambio de percepción simbólica.', 1),
      (v_q_id, 'B', 'Representa el paso de percibir la memoria como algo inútil a valorarla como herencia viva.', true, 'Correcta: sintetiza la metáfora central del relato.', 2),
      (v_q_id, 'C', 'Demuestra que los vecinos confundieron las cartas antiguas con noticias actuales.', false, 'Los vecinos reconocieron explícitamente el pasado de sus antepasados.', 3),
      (v_q_id, 'D', 'Sugiere que el estacionamiento era más necesario para el comercio local.', false, 'El relato toma distancia de la idea de reemplazar el archivo por un estacionamiento.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_critica, v_stim_id, 'single_choice', 'high',
      '¿Qué crítica implícita hacia la gestión cultural contemporánea puede inferirse del relato?',
      'El cuento sugiere que las comunidades suelen permitir la pérdida de su patrimonio cuando las instituciones no logran hacerlo cercano, visible y significativo para la vida cotidiana.',
      'Identifica qué problema general de la sociedad se refleja en la anécdota particular del cuento.',
      'curated', 'seed-lc-015'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Que las personas se desconectan de su patrimonio cuando este permanece oculto o ajeno a su historia.', true, 'Correcta: mientras los documentos estuvieron en cajas cerradas, nadie defendió el lugar.', 1),
      (v_q_id, 'B', 'Que los municipios nunca deben destinar presupuesto a la infraestructura vial.', false, 'El texto no formula una regla absoluta contra las vías o estacionamientos.', 2),
      (v_q_id, 'C', 'Que los documentos históricos solo tienen valor si fueron escritos por gobernantes.', false, 'Por el contrario, las cartas eran de familias comunes fundadoras del mercado.', 3),
      (v_q_id, 'D', 'Que las bibliotecas rurales son imposibles de conservar en climas húmedos.', false, 'La humedad se usa como detalle descriptivo del abandono, no como argumento técnico.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Cuál de los siguientes títulos alternativos recogería mejor el tema central del relato?',
      '"El despertar de la memoria compartida" captura tanto la indiferencia inicial como el reconocimiento colectivo final.',
      'Un buen título abarca el arco completo del texto, no solo un detalle aislado.',
      'curated', 'seed-lc-016'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Manual de restauración de papel antiguo.', false, 'El texto no ofrece instrucciones técnicas de restauración.', 1),
      (v_q_id, 'B', 'El despertar de la memoria compartida.', true, 'Correcta: resume fielmente la transformación de la comunidad frente a su archivo.', 2),
      (v_q_id, 'C', 'Cómo diseñar un estacionamiento municipal eficiente.', false, 'Solo menciona el proyecto como detonante inicial.', 3),
      (v_q_id, 'D', 'La vida privada de una archivista solitaria.', false, 'La archivista es catalizadora, pero el protagonista colectivo es el pueblo.', 4);
  end if;

  -- =========================================================================
  -- ESTÍMULO 4: Ética de la inteligencia artificial en educación (4 preguntas: lc-017..020)
  -- =========================================================================
  if not exists (select 1 from public.questions where fingerprint = 'seed-lc-017') then
    insert into public.stimuli (module_id, title, content_type, body_markdown, source_citation, license)
    values (
      v_lc,
      'Delegar la respuesta no es delegar el criterio',
      'text',
      'Las herramientas de inteligencia artificial generativa permiten redactar resúmenes, resolver ejercicios y comparar hipótesis en cuestión de segundos. Ante esta velocidad, algunos sectores celebran que la escuela podrá prescindir de tareas memorísticas, mientras otros temen la desaparición del esfuerzo intelectual. Sin embargo, el dilema no debería plantearse como una disyuntiva absoluta entre prohibir la tecnología o rendirse ante ella. Una máquina puede producir un texto sintácticamente impecable y, al mismo tiempo, reproducir imprecisiones sutiles o sesgos ocultos en sus datos de entrenamiento. Por tanto, el reto educativo contemporáneo consiste en desplazar el énfasis desde la simple obtención de respuestas hacia la formulación de preguntas pertinentes, la verificación de fuentes y la capacidad de argumentar por qué una conclusión es válida.',
      'Columna de opinión educativa original para Saber Pro Simulator (dominio educativo abierto).',
      'CC BY 4.0'
    ) returning id into v_stim_id;

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_local, v_stim_id, 'single_choice', 'low',
      'En el contexto del párrafo, la palabra "disyuntiva" significa:',
      'Una disyuntiva es una situación en la que parece necesario elegir entre dos opciones excluyentes (en este caso, prohibir la IA o rendirse ante ella).',
      'Revisa las dos alternativas unidas por "entre ... o ..." para deducir el significado preciso de un sustantivo.',
      'curated', 'seed-lc-017'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Un error de programación frecuente en algoritmos recientes.', false, 'No se refiere a fallos técnicos de software.', 1),
      (v_q_id, 'B', 'Una elección forzada entre dos posturas extremas y opuestas.', true, 'Correcta: el autor explícitamente menciona "prohibir la tecnología o rendirse ante ella".', 2),
      (v_q_id, 'C', 'Una ventaja económica derivada de automatizar tareas escolares.', false, 'El texto no aborda beneficios económicos.', 3),
      (v_q_id, 'D', 'Una alianza estratégica entre escuelas y empresas tecnológicas.', false, 'No describe ningún acuerdo comercial.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_global, v_stim_id, 'single_choice', 'medium',
      '¿Qué idea articula la transición entre la advertencia sobre "imprecisiones sutiles" y la conclusión final?',
      'Como la IA puede sonar convincente pero equivocarse o presentar sesgos, el estudiante necesita desarrollar verificación de fuentes y juicio crítico en lugar de copiar respuestas.',
      'Busca cómo una debilidad señalada en el desarrollo justifica exactamente la propuesta de la conclusión.',
      'curated', 'seed-lc-018'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Dado que la IA es infalible en redacción, los docentes solo deben calificar ortografía.', false, 'Contradice la advertencia sobre sesgos e imprecisiones.', 1),
      (v_q_id, 'B', 'Dado que un texto bien escrito puede contener errores ocultos, la escuela debe priorizar el criterio y la verificación.', true, 'Correcta: une de forma lógica la premisa técnica con el reto educativo.', 2),
      (v_q_id, 'C', 'Dado que los resúmenes automáticos son lentos, conviene volver únicamente a la memorización.', false, 'El texto destaca su velocidad y no propone volver exclusivamente a memorizar.', 3),
      (v_q_id, 'D', 'Dado que todas las fuentes digitales son falsas, deben evitarse las consultas en línea.', false, 'El autor pide verificar fuentes, no descartarlas por completo.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_critica, v_stim_id, 'single_choice', 'high',
      '¿Qué actividad de clase sería MÁS coherente con la propuesta educativa del autor?',
      'Evaluar, contrastar fuentes y detectar posibles errores o sesgos en una salida de IA entrena exactamente las habilidades que el autor defiende.',
      'Selecciona la opción que ponga al estudiante en rol activo de evaluador crítico.',
      'curated', 'seed-lc-019'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Pedir que los estudiantes copien un ensayo generado por IA sin revisar sus citas.', false, 'Esto delega completamente el criterio y va contra la tesis del texto.', 1),
      (v_q_id, 'B', 'Bloquear el acceso a internet en toda la universidad durante el semestre.', false, 'Reproduce la postura extrema de prohibición absoluta que el autor cuestiona.', 2),
      (v_q_id, 'C', 'Solicitar que los estudiantes auditen un texto generado por IA contrastando cada afirmación con fuentes académicas.', true, 'Correcta: integra la herramienta fomentando preguntas pertinentes, verificación y argumentación.', 3),
      (v_q_id, 'D', 'Reemplazar todas las evaluaciones por preguntas de memoria literal.', false, 'No aborda la evaluación crítica propuesta en el cierre.', 4);

    insert into public.questions (module_id, competency_id, stimulus_id, question_type, difficulty, prompt_markdown, general_explanation, study_tip, origin, fingerprint)
    values (
      v_lc, v_comp_critica, v_stim_id, 'single_choice', 'medium',
      'El tono predominante del autor a lo largo del texto puede caracterizarse como:',
      'El autor evita el alarmismo y el entusiasmo ciego; expone dos posturas opuestas, identifica un riesgo concreto y propone un equilibrio pedagógico razonado.',
      'Fíjate en el vocabulario: adjetivos neutros y conectores lógicos indican un tono reflexivo y ponderado.',
      'curated', 'seed-lc-020'
    ) returning id into v_q_id;

    insert into public.question_options (question_id, label, content_markdown, is_correct, explanation, sort_order) values
      (v_q_id, 'A', 'Alarmista y apocalíptico frente al avance tecnológico.', false, 'El autor rechaza expresamente los extremos y plantea una vía formativa.', 1),
      (v_q_id, 'B', 'Ponderado y reflexivo, pues equilibra oportunidades y riesgos.', true, 'Correcta: reconoce el potencial de la herramienta sin ignorar sus limitaciones.', 2),
      (v_q_id, 'C', 'Promocional y acrítico en favor de las empresas de software.', false, 'Señala explícitamente imprecisiones y sesgos.', 3),
      (v_q_id, 'D', 'Sarcástico hacia el trabajo de los profesores.', false, 'Su tono es respetuoso y constructivo respecto al rol docente.', 4);
  end if;
end $$;
