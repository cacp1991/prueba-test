import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EssayEvaluationDto, ImportStimulusDto } from '@app/shared';
import type {
  AiProviderName,
  AiQuestionGeneratorPort,
  DomainGenerationInput,
  EssayPromptTopicInput,
  GeneratedQuantitativeBatch,
  GeneratedReadingBatch,
  RawPassageInput,
  SoftwareDesignInput,
  VerifiedProjectMathInput,
} from './ai-generator.port.js';
import {
  ARCHITECTURAL_PROJECT_SYSTEM_PROMPT,
  buildEnglishSystemPrompt,
  CITIZENSHIP_SYSTEM_PROMPT,
  ENGINEERING_PROJECT_CONTEXT_SYSTEM_PROMPT,
  ESSAY_PROMPT_SYSTEM_PROMPT,
  ESSAY_RUBRIC_SYSTEM_PROMPT,
  SEEDED_PROJECT_SYSTEM_PROMPT,
  SOFTWARE_DESIGN_SYSTEM_PROMPT,
} from './module-prompts.js';
import {
  CIUDADANAS_COMPETENCIES,
  createChoiceBatchSchema,
  FPI_COMPETENCIES,
  generatedEssayEvaluationSchema,
  generatedEssayPromptSchema,
  generatedSeededProjectBatchSchema,
  generatedSoftwareDesignBatchSchema,
  INGLES_COMPETENCIES,
  mapChoiceQuestionsToImport,
  normalizeEssayEvaluation,
  PROYECTUAL_COMPETENCIES,
  verifyAndMapSeededProjectBatch,
} from './module-question.schema.js';
import {
  buildMarkdownTable,
  type QuantitativeDatasetInput,
  type VerifiedQuantitativeSeed,
} from '../quantitative-engine/quantitative-math.engine.js';
import {
  generatedQuantitativeBatchSchema,
  verifyAndMapQuantitativeBatch,
} from './quantitative-question.schema.js';
import {
  extractJsonObject,
  generatedReadingBatchSchema,
  mapToImportPayload,
} from './reading-question.schema.js';

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

interface GroqResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

const SYSTEM_PROMPT = [
  'Eres un diseñador experto de ítems de Lectura Crítica para el examen Saber Pro (ICFES Colombia).',
  'Recibirás un fragmento real de texto y debes redactar preguntas NUEVAS en español de selección múltiple (A, B, C, D) con una ÚNICA respuesta correcta.',
  'Distribuye las preguntas entre las 3 competencias DCE exactas:',
  '- "Comprensión local" (significado de palabras, expresiones o conectores en contexto)',
  '- "Articulación global" (tesis central, estructura, relación entre párrafos)',
  '- "Reflexión y evaluación" (supuestos, implicaciones, tono, postura del autor, contraargumentos)',
  'Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:',
  '{',
  '  "questions": [',
  '    {',
  '      "competencyName": "Comprensión local" | "Articulación global" | "Reflexión y evaluación",',
  '      "difficulty": "low" | "medium" | "high",',
  '      "promptMarkdown": "Enunciado claro en español...",',
  '      "options": [',
  '        { "label": "A", "contentMarkdown": "...", "isCorrect": true, "explanation": "Por qué es correcta..." },',
  '        { "label": "B", "contentMarkdown": "...", "isCorrect": false, "explanation": "Por qué es distractor..." },',
  '        { "label": "C", "contentMarkdown": "...", "isCorrect": false, "explanation": "Por qué es distractor..." },',
  '        { "label": "D", "contentMarkdown": "...", "isCorrect": false, "explanation": "Por qué es distractor..." }',
  '      ],',
  '      "generalExplanation": "Justificación pedagógica completa basada en el fragmento.",',
  '      "studyTip": "Consejo práctico breve para abordar este tipo de pregunta."',
  '    }',
  '  ]',
  '}',
].join('\n');

