import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  DownloadHistoryPdfUseCase,
  GetHistoryUseCase,
  RetryHistoryAttemptUseCase,
} from '../../application/use-cases/history.use-cases';
import type { HistoryItem, HistoryPageResult } from '../../domain/models/history.model';

@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-container">
      <div class="header-row">
        <div>
          <h1>Historial de pruebas</h1>
          <p class="subtitle">
            Revisa tus intentos anteriores, descarga el PDF con explicaciones o repite pruebas con
            baja calificación.
          </p>
        </div>
        <a routerLink="/dashboard" class="btn btn-primary">Nueva prueba aleatoria</a>
      </div>

      @if (data(); as d) {
        <div class="kpi-grid">
          <div class="card kpi-card">
            <span class="kpi-label">Pruebas totales</span>
            <strong>{{ d.overview.totalAttempts }}</strong>
          </div>
          <div class="card kpi-card">
            <span class="kpi-label">Completadas</span>
            <strong>{{ d.overview.completedAttempts }}</strong>
          </div>
          <div class="card kpi-card">
            <span class="kpi-label">Promedio general</span>
            <strong>
              {{ d.overview.averageScore !== null ? d.overview.averageScore.toFixed(1) + '%' : '—' }}
            </strong>
          </div>
          <div class="card kpi-card">
            <span class="kpi-label">Mejor módulo</span>
            <strong>{{ d.overview.bestModuleName ?? '—' }}</strong>
            @if (d.overview.bestModuleScore !== null) {
              <small>{{ d.overview.bestModuleScore.toFixed(0) }}%</small>
            }
          </div>
        </div>
      }

      <div class="card filter-bar">
        <div class="form-field inline-field">
          <label for="filter-module">Módulo</label>
          <select id="filter-module" [ngModel]="selectedModule()" (ngModelChange)="onModuleChange($event)">
            <option value="">Todos los módulos</option>
            @for (m of moduleOptions; track m.slug) {
              <option [value]="m.slug">{{ m.name }}</option>
            }
          </select>
        </div>

        <label class="checkbox-label">
          <input type="checkbox" [ngModel]="onlyLowScore()" (ngModelChange)="onLowScoreToggle($event)" />
          Mostrar solo calificación baja (&lt; 60%)
        </label>
      </div>

      @if (loading()) {
        <div class="card state-box">Cargando historial...</div>
      } @else if (error(); as err) {
        <div class="alert alert-error" role="alert">{{ err }}</div>
      } @else if (data()?.items?.length === 0) {
        <div class="card state-box">
          No hay pruebas que coincidan con el filtro seleccionado.
        </div>
      } @else if (data(); as result) {
        <div class="history-list">
          @for (item of result.items; track item.id) {
            <article class="card history-card">
              <div class="history-info">
                <div class="title-row">
                  <h2>{{ item.moduleName }}</h2>
                  <span
                    class="badge"
                    [class]="
                      item.status !== 'completed'
                        ? 'badge-neutral'
                        : item.scorePercentage >= 60
                          ? 'badge-integral'
                          : 'badge-danger'
                    "
                  >
                    {{
                      item.status === 'completed'
                        ? item.scorePercentage.toFixed(0) + '%'
                        : 'En curso'
                    }}
                  </span>
                  @if (item.mode !== 'random') {
                    <span class="badge badge-generic">
                      {{ item.mode === 'retry_incorrect' ? 'Repetición (falladas)' : 'Repetición completa' }}
                    </span>
                  }
                </div>
                <p class="meta">
                  {{ formatDate(item.startedAt) }} ·
                  {{ item.correctCount }}/{{ item.totalQuestions }} correctas ·
                  {{ formatDuration(item.durationSeconds) }}
                </p>
              </div>

              <div class="history-actions">
                <a class="btn btn-secondary" [routerLink]="['/exams/attempt', item.id]">
                  {{ item.status === 'completed' ? 'Ver revisión' : 'Continuar' }}
                </a>

                @if (item.status === 'completed') {
                  <button type="button" class="btn btn-secondary" (click)="downloadPdf(item)">
                    PDF
                  </button>
                  <button type="button" class="btn btn-secondary" (click)="retry(item, 'retry_full')">
                    Repetir todo
                  </button>
                  @if (item.hasIncorrectItems) {
                    <button
                      type="button"
                      class="btn btn-danger"
                      (click)="retry(item, 'retry_incorrect')"
                    >
                      Repetir falladas
                    </button>
                  }
                }
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      .header-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
        margin-bottom: 1.5rem;
      }
      .header-row h1 {
        margin: 0 0 0.25rem;
      }
      .subtitle {
        margin: 0;
        color: var(--text-muted);
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
        gap: 1rem;
        margin-bottom: 1.25rem;
      }
      .kpi-card {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }
      .kpi-label {
        font-size: 0.82rem;
        color: var(--text-muted);
      }
      .kpi-card strong {
        font-size: 1.4rem;
      }
      .filter-bar {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        flex-wrap: wrap;
        margin-bottom: 1.25rem;
      }
      .inline-field {
        margin-bottom: 0;
        min-width: 260px;
      }
      .checkbox-label {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
      }
      .history-list {
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
      }
      .history-card {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: 1.05rem;
      }
      .meta {
        margin: 0.35rem 0 0;
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .history-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .state-box {
        text-align: center;
        color: var(--text-muted);
      }
    `,
  ],
})
export class HistoryPage implements OnInit {
  private readonly getHistoryUseCase = inject(GetHistoryUseCase);
  private readonly retryUseCase = inject(RetryHistoryAttemptUseCase);
  private readonly downloadPdfUseCase = inject(DownloadHistoryPdfUseCase);
  private readonly router = inject(Router);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<HistoryPageResult | null>(null);
  protected readonly selectedModule = signal('');
  protected readonly onlyLowScore = signal(false);

  protected readonly moduleOptions = [
    { slug: 'lectura-critica', name: 'Lectura Crítica' },
    { slug: 'razonamiento-cuantitativo', name: 'Razonamiento Cuantitativo' },
    { slug: 'competencias-ciudadanas', name: 'Competencias Ciudadanas' },
    { slug: 'ingles', name: 'Inglés CEFR A1–B2' },
    { slug: 'comunicacion-escrita', name: 'Comunicación Escrita' },
    { slug: 'diseno-de-software', name: 'Diseño de Software' },
    { slug: 'formulacion-proyectos', name: 'Formulación y Gestión de Proyectos' },
    { slug: 'pensamiento-cientifico', name: 'Pensamiento Científico' },
    { slug: 'simulacro-integral', name: 'Simulacro Integral' },
  ];

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async onModuleChange(slug: string): Promise<void> {
    this.selectedModule.set(slug);
    await this.load();
  }

  protected async onLowScoreToggle(checked: boolean): Promise<void> {
    this.onlyLowScore.set(checked);
    await this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.getHistoryUseCase.execute({
        moduleSlug: this.selectedModule() || undefined,
        maxScore: this.onlyLowScore() ? 59.99 : undefined,
        page: 1,
        pageSize: 20,
      });
      this.data.set(result);
    } catch {
      this.error.set('No se pudo cargar el historial. Verifica que el backend esté activo.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async retry(item: HistoryItem, mode: 'retry_full' | 'retry_incorrect'): Promise<void> {
    const newSession = await this.retryUseCase.execute(item.id, mode);
    await this.router.navigate(['/exams/attempt', newSession.id]);
  }

  protected async downloadPdf(item: HistoryItem): Promise<void> {
    const blob = await this.downloadPdfUseCase.execute(item.id);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `saber-pro-${item.moduleSlug}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  protected formatDuration(seconds: number): string {
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  }
}
