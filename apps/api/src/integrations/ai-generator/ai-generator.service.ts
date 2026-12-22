import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AiQuestionGeneratorPort,
  GeneratedQuantitativeBatch,
  GeneratedReadingBatch,
  RawPassageInput,
} from './ai-generator.port.js';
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
  'Eres un diseñador experto de ítems de Razonamiento Cuantitativo para el examen Saber Pro (ICFES Colombia).',
  'Recibirás una tabla de datos reales y una lista de SEMILLAS con cálculos YA VERIFICADOS en TypeScript.',
  'Tu tarea es redactar enunciados claros, naturales y pedagógicos en español SIN ALTERAR los resultados matemáticos verificados.',
  'Reglas estrictas:',
  '- Conserva EXACTAMENTE el "seedId" y la "competencyName" de cada semilla.',
  '- En preguntas numéricas, la opción marcada con "isCorrect": true DEBE contener exactamente el valor verificado en "expectedAnswerDisplay".',
  '- Ningún distractor puede repetir el valor numérico de la respuesta correcta.',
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

@Injectable()
export class AiGeneratorService implements AiQuestionGeneratorPort {
  private readonly logger = new Logger(AiGeneratorService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const geminiKey = this.configService.get<string>('GEMINI_API_KEY');
    const groqKey = this.configService.get<string>('GROQ_API_KEY');
    return Boolean(geminiKey || groqKey);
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
   * Ejecuta la generación intentando Gemini como proveedor primario y Groq como respaldo,
   * incluyendo respaldo ante JSON malformado o errores de validación Zod.
   */
  private async executeWithProviderFallback<T>(
    systemPrompt: string,
    userPrompt: string,
    parseResult: (rawJson: string, provider: 'gemini' | 'groq') => T,
  ): Promise<T> {
    const geminiKey = this.configService.get<string>('GEMINI_API_KEY');
    const groqKey = this.configService.get<string>('GROQ_API_KEY');
    const errors: string[] = [];

    if (geminiKey) {
      try {
        const rawJson = await this.callGemini(geminiKey, systemPrompt, userPrompt);
        return parseResult(rawJson, 'gemini');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`Gemini: ${message}`);
        this.logger.warn(`Gemini generation failed, attempting Groq fallback: ${message}`);
      }
    }

    if (groqKey) {
      try {
        const rawJson = await this.callGroq(groqKey, systemPrompt, userPrompt);
        return parseResult(rawJson, 'groq');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`Groq: ${message}`);
        this.logger.warn(`Groq generation failed: ${message}`);
      }
    }

    throw new Error(
      errors.length > 0
        ? `No AI provider succeeded (${errors.join(' | ')})`
        : 'No AI provider is configured. Set GEMINI_API_KEY or GROQ_API_KEY.',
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

  private async callGemini(
    apiKey: string,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string> {
    const model = this.configService.get<string>('GEMINI_MODEL') ?? 'gemini-2.0-flash';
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
    const model = this.configService.get<string>('GROQ_MODEL') ?? 'llama-3.3-70b-versatile';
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