const QUANTITATIVE_SYSTEM_PROMPT = [
  'Eres un diseñador experto de ítems de Razonamiento Cuantitativo para estudiantes de pregrado de ingeniería en el examen Saber Pro (ICFES Colombia).',
  'Recibirás una tabla de datos reales (macroeconómicos, energéticos, climáticos o de operación de ingeniería) y una lista de SEMILLAS con cálculos YA VERIFICADOS en TypeScript.',
  'Tu tarea es redactar enunciados claros, rigurosos y con contexto de ingeniería en español SIN ALTERAR los resultados matemáticos verificados.',
  'Reglas estrictas:',
  '- Conserva EXACTAMENTE el "seedId" y la "competencyName" de cada semilla.',
  '- En preguntas numéricas, la opción marcada con "isCorrect": true DEBE contener exactamente el valor verificado en "expectedAnswerDisplay".',
  '- Ningún distractor puede repetir el valor numérico de la respuesta correcta.',
  '- Redacta en texto plano en español SIN asteriscos de negrita Markdown (**) ni etiquetas internas como (Serie #...).',
  '- Explica paso a paso en "generalExplanation" el procedimiento correcto y en cada distractor qué error típico representa.',
  'Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:',
  '{',
  '  "questions": [',
  '    {',
  '      "seedId": "seed-share",',
  '      "competencyName": "Interpretación y representación" | "Formulación y ejecución" | "Argumentación cuantitativa",',
  '      "difficulty": "low" | "medium" | "high",',
  '      "promptMarkdown": "Enunciado claro en español basado en la tabla...",',
  '      "options": [',
  '        { "label": "A", "contentMarkdown": "...", "isCorrect": true, "explanation": "Por qué es correcta..." },',
  '        { "label": "B", "contentMarkdown": "...", "isCorrect": false, "explanation": "Error típico..." },',
  '        { "label": "C", "contentMarkdown": "...", "isCorrect": false, "explanation": "Error típico..." },',
  '        { "label": "D", "contentMarkdown": "...", "isCorrect": false, "explanation": "Error típico..." }',
  '      ],',
  '      "generalExplanation": "Procedimiento paso a paso basado en los datos verificados.",',
  '      "studyTip": "Consejo práctico breve."',
  '    }',
  '  ]',
  '}',
].join('\n');

const VALID_PROVIDERS: readonly AiProviderName[] = ['gemini', 'groq', 'openrouter'];

@Injectable()
export class AiGeneratorService implements AiQuestionGeneratorPort {
  private readonly logger = new Logger(AiGeneratorService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const geminiKey = this.configService.get<string>('GEMINI_API_KEY');
    const groqKey = this.configService.get<string>('GROQ_API_KEY');
    const openRouterKey = this.configService.get<string>('OPENROUTER_API_KEY');
    return Boolean(geminiKey || groqKey || openRouterKey);
  }

  async generateCriticalReadingQuestions(
    passage: RawPassageInput,
    questionCount = 3,
  ): Promise<GeneratedReadingBatch> {
    const count = Math.min(Math.max(Math.round(questionCount), 1), 5);
    const userPrompt = this.buildUserPrompt(passage, count);

    return this.executeWithProviderFallback(SYSTEM_PROMPT, userPrompt, (rawJson, provider) => {
      const batch = this.parseAndValidate(rawJson);
      return {
        provider,
        ...mapToImportPayload(passage, batch),
      };
    });
  }

  /**
   * Enriquece la redacción de preguntas de Razonamiento Cuantitativo usando Gemini/Groq
   * y valida estrictamente cada respuesta numérica contra los cálculos de TypeScript.
   */
  async generateQuantitativeQuestions(
    dataset: QuantitativeDatasetInput,
    verifiedSeeds: VerifiedQuantitativeSeed[],
    questionCount = 3,
  ): Promise<GeneratedQuantitativeBatch> {
    const targetSeeds = verifiedSeeds.slice(0, Math.min(Math.max(Math.round(questionCount), 1), 5));
    const userPrompt = this.buildQuantitativePrompt(dataset, targetSeeds);

    return this.executeWithProviderFallback(
      QUANTITATIVE_SYSTEM_PROMPT,
      userPrompt,
      (rawJson, provider) => {
        const jsonText = extractJsonObject(rawJson);
        const parsed: unknown = JSON.parse(jsonText);
        const validated = generatedQuantitativeBatchSchema.parse(parsed);
        const verified = verifyAndMapQuantitativeBatch(dataset, targetSeeds, validated);
        return {
          provider,
          ...verified,
        };
      },
    );
  }

