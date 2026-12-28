import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';

/**
 * Contexto del último intento realizado por el usuario en un módulo específico.
 * Se consulta ANTES de generar nuevas preguntas para prohibir temas, títulos y enunciados repetidos.
 */
export interface GenerationContext {
  /** Enunciados de las preguntas del último intento en el módulo. */
  previousPrompts: string[];
  /** Títulos de lecturas, tablas o casos usados en el último intento. */
  previousStimulusTitles: string[];
}

const STOPWORDS = new Set([
  // Español
  'para', 'como', 'entre', 'sobre', 'mediante', 'porque', 'cuando', 'donde', 'quien',
  'quienes', 'cual', 'cuales', 'este', 'esta', 'estos', 'estas', 'unos', 'unas',
  'pero', 'sino', 'aunque', 'desde', 'hasta', 'hacia', 'segun', 'contra', 'bajo',
  'ante', 'tras', 'durante', 'todo', 'toda', 'todos', 'todas', 'otro', 'otra',
  'otros', 'otras', 'mismo', 'misma', 'muy', 'mas', 'menos', 'solo', 'tambien',
  'puede', 'pueden', 'debe', 'deben', 'seria', 'tienen', 'tiene', 'hacer', 'forma',
  'sido', 'siendo', 'estar', 'estan', 'texto', 'pregunta', 'siguiente', 'siguientes',
  'opcion', 'opciones', 'afirmacion', 'acuerdo', 'tabla', 'registro',
  // Inglés
  'that', 'with', 'from', 'this', 'these', 'those', 'their', 'there', 'where',
  'which', 'while', 'about', 'after', 'before', 'between', 'under', 'over',
  'into', 'through', 'during', 'would', 'could', 'should', 'have', 'been',
  'were', 'your', 'will', 'does', 'what', 'when', 'following', 'according',
]);

const SPANISH_FUNCTION_WORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al',
  'en', 'por', 'para', 'con', 'sin', 'sobre', 'entre', 'hacia', 'desde', 'hasta',
  'que', 'como', 'pero', 'sino', 'porque', 'aunque', 'cuando', 'donde', 'quien',
  'cual', 'segun', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'es', 'son',
  'fue', 'fueron', 'ser', 'esta', 'estan', 'su', 'sus', 'se', 'no', 'ni', 'si',
  'mas', 'muy', 'ya', 'también', 'mediante', 'puede', 'debe', 'tiene', 'tienen',
]);

const ENGLISH_FUNCTION_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'they', 'their', 'there',
  'which', 'what', 'when', 'where', 'would', 'could', 'should', 'about', 'into',
  'between', 'through', 'these', 'those', 'also', 'more', 'most', 'only', 'than',
  'then', 'because', 'while', 'been', 'will', 'can', 'does', 'did', 'its', 'our',
]);

const GEO_VARIANT_TOKENS = new Set([
  'colombia', 'colombiana', 'colombiano',
  'mexico', 'mexicana', 'mexicano',
  'chile', 'chilena', 'chileno',
  'peru', 'peruana', 'peruano',
  'brasil', 'brasilena', 'brasileno',
  'argentina', 'argentino',
  'ecuador', 'ecuatoriana', 'ecuatoriano',
  'latinoamerica', 'latinoamericana', 'latinoamericano',
  'bogota', 'medellin', 'cali', 'barranquilla', 'bucaramanga', 'cartagena',
  'norte', 'sur', 'oriente', 'occidente',
  'alfa', 'beta', 'gamma',
  'trimestral', 'mensual', 'anual', 'diaria', 'diario', 'semanal',
]);

function normalizeRawText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Construye una firma estructural independiente de ciudad, país, región, moneda/periodo
 * y rangos de fechas o cifras, para detectar plantillas clonadas con distinto contexto.
 */
