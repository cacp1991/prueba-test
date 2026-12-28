import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';

// Registro selectivo (tree-shaking) de únicamente los módulos de barras y líneas.
Chart.register(
  BarController,
  LineController,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

export interface ExtractedChartData {
  labels: string[];
  datasets: Array<{ label: string; data: number[] }>;
}

const SUMMARY_ROW_PATTERN = /^(total|subtotal|promedio|media)$/i;
const TOTAL_COLUMN_PATTERN = /^total$/i;

// Paleta sobria alineada con el sistema visual de Saber Pro Simulator.
const SERIES_COLORS = [
  '#2563eb',
  '#0f766e',
  '#d97706',
  '#7c3aed',
  '#dc2626',
];

/**
 * Convierte una celda numérica en formato español/colombiano (`120.000`, `43,2 %`,
 * `$4.800.000`, `−12,5`) a número finito. Retorna `null` si no es interpretable.
 */
function parseTableNumber(raw: string): number | null {
  const normalized = raw.replace(/\u2212/g, '-').trim();
  const match = normalized.match(/-?\d+(?:[.,]\d+)*/);
  if (!match?.[0]) return null;

  const token = match[0];
  const hasComma = token.includes(',');
  const hasDot = token.includes('.');

  let canonical: string;
  if (hasComma && hasDot) {
    canonical =
      token.lastIndexOf(',') > token.lastIndexOf('.')
        ? token.replace(/\./g, '').replace(',', '.')
        : token.replace(/,/g, '');
  } else if (hasComma) {
    const commas = (token.match(/,/g) ?? []).length;
    canonical = commas > 1 ? token.replace(/,/g, '') : token.replace(',', '.');
  } else if (hasDot) {
    const dots = (token.match(/\./g) ?? []).length;
    if (dots > 1 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(token)) {
      canonical = token.replace(/\./g, '');
    } else {
      canonical = token;
    }
  } else {
    canonical = token;
  }

  const parsed = Number(canonical);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Extrae series graficables a partir de una tabla Markdown ya parseada.
 * - Excluye filas de resumen (`Total`, `Subtotal`, `Promedio`, `Media`).
 * - Detecta columnas con al menos 75 % de valores numéricos.
 * - Si hay varias columnas numéricas, excluye la columna `Total` para no distorsionar la escala.
 */
export function extractChartDataFromTable(
  headers: string[],
  rows: string[][],
): ExtractedChartData | null {
  if (headers.length < 2 || rows.length < 2) {
    return null;
  }

  const dataRows = rows.filter((row) => {
    const firstCell = (row[0] ?? '').trim();
    return firstCell.length > 0 && !SUMMARY_ROW_PATTERN.test(firstCell);
  });

  if (dataRows.length < 2) {
    return null;
  }

  const labels = dataRows.map((row) => (row[0] ?? '').trim());
  const numericColIndices: number[] = [];

  for (let colIdx = 1; colIdx < headers.length; colIdx++) {
    let validCount = 0;
    for (const row of dataRows) {
      if (parseTableNumber(row[colIdx] ?? '') !== null) {
        validCount += 1;
      }
    }
    if (validCount / dataRows.length >= 0.75) {
      numericColIndices.push(colIdx);
    }
  }

  if (numericColIndices.length === 0) {
    return null;
  }

  const filteredIndices =
    numericColIndices.length > 1
      ? numericColIndices.filter((idx) => !TOTAL_COLUMN_PATTERN.test((headers[idx] ?? '').trim()))
      : numericColIndices;

  const finalIndices = filteredIndices.length > 0 ? filteredIndices : numericColIndices;
  const datasets = finalIndices.map((colIdx) => ({
    label: (headers[colIdx] ?? '').trim(),
    data: dataRows.map((row) => parseTableNumber(row[colIdx] ?? '') ?? 0),
  }));

  return { labels, datasets };
}

/**
 * Componente visualizador interactivo (barras / líneas) con Chart.js para tablas de
 * estímulo en Razonamiento Cuantitativo y módulos con datos numéricos.
 */
@Component({
  selector: 'app-stimulus-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (chartData(); as data) {
      <section class="chart-card" aria-label="Gráfico de referencia">
        <div class="chart-header">
          <span class="chart-label">VISUALIZACIÓN DE DATOS</span>
          <div class="chart-toggle" role="group" aria-label="Tipo de gráfico">
            <button
              type="button"
              class="toggle-btn"
              [class.active]="chartType() === 'bar'"
              (click)="chartType.set('bar')"
            >
              Barras
            </button>
            <button
              type="button"
              class="toggle-btn"
              [class.active]="chartType() === 'line'"
              (click)="chartType.set('line')"
            >
              Líneas
            </button>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas
            #chartCanvas
            [attr.aria-label]="title() || 'Gráfico generado a partir de la tabla de datos'"
          ></canvas>
        </div>
        <span class="sr-only">
          {{ data.labels.length }} categorías y {{ data.datasets.length }} serie(s) graficadas.
        </span>
      </section>
    }
  `,
  styles: `
    .chart-card {
      margin: 10px 0 18px;
      padding: 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--card, #ffffff);
    }
    .chart-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    .chart-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: var(--muted-foreground);
    }
    .chart-toggle {
      display: inline-flex;
      gap: 4px;
      padding: 2px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--secondary);
    }
    .toggle-btn {
      padding: 4px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted-foreground);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .toggle-btn.active {
      background: var(--primary);
      color: #ffffff;
    }
    .chart-canvas-wrap {
      position: relative;
      height: 220px;
      width: 100%;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }
  `,
})
export class StimulusChartComponent {
  readonly headers = input.required<string[]>();
  readonly rows = input.required<string[][]>();
  readonly title = input<string>('');

  protected readonly chartType = signal<'bar' | 'line'>('bar');
  protected readonly chartData = computed(() =>
    extractChartDataFromTable(this.headers(), this.rows()),
  );

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  private readonly destroyRef = inject(DestroyRef);
  private chartInstance: Chart | null = null;

  constructor() {
    effect(() => {
      const data = this.chartData();
      const type = this.chartType();
      const canvas = this.canvasRef()?.nativeElement;

      if (!data || !canvas) {
        this.destroyChart();
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        // Evita fallos en entornos sin implementación de Canvas 2D (por ejemplo jsdom).
        return;
      }

      this.destroyChart();
      this.chartInstance = new Chart(ctx, {
        type,
        data: {
          labels: data.labels,
          datasets: data.datasets.map((ds, index) => {
            const color = SERIES_COLORS[index % SERIES_COLORS.length]!;
            return {
              label: ds.label,
              data: ds.data,
              backgroundColor: type === 'bar' ? `${color}cc` : `${color}22`,
              borderColor: color,
              borderWidth: type === 'line' ? 2.5 : 1,
              borderRadius: type === 'bar' ? 6 : 0,
              tension: 0.25,
              fill: false,
            };
          }),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: {
              display: data.datasets.length > 1,
              position: 'bottom',
              labels: { boxWidth: 12, font: { size: 11 } },
            },
            tooltip: {
              enabled: true,
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { font: { size: 11 } },
            },
            x: {
              ticks: { font: { size: 11 } },
            },
          },
        },
      });
    });

    this.destroyRef.onDestroy(() => this.destroyChart());
  }

  private destroyChart(): void {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }
  }
}
