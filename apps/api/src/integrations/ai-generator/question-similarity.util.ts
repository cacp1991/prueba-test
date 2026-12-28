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

function normalizeRawText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

/** Verifica si un título de lectura/tabla/caso repite alguno del último intento. */
export function isTitleRepeated(title: string, previousTitles: readonly string[]): boolean {
  const normalizedTitle = normalizeRawText(title);
  if (!normalizedTitle || previousTitles.length === 0) return false;

  for (const prev of previousTitles) {
    const normalizedPrev = normalizeRawText(prev);
    if (!normalizedPrev) continue;
    if (normalizedTitle === normalizedPrev) return true;
    if (computeTokenOverlap(title, prev) >= 0.65) return true;
  }
  return false;
}

/**
 * Determina si una pregunta recién generada es demasiado similar a las del último intento
 * (por coincidencia de título de estímulo o solapamiento temático >= 0.45 en el enunciado).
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

  for (const prevPrompt of context.previousPrompts) {
    if (!prevPrompt.trim()) continue;
    if (normalizeRawText(promptMarkdown) === normalizeRawText(prevPrompt)) {
      return true;
    }
    if (computeTokenOverlap(promptMarkdown, prevPrompt) >= 0.45) {
      return true;
    }
  }

  return false;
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

  const titles = context.previousStimulusTitles
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 6);
  const prompts = context.previousPrompts
    .map((p) => p.replace(/\s+/g, ' ').trim().slice(0, 180))
    .filter(Boolean)
    .slice(0, 12);

  if (titles.length === 0 && prompts.length === 0) {
    return '';
  }

  const lines: string[] = [];
  if (language === 'en') {
    lines.push(
      'STRICT ANTI-REPETITION RULE: The student just answered the following items in their previous attempt. Do NOT repeat, paraphrase, or reuse any of these topics, readings, titles, or questions:',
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
      'REGLA ESTRICTA DE NO REPETICIÓN: El estudiante acaba de responder los siguientes ítems en su último intento. NO repitas, NO parafrasees y NO reutilices ninguno de estos temas, lecturas, casos, tablas ni preguntas:',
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
