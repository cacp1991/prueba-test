import { describe, expect, it } from 'vitest';
import { ExamRandomizerService } from './exam-randomizer.service.js';

describe('ExamRandomizerService', () => {
  const service = new ExamRandomizerService();

  it('prioritizes unseen questions and keeps shared stimulus items grouped together', () => {
    const candidates = [
      { id: 'seen-1', stimulusId: null, optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'stim-q1', stimulusId: 'stim-A', optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'stim-q2', stimulusId: 'stim-A', optionIds: ['a', 'b', 'c', 'd'] },
      { id: 'unseen-solo', stimulusId: null, optionIds: ['a', 'b', 'c', 'd'] },
    ];

    const selected = service.selectForAttempt(candidates, 3, new Set(['seen-1']));

    expect(selected).toHaveLength(3);
    expect(selected.map((s) => s.questionId)).not.toContain('seen-1');

    // Stimulus items should be adjacent
    const idx1 = selected.findIndex((s) => s.questionId === 'stim-q1');
    const idx2 = selected.findIndex((s) => s.questionId === 'stim-q2');
    expect(Math.abs(idx1 - idx2)).toBe(1);

    // Every item preserves all 4 option IDs
    for (const item of selected) {
      expect([...item.optionOrder].sort()).toEqual(['a', 'b', 'c', 'd']);
    }
  });

  it('excludes unseen-ID clones matching historical city/country stimuli or prompt templates', () => {
    const historyContext = {
      previousStimulusTitles: ['Velocidad máxima diaria del viento en Cali (12-23 a 12-27)'],
      previousPrompts: [
        'Al realizar 2 lanzamientos independientes de una moneda justa (cara), se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el siguiente lanzamiento?',
      ],
    };

    const candidates = [
      {
        id: 'clone-city',
        stimulusId: 'stim-ctg',
        stimulusTitle: 'Velocidad máxima diaria del viento en Cartagena (12-23 a 12-27)',
        promptMarkdown: 'Analiza la velocidad registrada en Cartagena durante la semana.',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'clone-dice',
        stimulusId: null,
        promptMarkdown:
          'Al realizar 3 lanzamientos independientes de un dado equilibrado, se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el siguiente lanzamiento?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'fresh-1',
        stimulusId: 'stim-fresh',
        stimulusTitle: 'Consumo de memoria en contenedores Kubernetes',
        promptMarkdown: '¿Qué porcentaje de memoria libre permanece en el nodo principal?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'fresh-2',
        stimulusId: null,
        promptMarkdown: 'Un puente peatonal soporta una carga distribuida de 4 kN por metro lineal.',
        optionIds: ['a', 'b', 'c', 'd'],
      },
    ];

    const selected = service.selectForAttempt(candidates, 2, new Set(), historyContext);
    expect(selected.map((s) => s.questionId).sort()).toEqual(['fresh-1', 'fresh-2']);
  });

  it('prevents duplicate stimulus families inside the same exam while keeping distinct questions on one stimulus', () => {
    const candidates = [
      {
        id: 'wind-cali',
        stimulusId: 's-cali',
        stimulusTitle: 'Velocidad máxima diaria del viento en Cali (12-23 a 12-27)',
        promptMarkdown: '¿Cuál fue el día de mayor velocidad eólica en Cali?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'wind-bogota',
        stimulusId: 's-bog',
        stimulusTitle: 'Velocidad máxima diaria del viento en Bogotá (12-23 a 12-27)',
        promptMarkdown: '¿Cuál fue el rango térmico y eólico observado en Bogotá?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'same-stim-1',
        stimulusId: 's-cloud',
        stimulusTitle: 'Latencia de API REST en microservicios',
        promptMarkdown: '¿Cuál endpoint exhibió la mayor desviación estándar?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'same-stim-2',
        stimulusId: 's-cloud',
        stimulusTitle: 'Latencia de API REST en microservicios',
        promptMarkdown: '¿Qué decisión arquitectónica reduciría los tiempos de espera en cola?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
    ];

    const selected = service.selectForAttempt(candidates, 3, new Set());
    const ids = selected.map((s) => s.questionId);
    expect(ids).toContain('same-stim-1');
    expect(ids).toContain('same-stim-2');
    const windCount = ids.filter((id) => id === 'wind-cali' || id === 'wind-bogota').length;
    expect(windCount).toBe(1);
  });

  it('never re-includes already-seen questions from a partially-seen stimulus group', () => {
    const candidates = [
      {
        id: 'seen-part',
        stimulusId: 'stim-shared',
        stimulusTitle: 'Caso de eficiencia solar',
        promptMarkdown: 'Pregunta ya vista en intento previo.',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'unseen-part',
        stimulusId: 'stim-shared',
        stimulusTitle: 'Caso de eficiencia solar',
        promptMarkdown: 'Pregunta nueva sobre la misma lectura.',
        optionIds: ['a', 'b', 'c', 'd'],
      },
      {
        id: 'fresh-other',
        stimulusId: null,
        promptMarkdown: '¿Cuál es el caudal óptimo de la válvula de control hidráulico?',
        optionIds: ['a', 'b', 'c', 'd'],
      },
    ];

    const selected = service.selectForAttempt(candidates, 2, new Set(['seen-part']));
    expect(selected.map((s) => s.questionId).sort()).toEqual(['fresh-other', 'unseen-part']);
  });
});