export function normalizeStructuralSignature(text: string): string {
  const withoutDatesAndRanges = text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    // Elimina rangos entre paréntesis como (12-23 a 12-27), (2021–2025) o (2024-2026)
    .replace(/\(\s*\d{1,4}\s*[-–/]\s*\d{1,4}(?:\s+a\s+\d{1,4}\s*[-–/]\s*\d{1,4})?\s*\)/g, ' ')
    // Elimina rangos de años o fechas sueltas
    .replace(/\b\d{1,4}\s*[-–/]\s*\d{1,4}\b/g, ' ')
    // Elimina códigos de trimestre/periodo (T1..T4)
    .replace(/\bt[1-4]\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');

  const kept: string[] = [];
  for (const part of withoutDatesAndRanges.split(/\s+/)) {
    if (!part) continue;
    if (/^\d+$/.test(part)) continue;
    if (GEO_VARIANT_TOKENS.has(part)) continue;
    kept.push(part);
  }
  return kept.join(' ').trim();
}

/** Extrae tokens temáticos significativos (longitud >= 4, sin acentos ni palabras vacías). */
export function normalizeTopicTokens(text: string): Set<string> {
  const normalized = normalizeRawText(text);
  const tokens = new Set<string>();
  for (const part of normalized.split(' ')) {
    if (part.length < 4) continue;
    if (/^\d+$/.test(part)) continue;
    if (STOPWORDS.has(part)) continue;
    tokens.add(part);
  }
  return tokens;
}

/**
 * Calcula la similitud léxica entre dos textos combinando Jaccard y contención
 * (útil cuando un enunciado corto está contenido dentro de uno más largo).
 */
export function computeTokenOverlap(a: string, b: string): number {
  const setA = normalizeTopicTokens(a);
  const setB = normalizeTopicTokens(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }

  const union = setA.size + setB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  const containment = intersection / Math.min(setA.size, setB.size);
  return Math.max(jaccard, containment);
}

/** Verifica si un título de lectura/tabla/caso repite alguno previo (incluyendo cambios de ciudad/país/fecha). */
export function isTitleRepeated(title: string, previousTitles: readonly string[]): boolean {
  const normalizedTitle = normalizeRawText(title);
  if (!normalizedTitle || previousTitles.length === 0) return false;
  const sigTitle = normalizeStructuralSignature(title);

  for (const prev of previousTitles) {
    const normalizedPrev = normalizeRawText(prev);
    if (!normalizedPrev) continue;
    if (normalizedTitle === normalizedPrev) return true;
    if (computeTokenOverlap(title, prev) >= 0.65) return true;

    const sigPrev = normalizeStructuralSignature(prev);
    if (sigTitle.length >= 10 && sigPrev.length >= 10) {
      if (sigTitle === sigPrev) return true;
      if (computeTokenOverlap(sigTitle, sigPrev) >= 0.6) return true;
    }
  }
  return false;
}

/** Verifica si un enunciado repite una plantilla previa (aunque cambien cifras, ciudades, moneda o dado/moneda). */
export function isPromptTemplateRepeated(
  promptMarkdown: string,
  previousPrompts: readonly string[],
): boolean {
  const normalizedPrompt = normalizeRawText(promptMarkdown);
  if (!normalizedPrompt || previousPrompts.length === 0) return false;
  const sigPrompt = normalizeStructuralSignature(promptMarkdown);

  for (const prevPrompt of previousPrompts) {
    if (!prevPrompt.trim()) continue;
    if (normalizedPrompt === normalizeRawText(prevPrompt)) return true;
    if (computeTokenOverlap(promptMarkdown, prevPrompt) >= 0.45) return true;

    const sigPrev = normalizeStructuralSignature(prevPrompt);
    if (sigPrompt.length >= 20 && sigPrev.length >= 20) {
      if (sigPrompt === sigPrev) return true;
      if (computeTokenOverlap(sigPrompt, sigPrev) >= 0.5) return true;
    }
  }

  return false;
}

/**
 * Determina si una pregunta recién generada o candidata repite el historial
 * (por coincidencia de familia de título de estímulo o plantilla estructural del enunciado).
 */
export function isTooSimilarToHistory(
  promptMarkdown: string,
  stimulusTitle: string | undefined,
  context?: GenerationContext,
): boolean {
  if (!context) return false;

  if (stimulusTitle && isTitleRepeated(stimulusTitle, context.previousStimulusTitles)) {
    return true;
  }

  return isPromptTemplateRepeated(promptMarkdown, context.previousPrompts);
}

/**
 * Compacta el historial conservando los títulos y enunciados únicos más recientes
 * según su firma estructural para no saturar prompts ni verificaciones.
 */
export function deduplicateHistoryContext(
  prompts: readonly string[],
  stimulusTitles: readonly string[],
): GenerationContext {
  const uniqueTitles: string[] = [];
  for (const raw of stimulusTitles) {
    const clean = raw.trim();
    if (!clean) continue;
    if (!isTitleRepeated(clean, uniqueTitles)) {
      uniqueTitles.push(clean);
    }
  }

  const uniquePrompts: string[] = [];
  for (const raw of prompts) {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (!isPromptTemplateRepeated(clean, uniquePrompts)) {
      uniquePrompts.push(clean);
    }
  }

  return {
    previousPrompts: uniquePrompts,
    previousStimulusTitles: uniqueTitles,
  };
}

/**
 * Filtra un lote generado eliminando preguntas repetidas o muy cercanas al último intento
 * y descarta estímulos huérfanos que queden sin preguntas asociadas.
 */
export function filterNovelQuestions(
  questions: ImportQuestionDto[],
  stimuli: ImportStimulusDto[],
  context?: GenerationContext,
): { stimuli: ImportStimulusDto[]; questions: ImportQuestionDto[] } {
  if (
    !context ||
    (context.previousPrompts.length === 0 && context.previousStimulusTitles.length === 0)
  ) {
    return { stimuli, questions };
  }

  const stimulusTitleByKey = new Map<string, string>();
  for (const stim of stimuli) {
    if (stim.clientKey) {
      stimulusTitleByKey.set(stim.clientKey, stim.title);
    }
  }

  const keptQuestions = questions.filter((q) => {
    const stimTitle = q.stimulusKey ? stimulusTitleByKey.get(q.stimulusKey) : undefined;
    return !isTooSimilarToHistory(q.promptMarkdown, stimTitle, context);
  });

  const usedStimulusKeys = new Set(
    keptQuestions.map((q) => q.stimulusKey).filter((k): k is string => Boolean(k)),
  );
  const keptStimuli = stimuli.filter((stim) =>
    stim.clientKey ? usedStimulusKeys.has(stim.clientKey) : true,
  );

  return { stimuli: keptStimuli, questions: keptQuestions };
}

/**
 * Heurística rápida para garantizar que los módulos no-inglés (especialmente Lectura Crítica
 * y fuentes como OpenAlex) reciban y generen contenido realmente en español.
 */
export function isLikelySpanishText(text: string): boolean {
  const sample = text.trim();
  if (!sample) return false;

  const hasSpanishMarks = /[áéíóúüñ¿¡]/i.test(sample);
  const words = sample.toLowerCase().match(/[a-záéíóúüñ]+/g) ?? [];
  if (words.length === 0) return false;

  let esHits = 0;
  let enHits = 0;
  for (const word of words) {
    if (SPANISH_FUNCTION_WORDS.has(word)) esHits += 1;
    if (ENGLISH_FUNCTION_WORDS.has(word)) enHits += 1;
  }

  // En textos con signos exclusivos de español (¿, ¡, ñ, tildes) se exige menor margen léxico.
  if (hasSpanishMarks && esHits >= enHits) {
    return true;
  }
  return esHits > enHits;
}

/**
 * Construye el bloque de instrucciones de exclusión para el prompt de la IA usando
 * las últimas preguntas y estímulos realizados por el usuario en el módulo.
 */
export function buildAvoidHistoryPromptSection(
  context?: GenerationContext,
  language: 'es' | 'en' = 'es',
): string {
  if (!context) return '';

  const deduped = deduplicateHistoryContext(
    context.previousPrompts,
    context.previousStimulusTitles,
  );
  const titles = deduped.previousStimulusTitles.slice(0, 16);
  const prompts = deduped.previousPrompts.map((p) => p.slice(0, 180)).slice(0, 20);

  if (titles.length === 0 && prompts.length === 0) {
    return '';
  }

  const lines: string[] = [];
  if (language === 'en') {
    lines.push(
      'STRICT ANTI-REPETITION RULE: The student already answered the following topics and templates across previous attempts. Do NOT repeat, paraphrase, or reuse any of these topics, readings, titles, or questions — and do NOT recycle the same template by merely swapping city, region, country, currency, numbers, or coin/dice:',
    );
    if (titles.length > 0) {
      lines.push('Previous titles/topics to avoid:');
      titles.forEach((t) => lines.push(`- ${t}`));
    }
    if (prompts.length > 0) {
      lines.push('Previous prompts to avoid:');
      prompts.forEach((p) => lines.push(`- ${p}`));
    }
  } else {
    lines.push(
      'REGLA ESTRICTA DE NO REPETICIÓN: El estudiante ya respondió los siguientes temas y plantillas en su historial de pruebas. NO repitas, NO parafrasees y NO reutilices ninguno de estos temas, lecturas, casos, tablas ni preguntas — y NO recicles la misma plantilla cambiando solo la ciudad, región, país, moneda, fechas, cifras o dado/moneda:',
    );
    if (titles.length > 0) {
      lines.push('Títulos o temas previos prohibidos:');
      titles.forEach((t) => lines.push(`- ${t}`));
    }
    if (prompts.length > 0) {
      lines.push('Enunciados previos prohibidos:');
      prompts.forEach((p) => lines.push(`- ${p}`));
    }
  }

  return lines.join('\n');
}
