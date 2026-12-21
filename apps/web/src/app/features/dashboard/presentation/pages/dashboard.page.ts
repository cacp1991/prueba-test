import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GetExamModulesUseCase } from '../../application/use-cases/get-exam-modules.use-case';
import type {
  ExamModuleCategory,
  ExamModuleSummary,
} from '../../domain/models/exam-module.model';

type FilterOption = 'all' | ExamModuleCategory;

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-container">
      <div class="hero">
        <div>
          <h1>Simulador Saber Pro — 9 Módulos</h1>
          <p>
            Cada nueva prueba genera preguntas, lecturas y orden de opciones aleatorios. Al
            finalizar podrás validar tus respuestas y descargar el reporte en PDF.
          </p>
        </div>
        <a routerLink="/history" class="btn btn-secondary">Ver historial y repetir pruebas</a>
      </div>

      <div class="filters" role="group" aria-label="Filtrar módulos por categoría">
        @for (opt of filterOptions; track opt.value) {
          <button
            type="button"
            class="chip"
            [class.active]="selectedFilter() === opt.value"
            (click)="selectedFilter.set(opt.value)"
          >
            {{ opt.label }}
          </button>
        }
      </div>

      @if (loading()) {
        <div class="card state-box">Cargando los 9 módulos...</div>
      } @else if (error(); as err) {
        <div class="alert alert-error" role="alert">{{ err }}</div>
      } @else {
        <div class="modules-grid">
          @for (mod of filteredModules(); track mod.id) {
            <article class="card module-card">
              <div class="module-head">
                <span class="badge" [class]="'badge badge-' + mod.category">
                  {{ categoryLabel(mod.category) }}
                </span>
                <span class="meta">
                  {{ mod.defaultQuestionCount }} {{ mod.supportsEssay ? 'ensayo' : 'preguntas' }} ·
                  {{ mod.defaultDurationMinutes }} min
                </span>
              </div>

              <h2>{{ mod.name }}</h2>
              <p class="desc">{{ mod.description }}</p>

              <div class="stats-row">
                <div>
                  <span class="stat-label">Intentos</span>
                  <strong>{{ mod.userStats.attemptsCount }}</strong>
                </div>
                <div>
                  <span class="stat-label">Último</span>
                  <strong>
                    {{
                      mod.userStats.lastScore !== null ? mod.userStats.lastScore.toFixed(0) + '%' : '—'
                    }}
                  </strong>
                </div>
                <div>
                  <span class="stat-label">Mejor</span>
                  <strong>
                    {{
                      mod.userStats.bestScore !== null ? mod.userStats.bestScore.toFixed(0) + '%' : '—'
                    }}
                  </strong>
                </div>
              </div>

              <button type="button" class="btn btn-primary full-width" (click)="startModule(mod.slug)">
                Iniciar nueva prueba aleatoria
              </button>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      .hero {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 1.5rem;
        margin-bottom: 1.5rem;
        flex-wrap: wrap;
      }
      .hero h1 {
        margin: 0 0 0.4rem;
        font-size: 1.8rem;
      }
      .hero p {
        margin: 0;
        color: var(--text-muted);
        max-width: 680px;
      }
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 1.5rem;
      }
      .chip {
        padding: 0.45rem 1rem;
        border-radius: 999px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text-muted);
        font-weight: 600;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .chip.active {
        background: var(--primary);
        border-color: var(--primary);
        color: #ffffff;
      }
      .modules-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: 1.25rem;
      }
      .module-card {
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
      }
      .module-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .meta {
        font-size: 0.78rem;
        color: var(--text-muted);
      }
      .module-card h2 {
        margin: 0;
        font-size: 1.15rem;
      }
      .desc {
        margin: 0;
        color: var(--text-muted);
        font-size: 0.9rem;
        flex: 1;
      }
      .stats-row {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        padding: 0.75rem;
        border-radius: var(--radius-sm);
        background: var(--surface-muted);
        text-align: center;
      }
      .stat-label {
        display: block;
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .full-width {
        width: 100%;
      }
      .state-box {
        text-align: center;
        color: var(--text-muted);
      }
    `,
  ],
})
export class DashboardPage implements OnInit {
  private readonly getModulesUseCase = inject(GetExamModulesUseCase);
  private readonly router = inject(Router);

  protected readonly modules = signal<ExamModuleSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly selectedFilter = signal<FilterOption>('all');

  protected readonly filterOptions: Array<{ value: FilterOption; label: string }> = [
    { value: 'all', label: 'Todos (9)' },
    { value: 'generic', label: 'Genéricas' },
    { value: 'specific', label: 'Específicas' },
    { value: 'integral', label: 'Simulacro Integral' },
  ];

  protected readonly filteredModules = computed(() => {
    const filter = this.selectedFilter();
    if (filter === 'all') return this.modules();
    return this.modules().filter((m) => m.category === filter);
  });

  async ngOnInit(): Promise<void> {
    try {
      const list = await this.getModulesUseCase.execute();
      this.modules.set(list);
    } catch {
      this.error.set(
        'No fue posible cargar los módulos. Verifica que el backend NestJS y Supabase estén en ejecución.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected categoryLabel(category: ExamModuleCategory): string {
    if (category === 'generic') return 'Genérica';
    if (category === 'specific') return 'Específica';
    return 'Integral';
  }

  protected startModule(slug: string): void {
    void this.router.navigate(['/exams/start', slug]);
  }
}
