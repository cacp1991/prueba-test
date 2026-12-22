import { createHash } from 'node:crypto';
import type { ImportQuestionDto, ImportStimulusDto } from '@app/shared';
import { Decimal } from 'decimal.js';
import { formatSpanishNumber, roundTo } from '../quantitative-engine/quantitative-math.engine.js';

export interface AonActivity {
  id: string;
  name?: string;
  duration: number;
  predecessors: string[];
}

export interface AonScheduleItem {
  id: string;
  duration: number;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  slack: number;
  isCritical: boolean;
}

export interface AonCpmResult {
  criticalPath: string[];
  totalDuration: number;
  schedule: AonScheduleItem[];
}

export interface VerifiedProjectOption {
  label: 'A' | 'B' | 'C' | 'D';
  contentMarkdown: string;
  isCorrect: boolean;
  explanation: string;
}

export interface VerifiedProjectMathSeed {
  seedId: string;
  competencyName: string;
  difficulty: 'low' | 'medium' | 'high';
  expectedAnswerDisplay: string;
  expectedNumericValue: number | null;
  tolerance: number;
  promptMarkdown: string;
  generalExplanation: string;
  studyTip: string;
  stepByStep: string[];
  options: VerifiedProjectOption[];
  fingerprintSeed: string;
}

export interface ProjectMacroContext {
  sourceCitation: string;
  sourceUrl?: string;
  license: string;
  sourceTag: 'worldbank' | 'datosgov' | 'parametric';
  contextNote: string;
}

export interface SeededProjectBatch {
  stimulus: ImportStimulusDto;
  seeds: VerifiedProjectMathSeed[];
  fallbackQuestions: ImportQuestionDto[];
}

const LABELS = ['A', 'B', 'C', 'D'] as const;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatCopMillions(value: number): string {
  return `$${formatSpanishNumber(value, value % 1 === 0 ? 0 : 2)}M`;
}

