import { Injectable } from '@nestjs/common';
import type { ImportQuestionDto } from '@app/shared';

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
      moduleSlug === 'pensamiento-cientifico'
    );
  }

  generateForModule(moduleSlug: string, count: number = 2): ImportQuestionDto[] {
    const results: ImportQuestionDto[] = [];
    for (let i = 0; i < count; i++) {
      if (moduleSlug === 'razonamiento-cuantitativo') {
        results.push(
          i % 2 === 0 ? this.buildPercentageChangeQuestion() : this.buildWeightedAverageQuestion(),
        );
      } else if (moduleSlug === 'formulacion-proyectos') {
        results.push(
          i % 2 === 0 ? this.buildBreakEvenQuestion() : this.buildEvmIndicatorQuestion(),
        );
      } else if (moduleSlug === 'pensamiento-cientifico') {
        results.push(
          i % 2 === 0 ? this.buildMedianVsMeanQuestion() : this.buildPermutationQuestion(),
        );
      }
    }
    return results;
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

  private buildMedianVsMeanQuestion(): ImportQuestionDto {
    const base = randomInt(2, 5);
    const values = [base, base, base + 1, base + 1, base * 8];
    const sum = values.reduce((acc, v) => acc + v, 0);
    const mean = roundTo(sum / values.length, 1);
    const median = values[2]!;
    const range = values[4]! - values[0]!;

    return {
      competencyName: 'Análisis estadístico',
      questionType: 'single_choice',
      difficulty: 'low',
      origin: 'parametric',
      fingerprint: makeFingerprint('pc-med', values.join('-')),
      promptMarkdown: `Los tiempos de respuesta (en segundos) de cinco solicitudes fueron: **${values.join(', ')}**. ¿Qué medida representa mejor el valor típico sin distorsión por el dato atípico?`,
      generalExplanation: `La media aritmética (${mean} s) se desplaza hacia arriba por el valor extremo (${values[4]} s), mientras la mediana (${median} s) es robusta frente a valores atípicos.`,
      studyTip: 'Con datos fuertemente asimétricos o outliers, prefiere la mediana.',
      options: [
        {
          label: 'A',
          contentMarkdown: `La mediana (${median} s).`,
          isCorrect: true,
          explanation: `Correcta: al ordenar los datos, el valor central (${median} s) no se distorsiona por ${values[4]} s.`,
        },
        {
          label: 'B',
          contentMarkdown: `La media aritmética (${mean} s).`,
          isCorrect: false,
          explanation: `El dato extremo (${values[4]} s) eleva artificialmente el promedio.`,
        },
        {
          label: 'C',
          contentMarkdown: `El rango (${range} s).`,
          isCorrect: false,
          explanation: `El rango mide dispersión total, no tendencia central.`,
        },
        {
          label: 'D',
          contentMarkdown: `El máximo (${values[4]} s).`,
          isCorrect: false,
          explanation: `Es precisamente el valor atípico que distorsiona el análisis.`,
        },
      ],
    };
  }

  private buildPermutationQuestion(): ImportQuestionDto {
    const n = randomInt(4, 6);
    const factorial = (k: number): number => (k <= 1 ? 1 : k * factorial(k - 1));
    const correct = factorial(n);

    return {
      competencyName: 'Modelación y probabilidad',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('pc-perm', `${n}`),
      promptMarkdown: `¿De cuántas formas distintas pueden ordenarse **${n} proyectos diferentes** en una agenda secuencial de presentación sin repetir turnos?`,
      generalExplanation: `Al importar el orden y utilizar todos los elementos sin repetición, se calcula una permutación: ${n}! = ${correct}.`,
      studyTip: 'Si el orden importa usa permutaciones (n!); si no importa usa combinaciones.',
      options: [
        {
          label: 'A',
          contentMarkdown: `${correct} formas`,
          isCorrect: true,
          explanation: `Correcta: ${n}! = ${correct} ordenamientos posibles.`,
        },
        {
          label: 'B',
          contentMarkdown: `${n * n} formas`,
          isCorrect: false,
          explanation: `Corresponde a n², no al factorial sin repetición.`,
        },
        {
          label: 'C',
          contentMarkdown: `${n * (n - 1)} formas`,
          isCorrect: false,
          explanation: `Solo elige los dos primeros turnos, omitiendo el resto.`,
        },
        {
          label: 'D',
          contentMarkdown: `${factorial(n + 1)} formas`,
          isCorrect: false,
          explanation: `Corresponde a (${n + 1})! en lugar de ${n}!.`,
        },
      ],
    };
  }
}
