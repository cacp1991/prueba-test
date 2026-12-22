import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { Decimal } from 'decimal.js';
import {
  buildEngineeringProjectBatch,
  buildProjectFinanceBatch,
} from '../project-engine/project-math.engine.js';
import {
  buildDeterministicBatchFromDataset,
  formatSpanishNumber,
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
    if (moduleSlug === 'razonamiento-cuantitativo') {
      // Baraja las 8 familias solo de ingeniería para no repetir el mismo molde en un lote.
      const builders: Array<() => ImportQuestionDto> = [
        () => this.buildPercentageChangeQuestion(),
        () => this.buildWeightedAverageQuestion(),
        () => this.buildProbabilityIndependenceQuestion(),
        () => this.buildSuccessivePercentageQuestion(),
        () => this.buildCompoundProportionQuestion(),
        () => this.buildCombinatoricsQuestion(),
        () => this.buildOutlierMedianQuestion(),
        () => this.buildUnitEfficiencyComparisonQuestion(),
      ];
      let pool: Array<() => ImportQuestionDto> = [];
      for (let i = 0; i < count; i++) {
        if (pool.length === 0) {
          pool = [...builders].sort(() => Math.random() - 0.5);
        }
        results.push(pool.pop()!());
      }
      return results;
    }

    for (let i = 0; i < count; i++) {
      if (moduleSlug === 'formulacion-proyectos') {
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
   * Genera un lote variado para Razonamiento Cuantitativo combinando tablas de series,
   * tablas de contingencia 2x2 (probabilidad conjunta/condicional) y problemas sueltos de ingeniería.
   */
  generateBatchForModule(
    moduleSlug: string,
    count: number = 3,
  ): { stimuli: ImportStimulusDto[]; questions: ImportQuestionDto[] } {
    if (moduleSlug === 'formulacion-proyectos-ingenieria') {
      const stimuli: ImportStimulusDto[] = [];
      const questions: ImportQuestionDto[] = [];
      const safeCount = Math.max(0, Math.round(count));
      while (questions.length < safeCount) {
        const remaining = safeCount - questions.length;
        if (remaining >= 3) {
          const engBatch = buildEngineeringProjectBatch();
          stimuli.push(engBatch.stimulus);
          questions.push(...engBatch.fallbackQuestions.slice(0, Math.min(3, remaining)));
          continue;
        }
        questions.push(...this.generateForModule(moduleSlug, remaining));
      }
      return { stimuli, questions: questions.slice(0, safeCount) };
    }

    if (moduleSlug === 'formulacion-proyectos') {
      const stimuli: ImportStimulusDto[] = [];
      const questions: ImportQuestionDto[] = [];
      const safeCount = Math.max(0, Math.round(count));
      while (questions.length < safeCount) {
        const remaining = safeCount - questions.length;
        if (remaining >= 3) {
          const finBatch = buildProjectFinanceBatch();
          stimuli.push(finBatch.stimulus);
          questions.push(...finBatch.fallbackQuestions.slice(0, Math.min(3, remaining)));
          continue;
        }
        questions.push(...this.generateForModule(moduleSlug, remaining));
      }
      return { stimuli, questions: questions.slice(0, safeCount) };
    }

    if (moduleSlug !== 'razonamiento-cuantitativo') {
      return {
        stimuli: [],
        questions: this.generateForModule(moduleSlug, count),
      };
    }

    const stimuli: ImportStimulusDto[] = [];
    const questions: ImportQuestionDto[] = [];
    const safeCount = Math.max(0, Math.round(count));
    let toggleTableType = Math.random() < 0.5;

    while (questions.length < safeCount) {
      const remaining = safeCount - questions.length;
      if (remaining >= 3) {
        if (toggleTableType) {
          const dataset = generateParametricTableDataset();
          const batch = buildDeterministicBatchFromDataset(dataset, Math.min(3, remaining), true);
          if (batch.questions.length > 0) {
            stimuli.push(batch.stimulus);
            questions.push(...batch.questions);
            toggleTableType = false;
            continue;
          }
        } else {
          const contingency = this.buildContingencyTableBatch();
          stimuli.push(contingency.stimulus);
          questions.push(...contingency.questions.slice(0, Math.min(3, remaining)));
          toggleTableType = true;
          continue;
        }
      }
      questions.push(...this.generateForModule(moduleSlug, remaining));
    }

    return { stimuli, questions: questions.slice(0, safeCount) };
  }

  /**
   * Construye una tabla de contingencia 2x2 de ingeniería (control de calidad o disponibilidad)
   * con 3 preguntas verificadas: probabilidad conjunta, condicional y falacia de tasa base.
   */
  private buildContingencyTableBatch(): {
    stimulus: ImportStimulusDto;
    questions: ImportQuestionDto[];
  } {
    const contexts = [
      {
        title: 'Control de calidad en dos líneas de ensamble',
        intro: 'Una planta de ingeniería industrial inspeccionó un lote de piezas electrónicas producidas en dos líneas automatizadas.',
        rowHeader: 'Línea',
        colA: 'Aprobadas',
        colB: 'Con defecto',
        name1: 'Línea Norte',
        name2: 'Línea Sur',
      },
      {
        title: 'Verificación de solicitudes en dos clústeres de nube',
        intro: 'Un equipo de ingeniería de software auditó un conjunto de transacciones procesadas por dos clústeres de servidores.',
        rowHeader: 'Clúster',
        colA: 'Exitosas',
        colB: 'Con error',
        name1: 'Clúster Alfa',
        name2: 'Clúster Beta',
      },
    ];
    const ctx = contexts[randomInt(0, contexts.length - 1)]!;

    const ratePct = [5, 8, 10, 12, 15, 20][randomInt(0, 5)]!;
    const total1 = randomInt(2, 5) * 100;
    const total2 = randomInt(1, 4) * 100;
    const safeTotal2 = total2 === total1 ? total2 + 100 : total2;
    const grandTotal = total1 + safeTotal2;

    const def1 = Math.round((total1 * ratePct) / 100);
    const ok1 = total1 - def1;
    const def2 = Math.round((safeTotal2 * ratePct) / 100);
    const ok2 = safeTotal2 - def2;
    const totalOk = ok1 + ok2;
    const totalDef = def1 + def2;

    const bodyMarkdown = [
      ctx.intro,
      '',
      `| ${ctx.rowHeader} | ${ctx.colA} | ${ctx.colB} | Total |`,
      '| --- | --- | --- | --- |',
      `| ${ctx.name1} | ${ok1} | ${def1} | ${total1} |`,
      `| ${ctx.name2} | ${ok2} | ${def2} | ${safeTotal2} |`,
      `| Total | ${totalOk} | ${totalDef} | ${grandTotal} |`,
    ].join('\n');

    const stimHash = createHash('sha256')
      .update(`${ctx.title}-${ok1}-${def1}-${ok2}-${def2}-${Math.random()}`)
      .digest('hex')
      .slice(0, 14);
    const stimulusKey = `rc-cont-${stimHash}`;

    const jointPct = roundTo(new Decimal(ok2).dividedBy(grandTotal).times(100).toNumber(), 1);
    const row2Share = roundTo(new Decimal(safeTotal2).dividedBy(grandTotal).times(100).toNumber(), 1);
    const condOk2 = roundTo(new Decimal(ok2).dividedBy(safeTotal2).times(100).toNumber(), 1);
    const ok1Joint = roundTo(new Decimal(ok1).dividedBy(grandTotal).times(100).toNumber(), 1);

    const condDef1Pct = roundTo(new Decimal(def1).dividedBy(totalDef).times(100).toNumber(), 1);
    const condDef2Pct = roundTo(new Decimal(def2).dividedBy(totalDef).times(100).toNumber(), 1);
    const jointDef1Pct = roundTo(new Decimal(def1).dividedBy(grandTotal).times(100).toNumber(), 1);

    const higherName = total1 > safeTotal2 ? ctx.name1 : ctx.name2;
    const lowerName = total1 > safeTotal2 ? ctx.name2 : ctx.name1;
    const higherDef = total1 > safeTotal2 ? def1 : def2;
    const lowerDef = total1 > safeTotal2 ? def2 : def1;

    const stimulus: ImportStimulusDto = {
      clientKey: stimulusKey,
      title: ctx.title,
      contentType: 'table',
      bodyMarkdown,
      sourceCitation: 'Tabla de contingencia paramétrica verificada en TypeScript — Saber Pro Simulator.',
      license: 'CC BY 4.0',
    };

    const questions: ImportQuestionDto[] = [
      {
        competencyName: 'Interpretación y representación',
        stimulusKey,
        questionType: 'single_choice',
        difficulty: 'low',
        origin: 'parametric',
        fingerprint: makeFingerprint('rc-cont-j', `${stimHash}-j`),
        promptMarkdown: `Si se selecciona un registro al azar de todo el conjunto (${grandTotal}), ¿cuál es la probabilidad de que corresponda a ${ctx.name2} y esté en la categoría "${ctx.colA}"?`,
        generalExplanation: `La probabilidad conjunta divide la celda (${ok2}) entre el total general (${grandTotal}): (${ok2} / ${grandTotal}) × 100 = ${formatSpanishNumber(jointPct, 1)} %.`,
        studyTip: 'En probabilidades conjuntas ("y"), el denominador es siempre el gran total de la tabla.',
        options: [
          { label: 'A', contentMarkdown: `${formatSpanishNumber(jointPct, 1)} %`, isCorrect: true, explanation: `Correcta: ${ok2} / ${grandTotal} = ${formatSpanishNumber(jointPct, 1)} %.` },
          { label: 'B', contentMarkdown: `${formatSpanishNumber(row2Share, 1)} %`, isCorrect: false, explanation: `Corresponde a la probabilidad total de ${ctx.name2} sin filtrar "${ctx.colA}".` },
          { label: 'C', contentMarkdown: `${formatSpanishNumber(condOk2, 1)} %`, isCorrect: false, explanation: `Calcula la probabilidad condicional dentro de ${ctx.name2} (${ok2} / ${safeTotal2}).` },
          { label: 'D', contentMarkdown: `${formatSpanishNumber(ok1Joint, 1)} %`, isCorrect: false, explanation: `Corresponde a la celda de ${ctx.name1} (${ok1} / ${grandTotal}).` },
        ],
      },
      {
        competencyName: 'Formulación y ejecución',
        stimulusKey,
        questionType: 'single_choice',
        difficulty: 'medium',
        origin: 'parametric',
        fingerprint: makeFingerprint('rc-cont-c', `${stimHash}-c`),
        promptMarkdown: `Si se elige al azar un registro y se comprueba que pertenece a la columna "${ctx.colB}", ¿cuál es la probabilidad de que provenga de ${ctx.name1}?`,
        generalExplanation: `Es una probabilidad condicional: se restringe el total a "${ctx.colB}" (${totalDef}). P(${ctx.name1} | ${ctx.colB}) = ${def1} / ${totalDef} = ${formatSpanishNumber(condDef1Pct, 1)} %.`,
        studyTip: 'En probabilidades condicionales ("dado que..."), el denominador es el total de la condición.',
        options: [
          { label: 'A', contentMarkdown: `${formatSpanishNumber(condDef1Pct, 1)} %`, isCorrect: true, explanation: `Correcta: ${def1} / ${totalDef} = ${formatSpanishNumber(condDef1Pct, 1)} %.` },
          { label: 'B', contentMarkdown: `${formatSpanishNumber(jointDef1Pct, 1)} %`, isCorrect: false, explanation: `Usa el total general (${grandTotal}) en lugar de restringirse a "${ctx.colB}".` },
          { label: 'C', contentMarkdown: `${ratePct},0 %`, isCorrect: false, explanation: `Invierte la condición calculando la tasa dentro de ${ctx.name1} (${def1} / ${total1}).` },
          { label: 'D', contentMarkdown: `${formatSpanishNumber(condDef2Pct, 1)} %`, isCorrect: false, explanation: `Corresponde al complemento (${ctx.name2}: ${def2} / ${totalDef}).` },
        ],
      },
      {
        competencyName: 'Argumentación cuantitativa',
        stimulusKey,
        questionType: 'single_choice',
        difficulty: 'high',
        origin: 'parametric',
        fingerprint: makeFingerprint('rc-cont-a', `${stimHash}-a`),
        promptMarkdown: `Un supervisor afirma que ${higherName} presenta peor desempeño que ${lowerName} porque registró ${higherDef} casos en "${ctx.colB}" frente a ${lowerDef} en ${lowerName}. Esta afirmación es:`,
        generalExplanation: `Ambas unidades tienen exactamente la misma tasa relativa: ${def1}/${total1} = ${ratePct} % y ${def2}/${safeTotal2} = ${ratePct} %. Comparar conteos absolutos sin ajustar por volumen lleva a una conclusión errónea.`,
        studyTip: 'Antes de comparar desempeño entre dos grupos de distinto tamaño, convierte siempre los conteos a tasas.',
        options: [
          { label: 'A', contentMarkdown: `Falsa, porque tanto ${ctx.name1} como ${ctx.name2} registran la misma tasa relativa (${ratePct} %).`, isCorrect: true, explanation: `Correcta: ${def1}/${total1} = ${def2}/${safeTotal2} = ${ratePct} %.` },
          { label: 'B', contentMarkdown: `Verdadera, porque ${higherDef} supera en valor absoluto a ${lowerDef}.`, isCorrect: false, explanation: 'Ignora que ambos grupos procesaron volúmenes totales distintos.' },
          { label: 'C', contentMarkdown: `Falsa, porque ${lowerName} en realidad duplica la tasa de "${ctx.colB}".`, isCorrect: false, explanation: `La tasa de ${lowerName} también es exactamente ${ratePct} %.` },
          { label: 'D', contentMarkdown: 'Indeterminable, porque faltan datos de costos unitarios.', isCorrect: false, explanation: 'La tasa relativa solo depende de los conteos de la tabla.' },
        ],
      },
    ];

    return { stimulus, questions };
  }

  /** Descuentos o variaciones porcentuales sucesivas en presupuestos de ingeniería. */
  private buildSuccessivePercentageQuestion(): ImportQuestionDto {
    const base = randomInt(4, 15) * 100;
    const upPct = [10, 15, 20, 25, 30][randomInt(0, 4)]!;
    const downPct = [10, 15, 20, 25][randomInt(0, 3)]!;
    const factor = new Decimal(1)
      .plus(new Decimal(upPct).dividedBy(100))
      .times(new Decimal(1).minus(new Decimal(downPct).dividedBy(100)));
    const netPct = roundTo(factor.minus(1).times(100).toNumber(), 2);
    const finalVal = roundTo(new Decimal(base).times(factor).toNumber(), 1);
    const naiveNet = upPct - downPct;
    const naiveVal = roundTo(new Decimal(base).times(new Decimal(1).plus(new Decimal(naiveNet).dividedBy(100))).toNumber(), 1);
    const wrongAvg = roundTo(new Decimal(base).times(1 + (upPct + downPct) / 200).toNumber(), 1);
    const wrongOrder = roundTo(finalVal + base * 0.05, 1);

    return {
      competencyName: 'Formulación y ejecución',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-succ', `${base}-${upPct}-${downPct}`),
      promptMarkdown: `El costo de un insumo industrial de ${formatSpanishNumber(base, 0)} miles de pesos aumenta primero un ${upPct} % y al trimestre siguiente disminuye un ${downPct} %. ¿Cuál es el costo final?`,
      generalExplanation: `Las variaciones sucesivas se multiplican: ${base} × (1 + ${upPct / 100}) × (1 − ${downPct / 100}) = ${formatSpanishNumber(finalVal, 1)} miles de pesos (variación neta de ${formatSpanishNumber(netPct, 2)} %).`,
      studyTip: 'Nunca sumes ni restes porcentajes sucesivos directamente porque el segundo se aplica sobre una base nueva.',
      options: [
        { label: 'A', contentMarkdown: `${formatSpanishNumber(finalVal, 1)} miles de pesos`, isCorrect: true, explanation: `Correcta: aplica los factores multiplicativos sucesivos (${formatSpanishNumber(netPct, 2)} % neto).` },
        { label: 'B', contentMarkdown: `${formatSpanishNumber(naiveVal, 1)} miles de pesos`, isCorrect: false, explanation: `Resta directamente ${upPct} % − ${downPct} % = ${naiveNet} % ignorando el cambio de base.` },
        { label: 'C', contentMarkdown: `${formatSpanishNumber(wrongAvg, 1)} miles de pesos`, isCorrect: false, explanation: 'Aplica un incremento positivo promedio en lugar de una reducción.' },
        { label: 'D', contentMarkdown: `${formatSpanishNumber(wrongOrder, 1)} miles de pesos`, isCorrect: false, explanation: 'Sobrestima el resultado al no calcular el factor exacto de descuento.' },
      ],
    };
  }

  /** Regla de tres compuesta aplicada a capacidad de servidores o líneas de obra. */
  private buildCompoundProportionQuestion(): ImportQuestionDto {
    const machinesA = randomInt(3, 6);
    const hoursA = randomInt(4, 8);
    const rate = randomInt(10, 20);
    const unitsA = machinesA * hoursA * rate;
    const machinesB = machinesA + randomInt(1, 3);
    const hoursB = randomInt(5, 10);
    const correctUnits = machinesB * hoursB * rate;
    const wrongHoursOnly = machinesA * hoursB * rate;
    const wrongMachinesOnly = machinesB * hoursA * rate;
    const wrongDouble = correctUnits + machinesA * rate;

    return {
      competencyName: 'Formulación y ejecución',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-prop', `${machinesA}-${hoursA}-${rate}-${machinesB}-${hoursB}`),
      promptMarkdown: `Si ${machinesA} máquinas idénticas producen ${unitsA} piezas en ${hoursA} horas de operación continua, ¿cuántas piezas producirán ${machinesB} máquinas en ${hoursB} horas manteniendo el mismo rendimiento?`,
      generalExplanation: `Rendimiento unitario = ${unitsA} / (${machinesA} × ${hoursA}) = ${rate} piezas/(máquina·hora). Producción nueva = ${machinesB} × ${hoursB} × ${rate} = ${correctUnits} piezas.`,
      studyTip: 'En problemas de capacidad, calcula primero la tasa por unidad (máquina y hora) y luego multiplica.',
      options: [
        { label: 'A', contentMarkdown: `${correctUnits} piezas`, isCorrect: true, explanation: `Correcta: ${machinesB} × ${hoursB} × ${rate} = ${correctUnits} piezas.` },
        { label: 'B', contentMarkdown: `${wrongHoursOnly} piezas`, isCorrect: false, explanation: `Ajusta el tiempo a ${hoursB} horas, pero mantiene erróneamente ${machinesA} máquinas.` },
        { label: 'C', contentMarkdown: `${wrongMachinesOnly} piezas`, isCorrect: false, explanation: `Ajusta la cantidad de máquinas a ${machinesB}, pero conserva ${hoursA} horas.` },
        { label: 'D', contentMarkdown: `${wrongDouble} piezas`, isCorrect: false, explanation: 'Suma capacidad extra sin mantener la proporcionalidad directa.' },
      ],
    };
  }

  /** Combinatoria C(n, k) para muestreo y redundancia en ingeniería. */
  private buildCombinatoricsQuestion(): ImportQuestionDto {
    const cases = [
      { n: 6, k: 2, ans: 15, perm: 30, prod: 12, sum: 8 },
      { n: 7, k: 2, ans: 21, perm: 42, prod: 14, sum: 9 },
      { n: 8, k: 2, ans: 28, perm: 56, prod: 16, sum: 10 },
      { n: 6, k: 3, ans: 20, perm: 120, prod: 18, sum: 9 },
      { n: 7, k: 3, ans: 35, perm: 210, prod: 21, sum: 10 },
    ];
    const picked = cases[randomInt(0, cases.length - 1)]!;
    const context = ['sensores de temperatura', 'servidores de respaldo', 'muestras de concreto'][randomInt(0, 2)]!;

    return {
      competencyName: 'Formulación y ejecución',
      questionType: 'single_choice',
      difficulty: 'high',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-comb', `${picked.n}-${picked.k}-${context}`),
      promptMarkdown: `Un laboratorio de ingeniería dispone de ${picked.n} ${context} distintos y debe seleccionar un grupo de ${picked.k} para una prueba simultánea sin importar el orden. ¿Cuántos grupos diferentes se pueden conformar?`,
      generalExplanation: `Como el orden no importa, se usa la combinación C(${picked.n}, ${picked.k}) = ${picked.n}! / (${picked.k}! · (${picked.n} − ${picked.k})!) = ${picked.ans}.`,
      studyTip: 'Pregunta siempre: ¿cambiar el orden produce un grupo distinto? Si no importa, divide por k!.',
      options: [
        { label: 'A', contentMarkdown: `${picked.ans} grupos`, isCorrect: true, explanation: `Correcta: C(${picked.n}, ${picked.k}) = ${picked.ans}.` },
        { label: 'B', contentMarkdown: `${picked.perm} grupos`, isCorrect: false, explanation: `Calcula permutaciones P(${picked.n}, ${picked.k}) contando como distintos grupos con los mismos elementos.` },
        { label: 'C', contentMarkdown: `${picked.prod} grupos`, isCorrect: false, explanation: 'Multiplica n × k en vez de aplicar la fórmula combinatoria.' },
        { label: 'D', contentMarkdown: `${picked.sum} grupos`, isCorrect: false, explanation: 'Suma n + k en lugar de contar subconjuntos posibles.' },
      ],
    };
  }

  /** Argumentación sobre distorsión de la media por picos atípicos en latencia de sistemas. */
  private buildOutlierMedianQuestion(): ImportQuestionDto {
    const baseMs = randomInt(35, 65);
    const countLow = randomInt(8, 12);
    const spikeMs = baseMs * randomInt(9, 14);
    const totalMs = countLow * baseMs + spikeMs;
    const meanMs = roundTo(totalMs / (countLow + 1), 1);

    return {
      competencyName: 'Argumentación cuantitativa',
      questionType: 'single_choice',
      difficulty: 'high',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-out', `${baseMs}-${countLow}-${spikeMs}`),
      promptMarkdown: `Un servicio web registró ${countLow} respuestas consecutivas de ${baseMs} ms y 1 pico aislado de ${spikeMs} ms, por lo que la media subió a ${formatSpanishNumber(meanMs, 1)} ms. ¿Por qué la mediana (${baseMs} ms) representa mejor el comportamiento típico del servicio?`,
      generalExplanation: `La media (${formatSpanishNumber(meanMs, 1)} ms) es muy sensible al valor extremo (${spikeMs} ms), mientras que la mediana (${baseMs} ms) no cambia con un único pico y refleja la experiencia de ${countLow} de ${countLow + 1} solicitudes.`,
      studyTip: 'En latencia de software y métricas de ingeniería, prefiere mediana (p50) o percentiles ante valores atípicos.',
      options: [
        { label: 'A', contentMarkdown: `Porque el pico extremo de ${spikeMs} ms desplaza la media hacia arriba, mientras la mediana refleja a la mayoría de las solicitudes (${countLow} de ${countLow + 1}).`, isCorrect: true, explanation: 'Correcta: la mediana es robusta frente a valores atípicos extremos.' },
        { label: 'B', contentMarkdown: 'Porque la media no puede calcularse cuando existe un valor diferente en la muestra.', isCorrect: false, explanation: 'La media sí puede calcularse, aunque resulta menos representativa ante sesgos extremos.' },
        { label: 'C', contentMarkdown: 'Porque la mediana siempre coincide con el menor valor observado.', isCorrect: false, explanation: 'La mediana corresponde a la posición central, no necesariamente al mínimo.' },
        { label: 'D', contentMarkdown: `Porque el valor atípico de ${spikeMs} ms duplica automáticamente la mediana.`, isCorrect: false, explanation: 'Un solo valor extremo no altera significativamente la mediana.' },
      ],
    };
  }

  /** Comparación de eficiencia energética por unidad producida entre dos plantas. */
  private buildUnitEfficiencyComparisonQuestion(): ImportQuestionDto {
    const unitsA = randomInt(4, 7) * 100;
    const effA = randomInt(5, 8);
    const energyA = unitsA * effA;

    const unitsB = randomInt(2, 3) * 100;
    const effB = effA - randomInt(1, 2);
    const energyB = unitsB * effB;

    return {
      competencyName: 'Interpretación y representación',
      questionType: 'single_choice',
      difficulty: 'medium',
      origin: 'parametric',
      fingerprint: makeFingerprint('rc-eff', `${unitsA}-${effA}-${unitsB}-${effB}`),
      promptMarkdown: `La Planta A consume ${energyA.toLocaleString('es-CO')} kWh para fabricar ${unitsA} motores, mientras la Planta B consume ${energyB.toLocaleString('es-CO')} kWh para fabricar ${unitsB} motores iguales. ¿Cuál planta es más eficiente energéticamente por unidad?`,
      generalExplanation: `Planta A: ${energyA} / ${unitsA} = ${effA} kWh/motor. Planta B: ${energyB} / ${unitsB} = ${effB} kWh/motor. Como ${effB} < ${effA}, la Planta B consume menos energía por cada motor fabricado.`,
      studyTip: 'Normaliza siempre el consumo dividiendo por la cantidad producida antes de comparar eficiencia.',
      options: [
        { label: 'A', contentMarkdown: `La Planta B, porque consume ${effB} kWh por motor frente a ${effA} kWh en la Planta A.`, isCorrect: true, explanation: `Correcta: ${energyB}/${unitsB} = ${effB} kWh/unidad < ${effA} kWh/unidad.` },
        { label: 'B', contentMarkdown: 'La Planta A, porque fabrica más motores en total.', isCorrect: false, explanation: 'Un mayor volumen total no implica menor consumo energético por unidad.' },
        { label: 'C', contentMarkdown: 'Ambas tienen igual eficiencia porque la relación energía/producción es constante.', isCorrect: false, explanation: `Las razones son distintas: ${effA} kWh/motor vs. ${effB} kWh/motor.` },
        { label: 'D', contentMarkdown: `La Planta A, porque su consumo total de ${energyA.toLocaleString('es-CO')} kWh es mayor.`, isCorrect: false, explanation: 'Un mayor consumo por unidad significa menor eficiencia, no mayor.' },
      ],
    };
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
      promptMarkdown: `Al realizar ${streak} lanzamientos independientes de ${scenario.label}, se obtuvo el mismo resultado en todos ellos. ¿Cuál es la probabilidad de repetir ese resultado en el siguiente lanzamiento?`,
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
      promptMarkdown: `Una biblioteca digital registró ${initial} préstamos en el primer semestre y ${finalVal} préstamos en el segundo semestre. ¿Cuál fue el aumento porcentual exacto?`,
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
      promptMarkdown: `Un centro comunitario atendió ${firstPart} consultas con un tiempo promedio de ${rateA} s en la mañana y ${secondPart} consultas con un tiempo promedio de ${rateB} s en la tarde. ¿Cuál es el tiempo promedio global ponderado?`,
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
      promptMarkdown: `Un proyecto presenta costos fijos mensuales de $${fixedCosts.toLocaleString('es-CO')}, precio de venta unitario de $${unitPrice.toLocaleString('es-CO')} y costo variable unitario de $${unitVariableCost.toLocaleString('es-CO')}. ¿Cuál es el punto de equilibrio en unidades?`,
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
      promptMarkdown: `En un corte de seguimiento (EVM), un proyecto registra: Valor Planeado (PV) = $${(pv / 1_000_000).toFixed(0)}M, Valor Ganado (EV) = $${(ev / 1_000_000).toFixed(0)}M y Costo Real (AC) = $${(ac / 1_000_000).toFixed(0)}M. ¿Cuál diagnóstico corresponde?`,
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
      promptMarkdown: `Un proyecto de ingeniería presenta las siguientes actividades (semanas): A (${durA}, sin precedentes), B (${durB}, precede A), C (${durC}, precede A), D (${durD}, precede C) y E (${durE}, precede B y D). ¿Cuál es la ruta crítica y su duración total?`,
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
      promptMarkdown: `Una línea de producción requiere costos fijos mensuales de $${fixedCostM}.000.000 y un costo variable unitario de $${variablePerUnit.toLocaleString('es-CO')}. Si en un mes fabrica ${units} unidades, ¿cuál es el costo total mensual?`,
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