/** Calcula el Valor Presente Neto (VAN/VPN) exacto usando Decimal. */
export function calculateNpv(
  initialInvestment: number,
  cashFlows: readonly number[],
  discountRate: number,
): number {
  const onePlusR = new Decimal(1).plus(discountRate);
  let npv = new Decimal(-initialInvestment);

  for (let i = 0; i < cashFlows.length; i++) {
    const cf = new Decimal(cashFlows[i]!);
    npv = npv.plus(cf.div(onePlusR.pow(i + 1)));
  }

  return npv.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

/** Calcula la Tasa Interna de Retorno (TIR) en porcentaje mediante bisección [-50 %, 200 %]. */
export function calculateIrr(
  initialInvestment: number,
  cashFlows: readonly number[],
): number | null {
  if (initialInvestment <= 0 || cashFlows.every((f) => f <= 0)) {
    return null;
  }

  let low = -0.5;
  let high = 2.0;
  const fLow = calculateNpvRaw(initialInvestment, cashFlows, low);
  const fHigh = calculateNpvRaw(initialInvestment, cashFlows, high);
  if (fLow * fHigh > 0) {
    return null;
  }

  for (let iter = 0; iter < 80; iter++) {
    const mid = (low + high) / 2;
    const fMid = calculateNpvRaw(initialInvestment, cashFlows, mid);
    if (Math.abs(fMid) < 1e-7 || (high - low) / 2 < 1e-7) {
      return roundTo(mid * 100, 1);
    }
    if (fLow * fMid <= 0) {
      high = mid;
    } else {
      low = mid;
    }
  }

  return roundTo(((low + high) / 2) * 100, 1);
}

function calculateNpvRaw(
  initialInvestment: number,
  cashFlows: readonly number[],
  discountRate: number,
): number {
  let npv = -initialInvestment;
  for (let i = 0; i < cashFlows.length; i++) {
    npv += cashFlows[i]! / (1 + discountRate) ** (i + 1);
  }
  return npv;
}

/** Calcula el VAN bajo un escenario de sensibilidad en tasa de descuento y/o flujos. */
export function calculateSensitivityNpv(
  initialInvestment: number,
  cashFlows: readonly number[],
  baseRate: number,
  rateDelta: number,
  flowMultiplier: number = 1,
): number {
  const adjustedFlows = cashFlows.map((f) => roundTo(f * flowMultiplier, 2));
  return calculateNpv(initialInvestment, adjustedFlows, baseRate + rateDelta);
}

/** Resuelve una red AON/CPM (pase hacia adelante, pase hacia atrás, holguras y ruta crítica). */
export function solveAonCpm(activities: readonly AonActivity[]): AonCpmResult {
  const byId = new Map(activities.map((a) => [a.id, a]));
  const successors = new Map<string, string[]>();
  for (const act of activities) {
    successors.set(act.id, []);
  }
  for (const act of activities) {
    for (const pred of act.predecessors) {
      if (byId.has(pred)) {
        successors.get(pred)!.push(act.id);
      }
    }
  }

  // Ordenamiento topológico (Kahn)
  const inDegree = new Map<string, number>();
  for (const act of activities) {
    inDegree.set(act.id, act.predecessors.filter((p) => byId.has(p)).length);
  }
  const queue = activities.filter((a) => inDegree.get(a.id) === 0).map((a) => a.id);
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const succ of successors.get(id) ?? []) {
      const next = (inDegree.get(succ) ?? 1) - 1;
      inDegree.set(succ, next);
      if (next === 0) queue.push(succ);
    }
  }

  // Pase hacia adelante (ES, EF)
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const id of topo) {
    const act = byId.get(id)!;
    const start = act.predecessors.reduce((max, p) => Math.max(max, ef.get(p) ?? 0), 0);
    es.set(id, start);
    ef.set(id, start + act.duration);
  }

  const totalDuration = Math.max(0, ...ef.values());

  // Pase hacia atrás (LF, LS)
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (let i = topo.length - 1; i >= 0; i--) {
    const id = topo[i]!;
    const act = byId.get(id)!;
    const succs = successors.get(id) ?? [];
    const finish =
      succs.length === 0 ? totalDuration : Math.min(...succs.map((s) => ls.get(s) ?? totalDuration));
    lf.set(id, finish);
    ls.set(id, finish - act.duration);
  }

  const schedule: AonScheduleItem[] = topo.map((id) => {
    const act = byId.get(id)!;
    const slack = (ls.get(id) ?? 0) - (es.get(id) ?? 0);
    return {
      id,
      duration: act.duration,
      es: es.get(id) ?? 0,
      ef: ef.get(id) ?? 0,
      ls: ls.get(id) ?? 0,
      lf: lf.get(id) ?? 0,
      slack,
      isCritical: slack === 0,
    };
  });

  // Reconstruir una ruta crítica continua desde inicio hasta fin
  const criticalPath: string[] = [];
  const criticalSet = new Set(schedule.filter((s) => s.isCritical).map((s) => s.id));
  let current = schedule.find((s) => s.isCritical && s.es === 0)?.id;
  while (current) {
    criticalPath.push(current);
    const curEf = ef.get(current) ?? 0;
    const next = (successors.get(current) ?? []).find(
      (s) => criticalSet.has(s) && (es.get(s) ?? -1) === curEf,
    );
    current = next;
  }

  return { criticalPath, totalDuration, schedule };
}

/** Genera un diagrama Mermaid.js válido (`flowchart LR`) para una red AON/CPM. */
export function buildAonMermaidDiagram(
  activities: readonly AonActivity[],
  criticalPath: readonly string[],
): string {
  const criticalSet = new Set(criticalPath);
  const lines: string[] = ['flowchart LR'];

  for (const act of activities) {
    const label = `${act.id} (${act.duration} sem)`;
    lines.push(`  ${act.id}["${label}"]`);
  }

  for (const act of activities) {
    for (const pred of act.predecessors) {
      lines.push(`  ${pred} --> ${act.id}`);
    }
  }

  if (criticalSet.size > 0) {
    lines.push(`  classDef crit fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px;`);
    lines.push(`  class ${[...criticalSet].join(',')} crit;`);
  }

  return lines.join('\n');
}

