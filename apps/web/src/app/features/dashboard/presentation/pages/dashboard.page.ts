import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { NavigationUiService } from '../../../../core/layout/navigation-ui.service';
import { SaberIconComponent } from '../../../../shared/ui/saber-icon.component';
import { GetExamModulesUseCase } from '../../application/use-cases/get-exam-modules.use-case';
import { GetRecentHistoryUseCase } from '../../application/use-cases/get-recent-history.use-case';
import type {
  ExamModuleSummary,
  RecentAttemptItem,
  RecentHistorySummary,
} from '../../domain/models/exam-module.model';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [RouterLink, SaberIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="main-content">
      <!-- 1. Hero -->
      <div class="welcome">
        <div class="welcome-copy">
          <span class="eyebrow">
            <span class="eyebrow-dot" aria-hidden="true"></span>
            TU FUTURO SE CONSTRUYE HOY
          </span>

          <h1>
            La práctica de hoy.<br />
            La confianza de
            <span class="accent-word">
              mañana.
              <svg class="underline-arc" viewBox="0 0 180 14" fill="none" aria-hidden="true">
                <path
                  d="M3 10.5C48 3 128 2 177 8.5"
                  stroke="currentColor"
                  stroke-width="4"
                  stroke-linecap="round"
                />
              </svg>
            </span>
          </h1>

          <p class="lead">
            Prepárate para Saber Pro, una pregunta a la vez.<br />
            Aprende de tus respuestas y descubre de lo que eres capaz.
          </p>

          <button type="button" class="btn btn-primary welcome-cta" (click)="scrollToCatalog()">
            <span>Empezar a practicar</span>
            <app-saber-icon name="arrow-right" [size]="17" />
          </button>

          <div class="micro-note">
            <app-saber-icon name="check-circle" [size]="15" />
            <span>A tu ritmo. Con un propósito.</span>
          </div>
        </div>

        <div class="welcome-visual" aria-hidden="true">
          <div class="hero-halo"></div>
          <span class="float-sparkle">
            <app-saber-icon name="sparkles" [size]="24" [strokeWidth]="1.7" />
          </span>
          <span class="float-plus">+</span>

          <div class="notebook-card">
            <div class="notebook-eyebrow">
              <app-saber-icon name="book-open" [size]="14" />
              <span>UN PASO A LA VEZ</span>
            </div>
            <div class="notebook-title">
              Tu próxima<br />
              mejor versión.
            </div>
            <div class="notebook-lines">
              <span class="line full"></span>
              <span class="line med"></span>
              <span class="line short"></span>
            </div>
            <div class="notebook-footer">Aprende. Practica. Avanza.</div>
          </div>

          <div class="floating-badge">
            <span class="floating-check">
              <app-saber-icon name="check" [size]="14" [strokeWidth]="2.5" />
            </span>
            <div>
              <span class="fb-small">Pequeños pasos.</span>
              <strong class="fb-strong">Grandes logros.</strong>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Progress Summary Strip -->
      <div class="stats-row" aria-label="Resumen de progreso">
        <div class="stat-col">
          <div class="stat-icon tone-0">
            <app-saber-icon name="book-open" [size]="18" />
          </div>
          <div>
            <div class="stat-value">
              <strong>{{ modules().length || 9 }}</strong>
              <span>materias para explorar</span>
            </div>
            <p class="stat-caption">Un camino, muchas oportunidades.</p>
          </div>
        </div>

        <div class="stat-col stat-divider">
          <div class="stat-icon tone-0">
            <app-saber-icon name="check-circle" [size]="18" />
          </div>
          <div>
            <div class="stat-value">
              <strong>{{ completedAttempts() }}</strong>
              <span>pruebas completadas</span>
            </div>
            <p class="stat-caption">
              {{
                authService.isAuthenticated()
                  ? 'Cada intento cuenta.'
                  : 'Inicia sesión para guardar tus avances.'
              }}
            </p>
          </div>
        </div>

        <div class="stat-col stat-divider">
          <div class="stat-icon tone-0">
            <app-saber-icon name="target" [size]="18" />
          </div>
          <div>
            <div class="stat-value">
              <strong>{{ bestScoreLabel() }}</strong>
              <span>mejor resultado</span>
            </div>
            <p class="stat-caption">La constancia hace la diferencia.</p>
          </div>
        </div>
      </div>

      <!-- 3. Catalog Section -->
      <section id="materias" class="catalog-section">
        <div class="section-heading">
          <h2>
            <span class="section-index">01 /</span>
            ¿Qué quieres practicar hoy?
          </h2>
          <p>Elige una materia y da tu siguiente paso.</p>
        </div>

        @if (loading()) {
          <div class="card state-box">Cargando las 9 materias...</div>
        } @else if (error(); as err) {
          <div class="alert alert-error" role="alert">{{ err }}</div>
        } @else {
          <!-- Generic Modules -->
          <div class="group-header">
            <span class="group-title">COMPETENCIAS GENÉRICAS</span>
            <span class="group-sub">Las bases de tu preparación</span>
          </div>

          <div class="modules-grid">
            @for (mod of genericModules(); track mod.id) {
              <button
                type="button"
                class="subject-card available"
                (click)="ui.requestStartModule(mod)"
              >
                <div class="card-top">
                  <span class="icon-tile" [class]="'icon-tile tone-' + toneIndex(mod.sortOrder)">
                    <app-saber-icon [name]="mod.icon" [size]="20" />
                  </span>
                  <span class="status-pill">
                    <span class="status-dot" aria-hidden="true"></span>
                    Disponible
                  </span>
                </div>

                <h3>{{ mod.name }}</h3>
                <p class="card-desc">{{ mod.description }}</p>

                @if (mod.activeAttemptId) {
                  <span class="in-progress-note">Tienes una prueba en curso</span>
                }

                <div class="card-foot">
                  <span class="card-meta">
                    <app-saber-icon name="clock" [size]="14" />
                    <span>{{ metaLabel(mod) }}</span>
                  </span>
                  <span class="card-arrow" aria-hidden="true">
                    <app-saber-icon name="arrow-right" [size]="16" />
                  </span>
                </div>
              </button>
            }
          </div>

          <!-- Specific Modules -->
          <div class="group-header specific-group">
            <span class="group-title">COMPETENCIAS ESPECÍFICAS</span>
            <span class="group-sub">Profundiza en tu área</span>
          </div>

          <div class="modules-grid">
            @for (mod of specificModules(); track mod.id) {
              <button
                type="button"
                class="subject-card available"
                (click)="ui.requestStartModule(mod)"
              >
                <div class="card-top">
                  <span class="icon-tile" [class]="'icon-tile tone-' + toneIndex(mod.sortOrder)">
                    <app-saber-icon [name]="mod.icon" [size]="20" />
                  </span>
                  <span class="status-pill">
                    <span class="status-dot" aria-hidden="true"></span>
                    Disponible
                  </span>
                </div>

                <h3>{{ mod.name }}</h3>
                <p class="card-desc">{{ mod.description }}</p>

                @if (mod.activeAttemptId) {
                  <span class="in-progress-note">Tienes una prueba en curso</span>
                }

                <div class="card-foot">
                  <span class="card-meta">
                    <app-saber-icon name="clock" [size]="14" />
                    <span>{{ metaLabel(mod) }}</span>
                  </span>
                  <span class="card-arrow" aria-hidden="true">
                    <app-saber-icon name="arrow-right" [size]="16" />
                  </span>
                </div>
              </button>
            }
          </div>
        }
      </section>

      <!-- 4. Tu recorrido (History section when signed in and attempts exist) -->
      @if (authService.isAuthenticated() && recentAttempts().length > 0) {
        <section class="history-section">
          <div class="history-header">
            <h2>Tu recorrido</h2>
            <a routerLink="/history" class="history-all-link">
              <span>Ver historial completo</span>
              <app-saber-icon name="arrow-right" [size]="14" />
            </a>
          </div>

          <div class="history-list">
            @for (item of recentAttempts(); track item.id) {
              <button type="button" class="history-row" (click)="openAttempt(item)">
                <div class="history-left">
                  <app-saber-icon [name]="iconForSlug(item.moduleSlug)" [size]="18" />
                  <div>
                    <strong>{{ item.moduleName }}</strong>
                    <span class="history-date">{{ formatDate(item.startedAt) }}</span>
                  </div>
                </div>
                <div class="history-right">
                  @if (item.status === 'completed') {
                    <strong>{{ item.correctCount }}/{{ item.totalQuestions }}</strong>
                  } @else {
                    <span class="continue-label">Continuar</span>
                  }
                  <app-saber-icon name="chevron-right" [size]="16" />
                </div>
              </button>
            }
          </div>
        </section>
      }

      <!-- 5. Encouragement Banner -->
      <div class="encouragement">
        <app-saber-icon name="lightbulb" [size]="18" />
        <p>
          No necesitas saberlo todo para empezar.
          <strong>Solo necesitas dar el primer paso.</strong>
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      /* Hero */
      .welcome {
        display: grid;
        grid-template-columns: 1.08fr 0.92fr;
        align-items: center;
        gap: 48px;
        margin-bottom: 44px;
      }
      .welcome-copy h1 {
        margin: 16px 0 18px;
        font-size: clamp(32px, 3.8vw, 48px);
        font-weight: 600;
        line-height: 1.22;
        letter-spacing: -1.6px;
      }
      .accent-word {
        position: relative;
        display: inline-block;
        color: var(--primary);
        font-weight: 700;
      }
      .underline-arc {
        position: absolute;
        left: -2px;
        right: -2px;
        bottom: -6px;
        width: calc(100% + 4px);
        height: 12px;
        color: oklch(84% 0.045 162);
        pointer-events: none;
      }
      .lead {
        margin: 0 0 28px;
        font-size: 16px;
        line-height: 1.65;
        color: var(--muted-foreground);
      }
      .welcome-cta {
        height: 46px;
        padding: 0 22px;
        border-radius: 7px;
        gap: 20px;
        box-shadow: none;
        font-size: 14.5px;
      }
      .micro-note {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        margin-top: 14px;
        display: flex;
        font-size: 13px;
        color: var(--muted-foreground);
      }
      .micro-note app-saber-icon {
        color: var(--primary);
      }

      /* Hero Decorative Notebook Illustration */
      .welcome-visual {
        position: relative;
        min-height: 310px;
        display: grid;
        place-items: center;
      }
      .hero-halo {
        position: absolute;
        width: 310px;
        height: 310px;
        border-radius: 999px;
        background: radial-gradient(circle, oklch(93% 0.025 162) 0%, oklch(96% 0.015 150) 55%, transparent 74%);
      }
      .float-sparkle {
        position: absolute;
        top: 22px;
        right: 36px;
        color: var(--primary);
      }
      .float-plus {
        position: absolute;
        bottom: 64px;
        left: 28px;
        font-family: var(--font-display);
        font-size: 22px;
        font-weight: 400;
        color: var(--primary);
      }
      .notebook-card {
        position: relative;
        width: 270px;
        padding: 26px 24px 22px;
        border-radius: 16px;
        background: oklch(95% 0.02 160);
        border: 1px solid oklch(89% 0.025 160);
        transform: rotate(-5deg);
        box-shadow: 0 20px 40px -22px rgba(30, 96, 79, 0.25);
      }
      .notebook-eyebrow {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.09em;
        color: var(--primary);
        margin-bottom: 18px;
      }
      .notebook-title {
        font-family: var(--font-display);
        font-size: 22px;
        font-weight: 700;
        line-height: 1.25;
        letter-spacing: -0.5px;
        color: var(--foreground);
        margin-bottom: 20px;
      }
      .notebook-lines {
        display: flex;
        flex-direction: column;
        gap: 9px;
        margin-bottom: 26px;
      }
      .notebook-lines .line {
        height: 6px;
        border-radius: 999px;
        background: oklch(88% 0.022 155);
      }
      .notebook-lines .line.full {
        width: 92%;
      }
      .notebook-lines .line.med {
        width: 68%;
      }
      .notebook-lines .line.short {
        width: 52%;
      }
      .notebook-footer {
        font-size: 11px;
        color: var(--muted-foreground);
      }
      .floating-badge {
        position: absolute;
        bottom: 24px;
        right: 12px;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 12px 16px;
        border-radius: 12px;
        background: var(--card);
        border: 1px solid var(--border);
        box-shadow: 0 12px 24px -10px rgba(29, 44, 40, 0.14);
      }
      .floating-check {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: var(--secondary);
        color: var(--primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .fb-small {
        display: block;
        font-size: 10.5px;
        color: var(--muted-foreground);
        line-height: 1.2;
      }
      .fb-strong {
        font-family: var(--font-display);
        font-size: 13px;
        font-weight: 700;
        color: var(--foreground);
      }

      /* Stats Strip */
      .stats-row {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        padding: 20px 8px;
        margin-bottom: 52px;
      }
      .stat-col {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 4px 24px;
      }
      .stat-divider {
        border-left: 1px solid var(--border);
      }
      .stat-icon {
        width: 38px;
        height: 38px;
        border-radius: 999px;
        background: var(--secondary);
        color: var(--primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .stat-value {
        display: flex;
        align-items: baseline;
        gap: 7px;
        flex-wrap: wrap;
      }
      .stat-value strong {
        font-family: var(--font-display);
        font-size: 26px;
        font-weight: 700;
        line-height: 1;
        color: var(--foreground);
      }
      .stat-value span {
        font-size: 13.5px;
        color: var(--foreground);
        font-weight: 500;
      }
      .stat-caption {
        margin: 3px 0 0;
        font-size: 12px;
        color: var(--muted-foreground);
      }

      /* Catalog */
      .catalog-section {
        scroll-margin-top: 100px;
      }
      .section-heading {
        margin-bottom: 28px;
      }
      .section-heading h2 {
        margin: 0 0 6px;
        font-size: 25px;
        font-weight: 700;
        letter-spacing: -0.7px;
      }
      .section-index {
        font-size: 13px;
        font-weight: 500;
        color: var(--muted-foreground);
        margin-right: 10px;
        vertical-align: middle;
      }
      .section-heading p {
        margin: 0 0 0 36px;
        font-size: 14px;
        color: var(--muted-foreground);
      }
      .group-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin: 0 0 16px;
      }
      .specific-group {
        margin-top: 40px;
      }
      .group-title {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.1em;
        color: var(--muted-foreground);
      }
      .group-sub {
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .modules-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 20px;
      }
      .subject-card {
        display: flex;
        flex-direction: column;
        text-align: left;
        background: var(--card);
        border: 1px solid var(--available-border);
        border-radius: 12px;
        padding: 24px 22px 18px;
        cursor: pointer;
        transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
      }
      .subject-card:hover {
        border-color: var(--primary);
        transform: translateY(-2px);
        box-shadow: 0 10px 24px -16px rgba(30, 96, 79, 0.35);
      }
      .card-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 18px;
      }
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        background: var(--secondary);
        color: var(--primary);
        font-size: 11.5px;
        font-weight: 500;
      }
      .status-dot {
        width: 5px;
        height: 5px;
        border-radius: 999px;
        background: var(--primary);
      }
      .subject-card h3 {
        margin: 0 0 8px;
        font-size: 17.5px;
        font-weight: 700;
        letter-spacing: -0.3px;
        line-height: 1.3;
      }
      .card-desc {
        margin: 0 0 16px;
        font-size: 13.5px;
        line-height: 1.55;
        color: var(--muted-foreground);
        flex: 1;
      }
      .in-progress-note {
        display: inline-block;
        margin-bottom: 12px;
        font-size: 12px;
        font-weight: 600;
        color: var(--primary);
      }
      .card-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 14px;
        border-top: 1px solid var(--border);
        color: var(--muted-foreground);
      }
      .card-meta {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
      }
      .card-arrow {
        color: var(--primary);
        display: inline-flex;
      }

      /* History Section ("Tu recorrido") */
      .history-section {
        margin-top: 52px;
      }
      .history-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
      }
      .history-header h2 {
        margin: 0;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.5px;
      }
      .history-all-link {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        font-weight: 500;
        color: var(--primary);
      }
      .history-list {
        border-top: 1px solid var(--border);
      }
      .history-row {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 18px 8px;
        border: none;
        border-bottom: 1px solid var(--border);
        background: transparent;
        color: var(--foreground);
        text-align: left;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .history-row:hover {
        background: var(--muted);
      }
      .history-left {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .history-left app-saber-icon {
        color: var(--muted-foreground);
      }
      .history-left strong {
        display: block;
        font-size: 14.5px;
        font-weight: 600;
      }
      .history-date {
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .history-right {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-size: 14px;
        color: var(--foreground);
      }
      .continue-label {
        color: var(--primary);
        font-weight: 600;
        font-size: 13.5px;
      }

      /* Encouragement Banner */
      .encouragement {
        margin-top: 48px;
        padding: 20px 24px;
        border-radius: 12px;
        background: var(--secondary);
        color: var(--primary);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        text-align: center;
      }
      .encouragement p {
        margin: 0;
        font-size: 14px;
      }
      .state-box {
        text-align: center;
        color: var(--muted-foreground);
      }

      /* Responsive */
      @media (max-width: 1024px) {
        .modules-grid {
          grid-template-columns: repeat(2, 1fr);
        }
        .welcome {
          grid-template-columns: 1fr;
          gap: 32px;
        }
        .welcome-visual {
          min-height: 260px;
        }
      }
      @media (max-width: 720px) {
        .modules-grid {
          grid-template-columns: 1fr;
        }
        .stats-row {
          grid-template-columns: 1fr;
          padding: 8px 0;
        }
        .stat-col {
          padding: 14px 20px;
        }
        .stat-divider {
          border-left: none;
          border-top: 1px solid var(--border);
        }
        .section-heading p {
          margin-left: 0;
        }
      }
    `,
  ],
})
export class DashboardPage {
  private readonly getModulesUseCase = inject(GetExamModulesUseCase);
  private readonly getRecentHistoryUseCase = inject(GetRecentHistoryUseCase);
  protected readonly authService = inject(AuthService);
  protected readonly ui = inject(NavigationUiService);
  private readonly router = inject(Router);

  protected readonly modules = signal<ExamModuleSummary[]>([]);
  protected readonly history = signal<RecentHistorySummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly genericModules = computed(() =>
    this.modules().filter((m) => m.category === 'generic'),
  );

  protected readonly specificModules = computed(() =>
    this.modules().filter((m) => m.category === 'specific'),
  );

  protected readonly recentAttempts = computed<RecentAttemptItem[]>(
    () => this.history()?.items ?? [],
  );

  protected readonly completedAttempts = computed<number>(() => {
    const overviewCount = this.history()?.overview.completedAttempts;
    if (overviewCount !== undefined) return overviewCount;
    return this.modules().reduce((sum, m) => sum + m.userStats.attemptsCount, 0);
  });

  protected readonly bestScoreLabel = computed<string>(() => {
    const hBest = this.history()?.overview.bestModuleScore;
    if (hBest !== null && hBest !== undefined) {
      return `${Math.round(hBest)}%`;
    }
    const bests = this.modules()
      .map((m) => m.userStats.bestScore)
      .filter((v): v is number => v !== null);
    if (bests.length === 0) return '—';
    return `${Math.round(Math.max(...bests))}%`;
  });

  constructor() {
    effect(() => {
      const initialized = this.authService.initialized();
      const authenticated = this.authService.isAuthenticated();
      if (!initialized) return;
      untracked(() => void this.loadDashboard(authenticated));
    });
  }

  private async loadDashboard(authenticated: boolean): Promise<void> {
    this.loading.set(this.modules().length === 0);
    this.error.set(null);

    try {
      const list = await this.getModulesUseCase.execute();
      this.modules.set(list);
      this.ui.setModules(list);

      if (authenticated) {
        try {
          const hist = await this.getRecentHistoryUseCase.execute(6);
          this.history.set(hist);
        } catch {
          this.history.set(null);
        }
      } else {
        this.history.set(null);
      }
    } catch {
      this.error.set(
        'No fue posible cargar las materias. Verifica que el backend NestJS y Supabase estén en ejecución.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected toneIndex(sortOrder: number): number {
    return (Math.max(1, sortOrder) - 1) % 4;
  }

  protected metaLabel(mod: ExamModuleSummary): string {
    const count = mod.availableQuestionCount || mod.defaultQuestionCount;
    const unit = mod.supportsEssay ? 'ensayo' : count === 1 ? 'pregunta' : 'preguntas';
    return `${mod.defaultDurationMinutes} min · ${count} ${unit}`;
  }

  protected iconForSlug(slug: string): string {
    return this.modules().find((m) => m.slug === slug)?.icon ?? 'book-open';
  }

  protected formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  protected scrollToCatalog(): void {
    document.getElementById('materias')?.scrollIntoView({ behavior: 'smooth' });
  }

  protected openAttempt(item: RecentAttemptItem): void {
    void this.router.navigate(['/exams/attempt', item.id]);
  }
}
