import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SaberIconComponent } from '../../../../shared/ui/saber-icon.component';
import {
  DownloadHistoryPdfUseCase,
  GetHistoryUseCase,
  RetryHistoryAttemptUseCase,
} from '../../application/use-cases/history.use-cases';
import type { HistoryItem, HistoryPageResult } from '../../domain/models/history.model';

@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [FormsModule, RouterLink, SaberIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="main-content">
      <a routerLink="/dashboard" class="back-link">
        <app-saber-icon name="arrow-left" [size]="15" />
        <span>Volver a mis materias</span>
      </a>

      <div class="header-row">
        <div>
          <span class="eyebrow">TU RECORRIDO</span>
          <h1>Historial de pruebas</h1>
          <p class="subtitle">
            Revisa tus intentos anteriores, descarga el PDF con explicaciones o repite preguntas
            para seguir avanzando.
          </p>
        </div>
        <a routerLink="/dashboard" class="btn btn-primary">
          <span>Elegir materia</span>
          <app-saber-icon name="arrow-right" [size]="15" />
        </a>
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
            <span class="kpi-label">Mejor materia</span>
            <strong class="best-name">{{ d.overview.bestModuleName ?? '—' }}</strong>
            @if (d.overview.bestModuleScore !== null) {
              <small>{{ d.overview.bestModuleScore.toFixed(0) }}%</small>
            }
          </div>
        </div>
      }

      <div class="card filter-bar">
        <div class="form-field inline-field">
          <label for="filter-module">Materia</label>
          <select
            id="filter-module"
            [ngModel]="selectedModule()"
            (ngModelChange)="onModuleChange($event)"
          >
            <option value="">Todas las materias (9)</option>
            @for (m of moduleOptions; track m.slug) {
              <option [value]="m.slug">{{ m.name }}</option>
            }
          </select>
        </div>

        <div class="form-field inline-field">
          <label for="filter-status">Estado</label>
          <select
            id="filter-status"
            [ngModel]="selectedStatus()"
            (ngModelChange)="onStatusChange($event)"
          >
            <option value="">Todos los estados</option>
            <option value="completed">Completadas</option>
            <option value="in_progress">Sin terminar (en curso)</option>
            <option value="expired">Expiradas / reiniciadas</option>
          </select>
        </div>

        <label class="checkbox-label">
          <input
            type="checkbox"
            [ngModel]="onlyLowScore()"
            (ngModelChange)="onLowScoreToggle($event)"
          />
          <span>Mostrar solo calificación baja (&lt; 60%)</span>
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
                          ? 'badge-available'
                          : 'badge-danger'
                    "
                  >
                    {{
                      item.status === 'completed'
                        ? item.scorePercentage.toFixed(0) + '%'
                        : item.status === 'in_progress'
                          ? 'Sin terminar'
                          : 'Expirada'
                    }}
                  </span>
                  @if (item.mode !== 'random') {
                    <span class="badge badge-neutral">
                      {{
                        item.mode === 'retry_incorrect'
                          ? 'Repetición (falladas)'
                          : 'Repetición completa'
                      }}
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
                @if (item.status === 'completed') {
                  <a class="btn btn-outline btn-sm" [routerLink]="['/exams/attempt', item.id]">
                    Ver revisión
                  </a>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    (click)="downloadPdf(item)"
                  >
                    <app-saber-icon name="download" [size]="14" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    (click)="retry(item, 'retry_full')"
                  >
                    Repetir todo
                  </button>
                  @if (item.hasIncorrectItems) {
                    <button
                      type="button"
                      class="btn btn-danger btn-sm"
                      (click)="retry(item, 'retry_incorrect')"
                    >
                      Repetir falladas
                    </button>
                  }
                } @else if (item.status === 'in_progress') {
                  <a class="btn btn-primary btn-sm" [routerLink]="['/exams/attempt', item.id]">
                    Continuar
                  </a>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    (click)="retry(item, 'retry_full')"
                  >
                    Reiniciar prueba
                  </button>
                } @else {
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    (click)="retry(item, 'retry_full')"
                  >
                    Repetir todo
                  </button>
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
      .back-link {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 13.5px;
        font-weight: 500;
        color: var(--muted-foreground);
        margin-bottom: 18px;
        text-decoration: none;
      }
      .back-link:hover {
        color: var(--primary);
        text-decoration: none;
      }
      .header-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 24px;
      }
      .header-row h1 {
        margin: 8px 0 6px;
        font-size: clamp(26px, 3vw, 34px);
        font-weight: 700;
        letter-spacing: -0.9px;
      }
      .subtitle {
        margin: 0;
        color: var(--muted-foreground);
        font-size: 14px;
      }
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 16px;
        margin-bottom: 18px;
      }
      .kpi-card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 18px 20px;
      }
      .kpi-label {
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .kpi-card strong {
        font-family: var(--font-display);
        font-size: 24px;
        font-weight: 700;
      }
      .kpi-card .best-name {
        font-size: 16px;
        line-height: 1.3;
      }
      .kpi-card small {
        color: var(--primary);
        font-weight: 600;
      }
      .filter-bar {
        display: flex;
        align-items: center;
        gap: 24px;
        flex-wrap: wrap;
        padding: 18px 22px;
        margin-bottom: 20px;
      }
      .inline-field {
        margin-bottom: 0;
        min-width: 280px;
      }
      .checkbox-label {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13.5px;
        font-weight: 500;
        cursor: pointer;
        margin-top: 18px;
      }
      .history-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .history-card {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        padding: 20px 22px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: 16.5px;
        font-weight: 700;
      }
      .meta {
        margin: 5px 0 0;
        font-size: 13px;
        color: var(--muted-foreground);
      }
      .history-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .state-box {
        text-align: center;
        color: var(--muted-foreground);
      }
      @media (max-width: 640px) {
        .checkbox-label {
          margin-top: 0;
        }
        .inline-field {
          min-width: 100%;
        }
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
  protected readonly selectedStatus = signal<'' | 'completed' | 'in_progress' | 'expired'>('');
  protected readonly onlyLowScore = signal(false);

  protected readonly moduleOptions = [
    { slug: 'lectura-critica', name: 'Lectura Crítica' },
    { slug: 'razonamiento-cuantitativo', name: 'Razonamiento Cuantitativo' },
    { slug: 'competencias-ciudadanas', name: 'Competencias Ciudadanas' },
    { slug: 'comunicacion-escrita', name: 'Comunicación escrita' },
    { slug: 'ingles', name: 'Inglés' },
    { slug: 'diseno-de-software', name: 'Diseño de Software' },
    { slug: 'estudio-proyectual', name: 'Estudio Proyectual' },
    {
      slug: 'formulacion-proyectos-ingenieria',
      name: 'Formulación de Proyectos de Ingeniería',
    },
    {
      slug: 'formulacion-proyectos',
      name: 'Formulación, Evaluación y Gestión de Proyectos',
    },
  ];

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async onModuleChange(slug: string): Promise<void> {
    this.selectedModule.set(slug);
    await this.load();
  }

  protected async onStatusChange(status: '' | 'completed' | 'in_progress' | 'expired'): Promise<void> {
    this.selectedStatus.set(status);
    if (status && status !== 'completed') {
      this.onlyLowScore.set(false);
    }
    await this.load();
  }

  protected async onLowScoreToggle(checked: boolean): Promise<void> {
    this.onlyLowScore.set(checked);
    if (checked) {
      this.selectedStatus.set('completed');
    }
    await this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.getHistoryUseCase.execute({
        moduleSlug: this.selectedModule() || undefined,
        status: this.selectedStatus() || undefined,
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
    this.error.set(null);
    try {
      const newSession = await this.retryUseCase.execute(item.id, mode);
      await this.router.navigate(['/exams/attempt', newSession.id]);
    } catch {
      this.error.set('No se pudo repetir la prueba. Intenta nuevamente en unos segundos.');
    }
  }

  protected async downloadPdf(item: HistoryItem): Promise<void> {
    this.error.set(null);
    try {
      const blob = await this.downloadPdfUseCase.execute(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `saber-plus-${item.moduleSlug}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.error.set('No se pudo descargar el PDF de esta prueba.');
    }
  }

  protected formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  protected formatDuration(seconds: number): string {
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  }
}