function buildNumericOptions(
  correctValue: number,
  wrongValues: readonly number[],
  formatter: (v: number) => string,
  correctReason: string,
  wrongReasons: readonly string[],
): VerifiedProjectOption[] {
  const uniqueWrong: Array<{ val: number; reason: string }> = [];
  for (let i = 0; i < wrongValues.length; i++) {
    const val = roundTo(wrongValues[i]!, 2);
    if (Math.abs(val - correctValue) < 0.05) continue;
    if (uniqueWrong.some((u) => Math.abs(u.val - val) < 0.05)) continue;
    uniqueWrong.push({
      val,
      reason: wrongReasons[i] ?? 'Corresponde a un error frecuente de planteamiento o cálculo.',
    });
  }

  const fallbacks = [1.15, 0.85, 1.3, 0.7];
  let fbIdx = 0;
  while (uniqueWrong.length < 3) {
    const candidate = roundTo(correctValue === 0 ? (fbIdx + 1) * 10 : correctValue * fallbacks[fbIdx % fallbacks.length]!, 2);
    fbIdx += 1;
    if (Math.abs(candidate - correctValue) < 0.05) continue;
    if (uniqueWrong.some((u) => Math.abs(u.val - candidate) < 0.05)) continue;
    uniqueWrong.push({
      val: candidate,
      reason: 'Resultado inconsistente con la fórmula financiera o de ingeniería aplicada.',
    });
  }

  const pool = [
    { contentMarkdown: formatter(correctValue), isCorrect: true, explanation: correctReason },
    ...uniqueWrong.slice(0, 3).map((w) => ({
      contentMarkdown: formatter(w.val),
      isCorrect: false,
      explanation: w.reason,
    })),
  ].sort(() => Math.random() - 0.5);

  return pool.map((item, idx) => ({
    label: LABELS[idx]!,
    ...item,
  }));
}

export function buildProjectFingerprint(
  sourceTag: string,
  title: string,
  promptMarkdown: string,
  nonce?: string,
): string {
  const hash = createHash('sha256')
    .update(`${sourceTag}|${title}|${promptMarkdown.trim().toLowerCase()}|${nonce ?? ''}`)
    .digest('hex')
    .slice(0, 22);
  return `proj-${sourceTag}-${hash}`;
}

export function mapProjectSeedToImportQuestion(
  stimulusKey: string,
  title: string,
  sourceTag: string,
  seed: VerifiedProjectMathSeed,
): ImportQuestionDto {
  return {
    competencyName: seed.competencyName,
    stimulusKey,
    questionType: 'single_choice',
    difficulty: seed.difficulty,
    promptMarkdown: seed.promptMarkdown,
    generalExplanation: seed.generalExplanation,
    studyTip: seed.studyTip,
    origin: sourceTag === 'parametric' ? 'parametric' : 'public_api',
    fingerprint: buildProjectFingerprint(sourceTag, title, seed.promptMarkdown, seed.fingerprintSeed),
    options: seed.options.map((opt) => ({
      label: opt.label,
      contentMarkdown: opt.contentMarkdown,
      isCorrect: opt.isCorrect,
      explanation: opt.explanation,
    })),
  };
}