  /**
   * Genera preguntas específicas por módulo (Competencias Ciudadanas, Estudio Proyectual,
   * Formulación de Proyectos de Ingeniería e Inglés A–C / A–D / A–H) reutilizando el mismo
   * pipeline de proveedores y validación Zod.
   */
  async generateDomainQuestions(input: DomainGenerationInput): Promise<GeneratedReadingBatch> {
    const count = Math.min(Math.max(Math.round(input.questionCount ?? 3), 1), 5);
    const optionCount = input.optionCount ?? 4;
    const allLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
    const allowedLabels = allLabels.slice(0, optionCount) as unknown as readonly [string, ...string[]];

    const competencies =
      input.moduleSlug === 'competencias-ciudadanas'
        ? CIUDADANAS_COMPETENCIES
        : input.moduleSlug === 'estudio-proyectual'
          ? PROYECTUAL_COMPETENCIES
          : input.moduleSlug === 'formulacion-proyectos-ingenieria'
            ? FPI_COMPETENCIES
            : INGLES_COMPETENCIES;

    const systemPrompt =
      input.moduleSlug === 'competencias-ciudadanas'
        ? CITIZENSHIP_SYSTEM_PROMPT
        : input.moduleSlug === 'estudio-proyectual'
          ? ARCHITECTURAL_PROJECT_SYSTEM_PROMPT
          : input.moduleSlug === 'formulacion-proyectos-ingenieria'
            ? ENGINEERING_PROJECT_CONTEXT_SYSTEM_PROMPT
            : buildEnglishSystemPrompt(allowedLabels, input.partLabel ?? `Part 5 (${allowedLabels[0]}-${allowedLabels.at(-1)})`);

    const schema = createChoiceBatchSchema(competencies, allowedLabels, optionCount);
    const userPrompt = [
      input.moduleSlug === 'ingles'
        ? `Generate exactly ${count} English exam questions (${input.partLabel ?? 'reading'}) based on the stimulus below.`
        : `Genera exactamente ${count} preguntas en español basadas EXCLUSIVAMENTE en el siguiente caso/contexto.`,
      `Título: ${input.title}`,
      `Fuente: ${input.sourceCitation}`,
      'Contexto:',
      '"""',
      input.bodyMarkdown,
      '"""',
    ].join('\n');

    const stimulusKey = `${input.sourceTag}-stim-${createHash('sha256')
      .update(`${input.moduleSlug}|${input.title}|${input.bodyMarkdown.slice(0, 120)}`)
      .digest('hex')
      .slice(0, 14)}`;

    const stimulus: ImportStimulusDto = {
      clientKey: stimulusKey,
      title: input.title,
      contentType: input.contentType ?? 'text',
      bodyMarkdown: input.bodyMarkdown,
      mediaMetadata: input.mediaMetadata,
      sourceCitation: input.sourceCitation,
      sourceUrl: input.sourceUrl,
      license: input.license,
    };

    return this.executeWithProviderFallback(systemPrompt, userPrompt, (rawJson, provider) => {
      const jsonText = extractJsonObject(rawJson);
      const parsed: unknown = JSON.parse(jsonText);
      const validated = schema.parse(parsed);
      return {
        provider,
        stimulus,
        questions: mapChoiceQuestionsToImport({
          moduleSlug: input.moduleSlug,
          sourceTag: input.sourceTag,
          stimulusKey,
          stimulusTitle: input.title,
          questionType: input.questionType ?? 'single_choice',
          allowedLabels,
          questions: validated.questions,
        }),
      };
    });
  }

