import { Injectable } from '@nestjs/common';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import {
  buildDeterministicBatchFromDataset,
  generateParametricTableDataset,
} from '../quantitative-engine/quantitative-math.engine.js';

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function makeFingerprint(prefix: string, seed: string): string {
  const nonce = Math.random().toString(36).slice(2, 8);
  return `param-${prefix}-${seed}-${nonce}`;
}

/**
 * Deterministic, zero-token parametric question generator for quantitative,
 * project-finance, and statistical-reasoning modules.
 */
@Injectable()
export class ParametricQuestionGenerator {
  supports(moduleSlug: string): boolean {
    return (
      moduleSlug === 'razonamiento-cuantitativo' ||
      moduleSlug === 'formulacion-proyectos' ||
      moduleSlug === 'formulacion-proyectos-ingenieria'
    );
  }

  generateForModule(moduleSlug: string, count: number = 2): ImportQuestionDto[] {
    const results: ImportQuestionDto[] = [];
    for (let i = 0; i < count; i++) {
      if (moduleSlug === 'razonamiento-cuantitativo') {
        const slot = i % 3;
        results.push(
          slot === 0
            ? this.buildPercentageChangeQuestion()
            : slot === 1
              ? this.buildWeightedAverageQuestion()
              : this.buildProbabilityIndependenceQuestion(),
        );
      } else if (moduleSlug === 'formulacion-proyectos') {
        results.push(
          i % 2 === 0 ? this.buildBreakEvenQuestion() : this.buildEvmIndicatorQuestion(),
        );
      } else if (moduleSlug === 'formulacion-proyectos-ingenieria') {
        results.push(
          i % 2 === 0 ? this.buildCpmDurationQuestion() : this.buildEngineeringCostStructureQuestion(),
        );
      }
    }
    return results;
  }

  /**
   * Genera un lote completo con estímulos tabulares verificados en TypeScript (para
   * Razonamiento Cuantitativo) y preguntas sueltas paramétricas sin gastar tokens de IA.
   */
  generateBatchForModule(
    moduleSlug: string,
    count: number = 3,
  ): { stimuli: ImportStimulusDto[]; questions: ImportQuestionDto[] } {
    if (moduleSlug !== 'razonamiento-cuantitativo') {
      return {
        stimuli: [],
        questions: this.generateForModule(moduleSlug, count),
      };
    }

    const stimuli: ImportStimulusDto[] = [];
    const questions: ImportQuestionDto[] = [];
    const safeCount = Math.max(0, Math.round(count));

    // Combina tablas verificadas (hasta 3 preguntas por tabla) cuando se solicitan >= 2 ítems.
    while (questions.length < safeCount) {
      const remaining = safeCount - questions.length;
      if (remaining >= 2) {
        const dataset = generateParametricTableDataset();
        const batch = buildDeterministicBatchFromDataset(dataset, Math.min(3, remaining));
        if (batch.questions.length > 0) {
          stimuli.push(batch.stimulus);
          questions.push(...batch.questions);
          continue;
        }
      }
      questions.push(...this.generateForModule(moduleSlug, remaining));
    }

    return { stimuli, questions: questions.slice(0, safeCount) };
  }