/** Construye un caso de Formulación de Proyectos de Ingeniería con red AON/CPM, costos y VPN. */
export function buildEngineeringProjectBatch(): SeededProjectBatch {
  const dA = randomInt(2, 4);
  const dB = randomInt(4, 7);
  const dC = randomInt(2, 4);
  const dD = randomInt(3, 6);
  const dE = randomInt(2, 4);

  const activities: AonActivity[] = [
    { id: 'A', name: 'Diseño preliminar', duration: dA, predecessors: [] },
    { id: 'B', name: 'Adquisición e integración', duration: dB, predecessors: ['A'] },
    { id: 'C', name: 'Obra civil base', duration: dC, predecessors: ['A'] },
    { id: 'D', name: 'Instalación electromecánica', duration: dD, predecessors: ['C'] },
    { id: 'E', name: 'Pruebas y puesta en marcha', duration: dE, predecessors: ['B', 'D'] },
  ];

  const cpm = solveAonCpm(activities);
  const mermaid = buildAonMermaidDiagram(activities, cpm.criticalPath);

  const fixedCostM = randomInt(20, 40);
  const variableCostM = randomInt(3, 6);
  const units = randomInt(10, 18);
  const totalCostM = fixedCostM + variableCostM * units;

  const investment = randomInt(80, 120);
  const annualFlow = randomInt(42, 60);
  const flows = [annualFlow, annualFlow, annualFlow];
  const rate = 0.1;
  const npv = calculateNpv(investment, flows, rate);
  const irr = calculateIrr(investment, flows);
  const nonce = `${dA}-${dB}-${dC}-${dD}-${dE}-${Math.random().toString(36).slice(2, 7)}`;

  const tableLines = [
    '| Actividad | Descripción | Duración (sem) | Predecesoras |',
    '| --- | --- | --- | --- |',
    ...activities.map(
      (a) =>
        `| ${a.id} | ${a.name ?? a.id} | ${a.duration} | ${a.predecessors.length ? a.predecessors.join(', ') : '—'} |`,
    ),
  ];

  const title = 'Planeación AON/CPM y evaluación económica de planta piloto';
  const stimulusKey = `fpi-cpm-${createHash('sha256').update(nonce).digest('hex').slice(0, 12)}`;
  const bodyMarkdown = [
    'Un equipo de ingeniería formula el proyecto de una planta piloto con la siguiente red de actividades (AON/CPM):',
    '',
    ...tableLines,
    '',
    '```mermaid',
    mermaid,
    '```',
    '',
    `Además, la fase operativa estima costos fijos mensuales de ${formatCopMillions(fixedCostM)} y un costo variable de ${formatCopMillions(variableCostM)} por lote (${units} lotes/mes). Para la evaluación financiera se proyecta una inversión inicial de ${formatCopMillions(investment)}, flujos netos anuales constantes de ${formatCopMillions(annualFlow)} durante 3 años y una tasa de descuento del 10 % E.A.`,
  ].join('\n');

  const stimulus: ImportStimulusDto = {
    clientKey: stimulusKey,
    title,
    contentType: 'diagram',
    bodyMarkdown,
    sourceCitation: 'Motor AON/CPM y financiero verificado en TypeScript (Saber Pro Simulator).',
    license: 'CC BY 4.0',
  };

  const sumAll = activities.reduce((acc, a) => acc + a.duration, 0);
  const pathStr = cpm.criticalPath.join('–');
  const altPath = cpm.schedule.find((s) => !s.isCritical)?.slack ?? 0;

  const seeds: VerifiedProjectMathSeed[] = [
    {
      seedId: 'fpi-cpm-duration',
      competencyName: 'Formulación y evaluación metodológica',
      difficulty: 'medium',
      expectedAnswerDisplay: `${cpm.totalDuration} semanas`,
      expectedNumericValue: cpm.totalDuration,
      tolerance: 0.1,
      promptMarkdown:
        'De acuerdo con la red AON/CPM y el diagrama presentado, ¿cuál es la duración mínima total del proyecto (ruta crítica)?',
      generalExplanation: `La ruta crítica es ${pathStr}, con duración total de ${cpm.totalDuration} semanas (${altPath > 0 ? `holgura máxima de ${altPath} semanas en la ruta paralela` : 'ambas rutas son críticas'}).`,
      studyTip: 'En redes CPM la duración mínima del proyecto siempre corresponde al camino más largo.',
      stepByStep: [`Evaluar A-B-E = ${dA + dB + dE} sem`, `Evaluar A-C-D-E = ${dA + dC + dD + dE} sem`, `Tomar el máximo = ${cpm.totalDuration} sem`],
      options: buildNumericOptions(
        cpm.totalDuration,
        [sumAll, Math.max(1, cpm.totalDuration - Math.max(1, altPath)), cpm.totalDuration + 3],
        (v) => `${Math.round(v)} semanas`,
        `Correcta: la ruta crítica (${pathStr}) suma exactamente ${cpm.totalDuration} semanas.`,
        [
          'Suma todas las actividades en serie ignorando el paralelismo entre B y C–D.',
          'Corresponde a la ruta más corta o subestima el cuello de botella del cronograma.',
          'Sobrestima la suma exacta de las duraciones sobre la ruta crítica.',
        ],
      ),
      fingerprintSeed: `${nonce}-cpm`,
    },
    {
      seedId: 'fpi-total-cost',
      competencyName: 'Formulación y evaluación metodológica',
      difficulty: 'low',
      expectedAnswerDisplay: formatCopMillions(totalCostM),
      expectedNumericValue: totalCostM,
      tolerance: 0.2,
      promptMarkdown: `Con costos fijos de ${formatCopMillions(fixedCostM)}/mes y costo variable de ${formatCopMillions(variableCostM)} por lote, ¿cuál es el costo total mensual al producir ${units} lotes?`,
      generalExplanation: `Costo Total = CF + (CVu × Q) = ${fixedCostM} + (${variableCostM} × ${units}) = ${formatCopMillions(totalCostM)}.`,
      studyTip: 'Suma los costos fijos una sola vez; únicamente el costo variable se multiplica por la cantidad.',
      stepByStep: [`CV = ${variableCostM} × ${units} = ${variableCostM * units}M`, `CT = ${fixedCostM} + ${variableCostM * units} = ${totalCostM}M`],
      options: buildNumericOptions(
        totalCostM,
        [variableCostM * units, (fixedCostM + variableCostM) * units, totalCostM + fixedCostM],
        (v) => formatCopMillions(v),
        `Correcta: CF (${fixedCostM}M) + CV (${variableCostM * units}M) = ${formatCopMillions(totalCostM)}.`,
        [
          'Omite los costos fijos mensuales.',
          'Multiplica erróneamente los costos fijos por el número de lotes.',
          'Duplica los costos fijos del periodo.',
        ],
      ),
      fingerprintSeed: `${nonce}-cost`,
    },
    {
      seedId: 'fpi-npv',
      competencyName: 'Formulación y evaluación metodológica',
      difficulty: 'high',
      expectedAnswerDisplay: formatCopMillions(npv),
      expectedNumericValue: npv,
      tolerance: 0.8,
      promptMarkdown: `Con una inversión inicial de ${formatCopMillions(investment)}, flujos netos de ${formatCopMillions(annualFlow)} durante 3 años y tasa del 10 % E.A., ¿cuál es el Valor Presente Neto (VPN) aproximado?`,
      generalExplanation: `VPN = −${investment} + Σ(${annualFlow} / 1,10^t) para t = 1..3 = ${formatCopMillions(npv)}${irr !== null ? ` (TIR ≈ ${formatSpanishNumber(irr, 1)} %)` : ''}.`,
      studyTip: 'Descuenta cada flujo con (1 + r)^t antes de restar la inversión inicial.',
      stepByStep: [
        `Factor de anualidad 3 años al 10 % ≈ 2,4869`,
        `VP flujos ≈ ${formatCopMillions(roundTo(npv + investment, 2))}`,
        `VPN = VP − ${investment}M = ${formatCopMillions(npv)}`,
      ],
      options: buildNumericOptions(
        npv,
        [annualFlow * 3 - investment, npv + 12, npv - 14],
        (v) => formatCopMillions(v),
        `Correcta: al descontar los tres flujos al 10 % E.A. y restar ${formatCopMillions(investment)}, se obtiene ${formatCopMillions(npv)}.`,
        [
          'Suma los flujos nominales sin descontarlos por el valor del dinero en el tiempo.',
          'Subestima el impacto de la tasa de descuento del 10 % E.A.',
          'Descuenta en exceso los flujos futuros del proyecto.',
        ],
      ),
      fingerprintSeed: `${nonce}-npv`,
    },
  ];

  return {
    stimulus,
    seeds,
    fallbackQuestions: seeds.map((s) => mapProjectSeedToImportQuestion(stimulusKey, title, 'parametric', s)),
  };
}