  /**
   * Enriquece casos de proyectos (AON/CPM, costos, VAN/VPN, TIR y sensibilidad) verificando
   * aritméticamente cada respuesta contra las semillas calculadas en TypeScript.
   */
  async generateVerifiedProjectMathQuestions(
    input: VerifiedProjectMathInput,
  ): Promise<GeneratedQuantitativeBatch> {
    const seedSpecs = input.seeds.map((s) => ({
      seedId: s.seedId,
      competencyName: s.competencyName,
      difficulty: s.difficulty,
      expectedAnswerDisplay: s.expectedAnswerDisplay,
      expectedNumericValue: s.expectedNumericValue,
      referencePrompt: s.promptMarkdown,
      stepByStep: s.stepByStep,
      verifiedOptions: s.options.map((o) => ({
        label: o.label,
        contentMarkdown: o.contentMarkdown,
        isCorrect: o.isCorrect,
      })),
    }));

    const userPrompt = [
      `Genera exactamente ${input.seeds.length} preguntas en español basadas en el siguiente caso y semillas verificadas.`,
      `Título: ${input.stimulus.title}`,
      'Estímulo:',
      input.stimulus.bodyMarkdown,
      '',
      'Semillas matemáticas verificadas en TypeScript:',
      JSON.stringify(seedSpecs, null, 2),
    ].join('\n');

    return this.executeWithProviderFallback(
      SEEDED_PROJECT_SYSTEM_PROMPT,
      userPrompt,
      (rawJson, provider) => {
        const jsonText = extractJsonObject(rawJson);
        const parsed: unknown = JSON.parse(jsonText);
        const validated = generatedSeededProjectBatchSchema.parse(parsed);
        return {
          provider,
          ...verifyAndMapSeededProjectBatch(
            input.stimulus,
            input.seeds,
            validated,
            input.sourceTag,
          ),
        };
      },
    );
  }

  /**
   * Genera un diagrama Mermaid.js válido (UML/GoF/SQL) junto con preguntas de Diseño de Software.
   */
  async generateSoftwareDesignQuestions(
    input: SoftwareDesignInput,
  ): Promise<GeneratedReadingBatch> {
    const count = Math.min(Math.max(Math.round(input.questionCount ?? 3), 1), 4);
    const userPrompt = [
      `Genera un diagrama Mermaid.js válido y exactamente ${count} preguntas de Diseño de Software en español.`,
      `Tema: ${input.topicTitle}`,
      `Fuente: ${input.sourceCitation}`,
      'Contexto técnico:',
      '"""',
      input.contextText,
      '"""',
    ].join('\n');

    return this.executeWithProviderFallback(
      SOFTWARE_DESIGN_SYSTEM_PROMPT,
      userPrompt,
      (rawJson, provider) => {
        const jsonText = extractJsonObject(rawJson);
        const parsed: unknown = JSON.parse(jsonText);
        const validated = generatedSoftwareDesignBatchSchema.parse(parsed);
        const cleanMermaid = validated.mermaidDiagram
          .replace(/^```(?:mermaid)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        const stimulusKey = `ds-${input.sourceTag}-${createHash('sha256')
          .update(`${validated.diagramTitle}|${cleanMermaid.slice(0, 120)}`)
          .digest('hex')
          .slice(0, 14)}`;

        const stimulus: ImportStimulusDto = {
          clientKey: stimulusKey,
          title: validated.diagramTitle.trim(),
          contentType: 'diagram',
          bodyMarkdown: `${validated.contextSummary.trim()}\n\n\`\`\`mermaid\n${cleanMermaid}\n\`\`\``,
          sourceCitation: input.sourceCitation,
          sourceUrl: input.sourceUrl,
          license: input.license,
        };

        return {
          provider,
          stimulus,
          questions: mapChoiceQuestionsToImport({
            moduleSlug: 'diseno-de-software',
            sourceTag: input.sourceTag,
            stimulusKey,
            stimulusTitle: stimulus.title,
            questionType: 'single_choice',
            allowedLabels: ['A', 'B', 'C', 'D'],
            questions: validated.questions,
          }),
        };
      },
    );
  }