  private buildProbabilityIndependenceQuestion(): ImportQuestionDto {
    const scenarios = [
      { label: 'un dado equilibrado', unitProb: '1/6', wrongJoint: '1/216' },
      { label: 'una moneda justa (cara)', unitProb: '1/2', wrongJoint: '1/8' },
    ];
    const scenario = scenarios[randomInt(0, scenarios.length - 1)]!;
    const streak = randomInt(2, 4);

    return {
      competencyName: 'Argumentación cuantitativa',
      questionType: 'single_choice',
      difficulty: 'high',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-prob', `${streak}-${scenario.unitProb}`),
      promptMarkdown: `Al realizar **${streak} lanzamientos** independientes de ${scenario.label}, se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el **siguiente lanzamiento**?`,
      generalExplanation: `En ensayos independientes el resultado pasado no altera la probabilidad del siguiente evento: sigue siendo exactamente ${scenario.unitProb}.`,
      studyTip: 'Evita la falacia del apostador: los eventos aleatorios independientes no tienen memoria.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${scenario.unitProb}, porque cada lanzamiento es un evento independiente.`,
          isCorrect: true,
          explanation: `Correcta: la probabilidad teórica permanece constante en ${scenario.unitProb}.`,
        },
        {
          label: 'B',
          contentMarkdown: `${scenario.wrongJoint}, porque debe multiplicarse por los lanzamientos anteriores.`,
          isCorrect: false,
          explanation: 'Confunde la probabilidad conjunta de toda la secuencia con la del siguiente ensayo.',
        },
        {
          label: 'C',
          contentMarkdown: `Menor que ${scenario.unitProb}, porque ya apareció demasiadas veces seguidas.`,
          isCorrect: false,
          explanation: 'Incurre en la falacia del apostador al suponer compensación en el corto plazo.',
        },
        {
          label: 'D',
          contentMarkdown: `Mayor que ${scenario.unitProb}, porque mantiene una racha favorable.`,
          isCorrect: false,
          explanation: 'La frecuencia observada previamente no modifica un instrumento equilibrado.',
        },
      ],
    };
  }

  private buildPercentageChangeQuestion(): ImportQuestionDto {
    const initial = randomInt(4, 25) * 10;
    const growthPct = [15, 20, 25, 30, 40, 50, 60, 75][randomInt(0, 7)]!;
    const finalVal = Math.round(initial * (1 + growthPct / 100));
    const absDiff = finalVal - initial;
    const wrongBaseFinal = roundTo((absDiff / finalVal) * 100, 1);
    const wrongTotalFactor = roundTo((finalVal / initial) * 100, 0);

    return {
      competencyName: 'Formulación y ejecución',
      questionType: 'single_choice',
      difficulty: 'low',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-pct', `${initial}-${finalVal}`),
      promptMarkdown: `Una biblioteca digital registró **${initial} préstamos** en el primer semestre y **${finalVal} préstamos** en el segundo semestre. ¿Cuál fue el aumento porcentual exacto?`,
      generalExplanation: `La variación porcentual se calcula dividiendo el incremento absoluto (${absDiff}) entre el valor inicial (${initial}): (${finalVal} − ${initial}) / ${initial} × 100 = ${growthPct} %.`,
      studyTip: 'Recuerda siempre dividir el cambio entre el valor inicial, nunca entre el final.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${growthPct} %`,
          isCorrect: true,
          explanation: `Correcta: (${finalVal} − ${initial}) / ${initial} × 100 = ${growthPct} %.`,
        },
        {
          label: 'B',
          contentMarkdown: `${absDiff} %`,
          isCorrect: false,
          explanation: `Confunde la diferencia absoluta (${absDiff}) con una tasa porcentual.`,
        },
        {
          label: 'C',
          contentMarkdown: `${wrongBaseFinal} %`,
          isCorrect: false,
          explanation: `Usa erróneamente el valor final (${finalVal}) como base del porcentaje.`,
        },
        {
          label: 'D',
          contentMarkdown: `${wrongTotalFactor} %`,
          isCorrect: false,
          explanation: `Corresponde a la relación total final/inicial sin restar el 100 % de base.`,
        },
      ],
    };
  }

  private buildWeightedAverageQuestion(): ImportQuestionDto {
    const firstPart = randomInt(20, 60) * 10;
    const secondPart = randomInt(20, 60) * 10;
    const rateA = randomInt(6, 12) * 10;
    const rateB = randomInt(14, 22) * 10;
    const totalUnits = firstPart + secondPart;
    const totalValue = firstPart * rateA + secondPart * rateB;
    const correctAvg = roundTo(totalValue / totalUnits, 1);
    const simpleAvg = roundTo((rateA + rateB) / 2, 1);

    return {
      competencyName: 'Interpretación y representación',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-wavg', `${firstPart}-${secondPart}-${rateA}-${rateB}`),
      promptMarkdown: `Un centro comunitario atendió **${firstPart} consultas** con un tiempo promedio de **${rateA} s** en la mañana y **${secondPart} consultas** con un tiempo promedio de **${rateB} s** en la tarde. ¿Cuál es el tiempo promedio global ponderado?`,
      generalExplanation: `Promedio ponderado = (${firstPart} × ${rateA} + ${secondPart} × ${rateB}) / (${firstPart} + ${secondPart}) = ${totalValue} / ${totalUnits} ≈ ${correctAvg} s.`,
      studyTip: 'Cuando los grupos tienen tamaños distintos, no uses el promedio simple.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${correctAvg} s`,
          isCorrect: true,
          explanation: `Correcta: pondera cada promedio por el número de consultas de su jornada.`,
        },
        {
          label: 'B',
          contentMarkdown: `${simpleAvg} s`,
          isCorrect: false,
          explanation: `Calcula el promedio simple sin tener en cuenta que ambas jornadas tuvieron distinta cantidad de consultas.`,
        },
        {
          label: 'C',
          contentMarkdown: `${roundTo(correctAvg + 15, 1)} s`,
          isCorrect: false,
          explanation: `Sobrestima el peso de la jornada con mayor duración.`,
        },
        {
          label: 'D',
          contentMarkdown: `${roundTo(Math.max(1, correctAvg - 18), 1)} s`,
          isCorrect: false,
          explanation: `Subestima el promedio ponderado real de la muestra combinada.`,
        },
      ],
    };
  }

  private buildBreakEvenQuestion(): ImportQuestionDto {
    const unitPrice = randomInt(4, 12) * 10000;
    const margin = randomInt(1, Math.min(4, Math.floor(unitPrice / 20000))) * 10000;
    const unitVariableCost = unitPrice - margin;
    const targetUnits = randomInt(15, 80) * 10;
    const fixedCosts = margin * targetUnits;
    const wrongByPrice = Math.round(fixedCosts / unitPrice);
    const wrongByVar = Math.round(fixedCosts / unitVariableCost);

    return {
      competencyName: 'Evaluación financiera',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('fp-be', `${fixedCosts}-${unitPrice}-${unitVariableCost}`),
      promptMarkdown: `Un proyecto presenta costos fijos mensuales de **$${fixedCosts.toLocaleString('es-CO')}**, precio de venta unitario de **$${unitPrice.toLocaleString('es-CO')}** y costo variable unitario de **$${unitVariableCost.toLocaleString('es-CO')}**. ¿Cuál es el punto de equilibrio en unidades?`,
      generalExplanation: `Punto de equilibrio = Costos Fijos / (Precio − Costo Variable) = ${fixedCosts.toLocaleString('es-CO')} / ${margin.toLocaleString('es-CO')} = ${targetUnits} unidades.`,
      studyTip: 'El denominador siempre es el margen de contribución unitario.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${targetUnits} unidades`,
          isCorrect: true,
          explanation: `Correcta: cubre exactamente los costos fijos con el margen de contribución de $${margin.toLocaleString('es-CO')} por unidad.`,
        },
        {
          label: 'B',
          contentMarkdown: `${wrongByPrice} unidades`,
          isCorrect: false,
          explanation: `Divide por el precio total sin descontar el costo variable unitario.`,
        },
        {
          label: 'C',
          contentMarkdown: `${wrongByVar} unidades`,
          isCorrect: false,
          explanation: `Divide por el costo variable en lugar del margen de contribución.`,
        },
        {
          label: 'D',
          contentMarkdown: `${targetUnits + 120} unidades`,
          isCorrect: false,
          explanation: `Supera el punto de equilibrio generando utilidad operativa positiva.`,
        },
      ],
    };
  }

  private buildEvmIndicatorQuestion(): ImportQuestionDto {
    const pv = randomInt(40, 90) * 1_000_000;
    const ev = randomInt(30, 100) * 1_000_000;
    const ac = randomInt(35, 105) * 1_000_000;
    const cpi = roundTo(ev / ac, 2);
    const spi = roundTo(ev / pv, 2);

    const isOverBudget = cpi < 1;
    const isBehind = spi < 1;
    const correctText = `${isOverBudget ? 'Sobrecosto' : 'Bajo presupuesto (o en línea)'} y ${isBehind ? 'retraso en cronograma' : 'cronograma adelantado (o en línea)'}.`;

    return {
      competencyName: 'Gestión y proyección',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('fp-evm', `${pv}-${ev}-${ac}`),
      promptMarkdown: `En un corte de seguimiento (EVM), un proyecto registra: Valor Planeado (PV) = **$${(pv / 1_000_000).toFixed(0)}M**, Valor Ganado (EV) = **$${(ev / 1_000_000).toFixed(0)}M** y Costo Real (AC) = **$${(ac / 1_000_000).toFixed(0)}M**. ¿Cuál diagnóstico corresponde?`,
      generalExplanation: `CPI = EV / AC = ${cpi} (${isOverBudget ? '< 1: sobrecosto' : '>= 1: eficiente en costo'}). SPI = EV / PV = ${spi} (${isBehind ? '< 1: retraso' : '>= 1: en tiempo o adelantado'}).`,
      studyTip: 'En EVM, indicadores mayores o iguales a 1 indican desempeño favorable.',
      options: [
        {
          label: 'A',
          contentMarkdown: correctText,
          isCorrect: true,
          explanation: `Correcta: CPI = ${cpi} y SPI = ${spi}.`,
        },
        {
          label: 'B',
          contentMarkdown: `${!isOverBudget ? 'Sobrecosto' : 'Bajo presupuesto (o en línea)'} y ${isBehind ? 'retraso en cronograma' : 'cronograma adelantado (o en línea)'}.`,
          isCorrect: false,
          explanation: `Interpreta en sentido inverso el indicador CPI = ${cpi}.`,
        },
        {
          label: 'C',
          contentMarkdown: `${isOverBudget ? 'Sobrecosto' : 'Bajo presupuesto (o en línea)'} y ${!isBehind ? 'retraso en cronograma' : 'cronograma adelantado (o en línea)'}.`,
          isCorrect: false,
          explanation: `Interpreta en sentido inverso el indicador SPI = ${spi}.`,
        },
        {
          label: 'D',
          contentMarkdown: `${!isOverBudget ? 'Sobrecosto' : 'Bajo presupuesto (o en línea)'} y ${!isBehind ? 'retraso en cronograma' : 'cronograma adelantado (o en línea)'}.`,
          isCorrect: false,
          explanation: `Confunde tanto CPI (${cpi}) como SPI (${spi}).`,
        },
      ],
    };
  }

  private buildCpmDurationQuestion(): ImportQuestionDto {
    const durA = randomInt(2, 5);
    const durB = randomInt(4, 8);
    const durC = randomInt(2, 5);
    const durD = randomInt(3, 6);
    const durE = randomInt(2, 4);
    const path1 = durA + durB + durE;
    const path2 = durA + durC + durD + durE;
    const criticalDuration = Math.max(path1, path2);
    const shorterDuration = Math.min(path1, path2);
    const slack = criticalDuration - shorterDuration;
    const criticalLabel = path1 >= path2 ? 'A–B–E' : 'A–C–D–E';
    const otherLabel = path1 >= path2 ? 'A–C–D–E' : 'A–B–E';
    const sumAll = durA + durB + durC + durD + durE;

    return {
      competencyName: 'Formulación y evaluación metodológica',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('fpi-cpm', `${durA}-${durB}-${durC}-${durD}-${durE}`),
      promptMarkdown: `Un proyecto de ingeniería presenta las siguientes actividades (semanas): **A** (${durA}, sin precedentes), **B** (${durB}, precede A), **C** (${durC}, precede A), **D** (${durD}, precede C) y **E** (${durE}, precede B y D). ¿Cuál es la ruta crítica y su duración total?`,
      generalExplanation: `Ruta A–B–E = ${durA} + ${durB} + ${durE} = ${path1} semanas. Ruta A–C–D–E = ${durA} + ${durC} + ${durD} + ${durE} = ${path2} semanas. La ruta crítica es la de mayor duración: ${criticalLabel} (${criticalDuration} semanas${slack > 0 ? `, holgura de ${slack} semanas en la otra ruta` : ', ambas rutas son críticas'}).`,
      studyTip: 'La ruta crítica siempre corresponde al camino más largo en la red AON/CPM.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${criticalLabel} (${criticalDuration} semanas).`,
          isCorrect: true,
          explanation: `Correcta: ${criticalLabel} es el camino de mayor duración en la red (${criticalDuration} semanas).`,
        },
        {
          label: 'B',
          contentMarkdown: `${otherLabel} (${Math.max(1, shorterDuration === criticalDuration ? shorterDuration - 2 : shorterDuration)} semanas).`,
          isCorrect: false,
          explanation: `Corresponde a una ruta más corta o subestima el camino que determina el plazo mínimo.`,
        },
        {
          label: 'C',
          contentMarkdown: `A–B–C–D–E (${sumAll} semanas).`,
          isCorrect: false,
          explanation: `Suma todas las actividades en serie ignorando que B y C–D se ejecutan en paralelo.`,
        },
        {
          label: 'D',
          contentMarkdown: `${criticalLabel} (${criticalDuration + 3} semanas).`,
          isCorrect: false,
          explanation: `Sobrestima la suma exacta de las duraciones sobre la ruta crítica.`,
        },
      ],
    };
  }

  private buildEngineeringCostStructureQuestion(): ImportQuestionDto {
    const fixedCostM = randomInt(8, 20);
    const variablePerUnit = randomInt(20, 45) * 1000;
    const units = randomInt(200, 600);
    const totalCost = fixedCostM * 1_000_000 + variablePerUnit * units;
    const variableOnly = variablePerUnit * units;
    const unitTotalCost = Math.round(totalCost / units);

    return {
      competencyName: 'Formulación y evaluación metodológica',
      questionType: 'single_choice',
      difficulty: 'low',
      origin: 'parametric',
      fingerprint: makeFingerprint('fpi-cost', `${fixedCostM}-${variablePerUnit}-${units}`),
      promptMarkdown: `Una línea de producción requiere costos fijos mensuales de **$${fixedCostM}.000.000** y un costo variable unitario de **$${variablePerUnit.toLocaleString('es-CO')}**. Si en un mes fabrica **${units} unidades**, ¿cuál es el costo total mensual?`,
      generalExplanation: `Costo Total = Costos Fijos + (Costo Variable Unitario × Cantidad) = $${(fixedCostM * 1_000_000).toLocaleString('es-CO')} + ($${variablePerUnit.toLocaleString('es-CO')} × ${units}) = $${totalCost.toLocaleString('es-CO')}.`,
      studyTip: 'Recuerda sumar los costos fijos una sola vez, no multiplicarlos por el número de unidades.',
      options: [
        {
          label: 'A',
          contentMarkdown: `$${totalCost.toLocaleString('es-CO')}`,
          isCorrect: true,
          explanation: `Correcta: suma los costos fijos mensuales más los costos variables de las ${units} unidades.`,
        },
        {
          label: 'B',
          contentMarkdown: `$${variableOnly.toLocaleString('es-CO')}`,
          isCorrect: false,
          explanation: `Omite los costos fijos mensuales de $${fixedCostM}.000.000.`,
        },
        {
          label: 'C',
          contentMarkdown: `$${unitTotalCost.toLocaleString('es-CO')}`,
          isCorrect: false,
          explanation: `Corresponde al costo medio por unidad, no al costo total del mes.`,
        },
        {
          label: 'D',
          contentMarkdown: `$${(totalCost + fixedCostM * 1_000_000).toLocaleString('es-CO')}`,
          isCorrect: false,
          explanation: `Duplica innecesariamente los costos fijos del periodo.`,
        },
      ],
    };
  }
}