/**
 * Construye un caso de Formulación, Evaluación y Gestión de Proyectos con flujos de caja,
 * VAN/VPN, TIR y análisis de sensibilidad verificados en TypeScript.
 */
export function buildProjectFinanceBatch(macroContext?: ProjectMacroContext): SeededProjectBatch {
  const sourceTag = macroContext?.sourceTag ?? 'parametric';
  const investment = randomInt(100, 180);
  const f1 = roundTo(investment * (0.34 + Math.random() * 0.1), 0);
  const f2 = roundTo(investment * (0.4 + Math.random() * 0.12), 0);
  const f3 = roundTo(investment * (0.45 + Math.random() * 0.15), 0);
  const cashFlows = [f1, f2, f3];
  const baseRatePct = [10, 12, 14][randomInt(0, 2)]!;
  const baseRate = baseRatePct / 100;
  const rateDeltaPct = 4;
  const rateDelta = rateDeltaPct / 100;

  const npvBase = calculateNpv(investment, cashFlows, baseRate);
  const irrPct = calculateIrr(investment, cashFlows) ?? 15.0;
  const npvStressed = calculateSensitivityNpv(investment, cashFlows, baseRate, rateDelta, 0.9);
  const nonce = `${sourceTag}-${investment}-${f1}-${f2}-${f3}-${baseRatePct}-${Math.random().toString(36).slice(2, 7)}`;

  const title = 'Evaluación financiera: flujo de caja, VAN, TIR y sensibilidad';
  const stimulusKey = `fp-fin-${createHash('sha256').update(nonce).digest('hex').slice(0, 12)}`;

  const introLine = macroContext
    ? `Contexto macroeconómico de referencia: ${macroContext.contextNote}`
    : 'Un comité de proyectos evalúa la factibilidad financiera de modernizar una plataforma logística industrial.';

  const bodyMarkdown = [
    introLine,
    '',
    'La tabla resume la inversión inicial y los flujos de caja netos proyectados (en millones de COP):',
    '',
    '| Periodo | Flujo neto (millones COP) | Descripción |',
    '| --- | --- | --- |',
    `| Año 0 | −${formatSpanishNumber(investment, 0)} | Inversión inicial |`,
    `| Año 1 | ${formatSpanishNumber(f1, 0)} | Operación inicial |`,
    `| Año 2 | ${formatSpanishNumber(f2, 0)} | Consolidación |`,
    `| Año 3 | ${formatSpanishNumber(f3, 0)} | Madurez operativa |`,
    '',
    `Tasa de descuento base (WACC/TMAR): ${baseRatePct} % E.A. Escenario de estrés (sensibilidad): la tasa sube +${rateDeltaPct} puntos porcentuales (a ${baseRatePct + rateDeltaPct} % E.A.) y los flujos anuales caen 10 %.`,
  ].join('\n');

  const stimulus: ImportStimulusDto = {
    clientKey: stimulusKey,
    title,
    contentType: 'table',
    bodyMarkdown,
    sourceCitation:
      macroContext?.sourceCitation ??
      'Flujo de caja verificado en TypeScript (Saber Pro Simulator).',
    sourceUrl: macroContext?.sourceUrl,
    license: macroContext?.license ?? 'CC BY 4.0',
  };

  const nominalSum = f1 + f2 + f3 - investment;

  const seeds: VerifiedProjectMathSeed[] = [
    {
      seedId: 'fp-npv-base',
      competencyName: 'Evaluación financiera',
      difficulty: 'medium',
      expectedAnswerDisplay: formatCopMillions(npvBase),
      expectedNumericValue: npvBase,
      tolerance: 0.8,
      promptMarkdown: `Con la tasa de descuento base del ${baseRatePct} % E.A., ¿cuál es el Valor Actual Neto (VAN/VPN) del proyecto?`,
      generalExplanation: `VAN = −${investment} + ${f1}/(1+${baseRate})¹ + ${f2}/(1+${baseRate})² + ${f3}/(1+${baseRate})³ = ${formatCopMillions(npvBase)}.`,
      studyTip: 'Recuerda dividir cada flujo por (1 + r)^t según el año correspondiente.',
      stepByStep: [
        `VP1 = ${formatSpanishNumber(f1 / (1 + baseRate), 2)}M`,
        `VP2 = ${formatSpanishNumber(f2 / (1 + baseRate) ** 2, 2)}M`,
        `VP3 = ${formatSpanishNumber(f3 / (1 + baseRate) ** 3, 2)}M`,
        `VAN = ${formatCopMillions(npvBase)}`,
      ],
      options: buildNumericOptions(
        npvBase,
        [nominalSum, npvBase + 15, npvBase - 18],
        (v) => formatCopMillions(v),
        `Correcta: el valor presente de los flujos menos la inversión inicial es ${formatCopMillions(npvBase)}.`,
        [
          'Suma los flujos nominales sin aplicar descuento financiero.',
          'Subestima el efecto del costo de capital sobre los flujos futuros.',
          'Descuenta en exceso los ingresos proyectados.',
        ],
      ),
      fingerprintSeed: `${nonce}-npv`,
    },
    {
      seedId: 'fp-irr',
      competencyName: 'Evaluación financiera',
      difficulty: 'high',
      expectedAnswerDisplay: `${formatSpanishNumber(irrPct, 1)} %`,
      expectedNumericValue: irrPct,
      tolerance: 0.6,
      promptMarkdown: `¿Cuál es la Tasa Interna de Retorno (TIR) aproximada del flujo de caja presentado?`,
      generalExplanation: `La TIR es la tasa r que hace VAN = 0. Al resolver −${investment} + Σ(F_t / (1+r)^t) = 0 se obtiene TIR ≈ ${formatSpanishNumber(irrPct, 1)} % E.A.`,
      studyTip: `Si el VAN al ${baseRatePct} % es positivo, la TIR necesariamente es mayor que ${baseRatePct} %.`,
      stepByStep: [
        `Plantear VAN(r) = 0`,
        `Evaluar por interpolación/bisección`,
        `TIR ≈ ${formatSpanishNumber(irrPct, 1)} % E.A.`,
      ],
      options: buildNumericOptions(
        irrPct,
        [irrPct - 7.5, irrPct + 8.5, Math.max(1, baseRatePct - 3)],
        (v) => `${formatSpanishNumber(v, 1)} %`,
        `Correcta: a una tasa aproximada de ${formatSpanishNumber(irrPct, 1)} % E.A. el VAN se anula.`,
        [
          'Subestima la rentabilidad porcentual real del proyecto.',
          'Sobrestima la tasa de descuento que iguala el VP de los flujos con la inversión.',
          'Confunde la tasa de descuento con la TIR del proyecto.',
        ],
      ),
      fingerprintSeed: `${nonce}-irr`,
    },
    {
      seedId: 'fp-sensitivity',
      competencyName: 'Gestión y proyección',
      difficulty: 'high',
      expectedAnswerDisplay: formatCopMillions(npvStressed),
      expectedNumericValue: npvStressed,
      tolerance: 0.9,
      promptMarkdown: `Bajo el escenario de estrés (tasa ${baseRatePct + rateDeltaPct} % E.A. y flujos 10 % menores), ¿cuál es el nuevo VAN del proyecto?`,
      generalExplanation: `Al multiplicar cada flujo por 0,90 y descontar al ${baseRatePct + rateDeltaPct} % E.A., el nuevo VAN pasa de ${formatCopMillions(npvBase)} a ${formatCopMillions(npvStressed)}.`,
      studyTip: 'En análisis de sensibilidad debes recalcular el VAN combinando simultáneamente el cambio en tasa y en flujos.',
      stepByStep: [
        `Ajustar flujos al 90 %: ${cashFlows.map((f) => formatSpanishNumber(roundTo(f * 0.9, 1), 1)).join(', ')}`,
        `Descontar a ${baseRatePct + rateDeltaPct} % E.A.`,
        `Nuevo VAN = ${formatCopMillions(npvStressed)}`,
      ],
      options: buildNumericOptions(
        npvStressed,
        [npvBase, calculateSensitivityNpv(investment, cashFlows, baseRate, rateDelta, 1), npvStressed - 20],
        (v) => formatCopMillions(v),
        `Correcta: incorporando la mayor tasa y la caída del 10 % en ingresos, el VAN resulta ${formatCopMillions(npvStressed)}.`,
        [
          'Conserva el VAN del escenario base ignorando el estrés.',
          'Aplica el aumento de tasa, pero omite la reducción del 10 % en los flujos.',
          'Sobreestima el deterioro neto del proyecto.',
        ],
      ),
      fingerprintSeed: `${nonce}-sens`,
    },
  ];

  return {
    stimulus,
    seeds,
    fallbackQuestions: seeds.map((s) => mapProjectSeedToImportQuestion(stimulusKey, title, sourceTag, s)),
  };
}