  /** Primera llamada IA de Comunicación Escrita: genera una pregunta detonante de ensayo. */
  async generateEssayPrompt(topic: EssayPromptTopicInput): Promise<GeneratedReadingBatch> {
    const userPrompt = [
      'Genera una situación detonante y una pregunta para un ensayo argumentativo de Comunicación Escrita.',
      `Tema: ${topic.title}`,
      `Contexto base: ${topic.context}`,
      `Fuente: ${topic.sourceCitation}`,
    ].join('\n');

    return this.executeWithProviderFallback(
      ESSAY_PROMPT_SYSTEM_PROMPT,
      userPrompt,
      (rawJson, provider) => {
        const jsonText = extractJsonObject(rawJson);
        const parsed: unknown = JSON.parse(jsonText);
        const validated = generatedEssayPromptSchema.parse(parsed);
        const stimulusKey = `ce-stim-${createHash('sha256')
          .update(`${validated.title}|${validated.promptMarkdown.slice(0, 80)}`)
          .digest('hex')
          .slice(0, 14)}`;
        const fpHash = createHash('sha256')
          .update(`ce|${validated.title}|${validated.promptMarkdown.trim().toLowerCase()}`)
          .digest('hex')
          .slice(0, 22);

        const stimulus: ImportStimulusDto = {
          clientKey: stimulusKey,
          title: validated.title.trim(),
          contentType: 'prompt',
          bodyMarkdown: validated.contextMarkdown.trim(),
          sourceCitation: topic.sourceCitation,
          sourceUrl: topic.sourceUrl,
          license: topic.license ?? 'CC BY 4.0',
        };

        return {
          provider,
          stimulus,
          questions: [
            {
              competencyName: 'Producción argumentativa',
              stimulusKey,
              questionType: 'essay',
              difficulty: 'medium',
              promptMarkdown: validated.promptMarkdown.trim(),
              generalExplanation:
                'Un ensayo sólido presenta una tesis explícita, al menos dos argumentos desarrollados con ejemplos y una conclusión coherente.',
              studyTip:
                validated.studyTip?.trim() ??
                'Organiza tu texto en tres párrafos claros: introducción, desarrollo y conclusión.',
              origin: 'public_api',
              fingerprint: `debate-${fpHash}`,
              rubricJson: { criteria: validated.rubricCriteria },
              options: [],
            },
          ],
        };
      },
    );
  }

