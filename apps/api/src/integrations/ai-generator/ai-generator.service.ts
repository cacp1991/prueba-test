import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AiQuestionGeneratorPort,
  GeneratedReadingBatch,
  RawPassageInput,
} from './ai-generator.port.js';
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

    const geminiKey = this.configService.get<string>('GEMINI_API_KEY');
    const groqKey = this.configService.get<string>('GROQ_API_KEY');

    const errors: string[] = [];

    if (geminiKey) {
      try {
        const rawJson = await this.callGemini(geminiKey, userPrompt);
        const batch = this.parseAndValidate(rawJson);
        return {
          provider: 'gemini',
          ...mapToImportPayload(passage, batch),
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`Gemini: ${message}`);
        this.logger.warn(`Gemini generation failed, attempting Groq fallback: ${message}`);
      }
    }

    if (groqKey) {
      try {
        const rawJson = await this.callGroq(groqKey, userPrompt);
        const batch = this.parseAndValidate(rawJson);
        return {
          provider: 'groq',
          ...mapToImportPayload(passage, batch),
        };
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

  private async callGemini(apiKey: string, userPrompt: string): Promise<string> {
    const model = this.configService.get<string>('GEMINI_MODEL') ?? 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from Gemini API`);
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Empty response text from Gemini API');
    }
    return text;
  }

  private async callGroq(apiKey: string, userPrompt: string): Promise<string> {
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
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from Groq API`);
    }

    const data = (await response.json()) as GroqResponse;
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Empty response text from Groq API');
    }
    return text;
  }
}