  /** Segunda llamada IA de Comunicación Escrita: califica el ensayo del estudiante con rúbrica ICFES. */
  async evaluateEssayWithRubric(
    essayText: string,
    promptMarkdown: string,
  ): Promise<EssayEvaluationDto> {
    const words = essayText.trim() ? essayText.trim().split(/\s+/).filter(Boolean) : [];
    const paragraphs = essayText.trim()
      ? essayText
          .trim()
          .split(/\n{2,}|\r\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [];

    const userPrompt = [
      'Evalúa el siguiente ensayo argumentativo según la rúbrica Saber Pro:',
      `Consigna: ${promptMarkdown}`,
      'Ensayo del estudiante:',
      '"""',
      essayText.trim(),
      '"""',
    ].join('\n');

    return this.executeWithProviderFallback(ESSAY_RUBRIC_SYSTEM_PROMPT, userPrompt, (rawJson) => {
      const jsonText = extractJsonObject(rawJson);
      const parsed: unknown = JSON.parse(jsonText);
      const validated = generatedEssayEvaluationSchema.parse(parsed);
      return normalizeEssayEvaluation(validated, words.length, paragraphs.length);
    });
  }

  /**
   * Resuelve el orden de intento de proveedores IA según `AI_PROVIDER_ORDER`
   * (por defecto `gemini,groq,openrouter`), añadiendo cualquier proveedor omitido al final.
   */
  private resolveProviderOrder(): AiProviderName[] {
    const rawOrder =
      this.configService.get<string>('AI_PROVIDER_ORDER') ?? 'gemini,groq,openrouter';
    const order: AiProviderName[] = [];

    for (const entry of rawOrder.split(',')) {
      const normalized = entry.trim().toLowerCase() as AiProviderName;
      if (VALID_PROVIDERS.includes(normalized) && !order.includes(normalized)) {
        order.push(normalized);
      }
    }

    for (const fallback of VALID_PROVIDERS) {
      if (!order.includes(fallback)) {
        order.push(fallback);
      }
    }

    return order;
  }

  /**
   * Ejecuta la generación respetando el orden configurable de proveedores IA
   * (Gemini, Groq y OpenRouter), incluyendo respaldo ante JSON malformado o errores Zod.
   */
  private async executeWithProviderFallback<T>(
    systemPrompt: string,
    userPrompt: string,
    parseResult: (rawJson: string, provider: AiProviderName) => T,
  ): Promise<T> {
    const keyByProvider: Record<AiProviderName, string | undefined> = {
      gemini: this.configService.get<string>('GEMINI_API_KEY'),
      groq: this.configService.get<string>('GROQ_API_KEY'),
      openrouter: this.configService.get<string>('OPENROUTER_API_KEY'),
    };
    const labelByProvider: Record<AiProviderName, string> = {
      gemini: 'Gemini',
      groq: 'Groq',
      openrouter: 'OpenRouter',
    };

    const order = this.resolveProviderOrder().filter((provider) => Boolean(keyByProvider[provider]));
    const errors: string[] = [];

    for (let i = 0; i < order.length; i++) {
      const provider = order[i]!;
      const apiKey = keyByProvider[provider]!;
      const nextProvider = order[i + 1];

      try {
        const rawJson =
          provider === 'gemini'
            ? await this.callGemini(apiKey, systemPrompt, userPrompt)
            : provider === 'groq'
              ? await this.callGroq(apiKey, systemPrompt, userPrompt)
              : await this.callOpenRouter(apiKey, systemPrompt, userPrompt);

        const result = parseResult(rawJson, provider);
        this.logger.log(`Generated content successfully using ${labelByProvider[provider]}`);
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${labelByProvider[provider]}: ${message}`);
        if (nextProvider) {
          this.logger.warn(
            `${labelByProvider[provider]} generation failed, attempting ${labelByProvider[nextProvider]} fallback: ${message}`,
          );
        } else {
          this.logger.warn(`${labelByProvider[provider]} generation failed: ${message}`);
        }
      }
    }

    throw new Error(
      errors.length > 0
        ? `No AI provider succeeded (${errors.join(' | ')})`
        : 'No AI provider is configured. Set GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY.',
    );
  }

  private buildQuantitativePrompt(
    dataset: QuantitativeDatasetInput,
    seeds: VerifiedQuantitativeSeed[],
  ): string {
    const tableMarkdown = buildMarkdownTable(dataset);
    const seedSpecs = seeds.map((s) => ({
      seedId: s.seedId,
      competencyName: s.competencyName,
      difficulty: s.difficulty,
      expectedAnswerDisplay: s.expectedAnswerDisplay,
      expectedNumericValue: s.expectedNumericValue,
      referencePrompt: s.promptMarkdown,
      stepByStep: s.stepByStep,
      verifiedOptions: s.options.map((o) => ({
        label: o.label,
        contentMarkdown: o.contentMarkdown,
        isCorrect: o.isCorrect,
      })),
    }));

    return [
      `Genera exactamente ${seeds.length} preguntas de Razonamiento Cuantitativo en español basadas EXCLUSIVAMENTE en la siguiente tabla.`,
      `Título: ${dataset.title}`,
      `Fuente: ${dataset.sourceCitation}`,
      'Tabla:',
      tableMarkdown,
      '',
      'Semillas matemáticas YA VERIFICADAS en TypeScript (respeta sus respuestas exactas y seedId):',
      JSON.stringify(seedSpecs, null, 2),
    ].join('\n');
  }

  private buildUserPrompt(passage: RawPassageInput, count: number): string {
    return [
      `Genera exactamente ${count} preguntas de Lectura Crítica en español basadas EXCLUSIVAMENTE en el siguiente fragmento.`,
      `Si el fragmento está en inglés u otro idioma, mantén las preguntas y explicaciones en español.`,
      `Título: ${passage.title}`,
      `Fuente: ${passage.sourceCitation}`,
      'Fragmento:',
      '"""',
      passage.bodyText,
      '"""',
    ].join('\n');
  }

  private parseAndValidate(rawText: string) {
    const jsonText = extractJsonObject(rawText);
    const parsed: unknown = JSON.parse(jsonText);
    return generatedReadingBatchSchema.parse(parsed);
  }

  private resolveModels(envKey: string, defaultModel: string): string[] {
    const rawModels = this.configService.get<string>(envKey) ?? defaultModel;
    const models: string[] = [];

    for (const entry of rawModels.split(',')) {
      const model = entry.trim();
      if (model && !models.includes(model)) {
        models.push(model);
      }
    }

    return models.length > 0 ? models : [defaultModel];
  }

  private async callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const models = this.resolveModels('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const errors: string[] = [];

    for (let i = 0; i < models.length; i++) {
      const model = models[i]!;
      try {
        const text = await this.callGeminiModel(apiKey, model, systemPrompt, userPrompt);
        this.logger.log(`Gemini responded using model "${model}"`);
        return text;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${model}: ${message}`);
        const nextModel = models[i + 1];
        if (nextModel) {
          this.logger.warn(
            `Gemini model "${model}" failed (${message}), falling back to "${nextModel}"`,
          );
        }
      }
    }

    throw new Error(errors.length === 1 ? errors[0]! : errors.join(' | '));
  }

  private async callGeminiModel(
    apiKey: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const detail = await this.readErrorSnippet(response);
      throw new Error(`HTTP ${response.status} from Gemini API${detail}`);
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Empty response text from Gemini API');
    }
    return text;
  }

  private async callGroq(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const models = this.resolveModels('GROQ_MODEL', 'openai/gpt-oss-120b');
    const errors: string[] = [];

    for (let i = 0; i < models.length; i++) {
      const model = models[i]!;
      try {
        const text = await this.callGroqModel(apiKey, model, systemPrompt, userPrompt);
        this.logger.log(`Groq responded using model "${model}"`);
        return text;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${model}: ${message}`);
        const nextModel = models[i + 1];
        if (nextModel) {
          this.logger.warn(
            `Groq model "${model}" failed (${message}), falling back to "${nextModel}"`,
          );
        }
      }
    }

    throw new Error(errors.length === 1 ? errors[0]! : errors.join(' | '));
  }

  private async callGroqModel(
    apiKey: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const url = 'https://api.groq.com/openai/v1/chat/completions';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const detail = await this.readErrorSnippet(response);
      throw new Error(`HTTP ${response.status} from Groq API${detail}`);
    }

    const data = (await response.json()) as GroqResponse;
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Empty response text from Groq API');
    }
    return text;
  }

  private async callOpenRouter(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const model = this.configService.get<string>('OPENROUTER_MODEL') ?? 'openrouter/free';
    const webOrigin = this.configService.get<string>('WEB_ORIGIN') ?? 'http://localhost:4200';
    const url = 'https://openrouter.ai/api/v1/chat/completions';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': webOrigin,
        'X-Title': 'Saber Pro Simulator',
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const detail = await this.readErrorSnippet(response);
      throw new Error(`HTTP ${response.status} from OpenRouter API${detail}`);
    }

    const data = (await response.json()) as GroqResponse;
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Empty response text from OpenRouter API');
    }
    this.logger.log(`OpenRouter responded using model "${model}"`);
    return text;
  }

  /** Lee y recorta el cuerpo de error del proveedor IA para facilitar el diagnóstico en logs. */
  private async readErrorSnippet(response: Response): Promise<string> {
    try {
      const raw = (await response.text()).replace(/\s+/g, ' ').trim();
      return raw ? `: ${raw.slice(0, 240)}` : '';
    } catch {
      return '';
    }
  }
}
