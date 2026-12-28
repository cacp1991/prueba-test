import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SaberIconComponent } from '../../../../shared/ui/saber-icon.component';
import { StimulusChartComponent } from '../../../../shared/ui/stimulus-chart.component';
import {
  cleanDisplayText,
  computeStimulusRangeLabel,
  parseStimulusBlocks,
} from '../../../../shared/utils/stimulus-blocks.util';
import {
  DownloadAttemptPdfUseCase,
  GetAttemptUseCase,
  RetryFromReviewUseCase,
  SaveAnswerUseCase,
  StartAttemptUseCase,
  SubmitAttemptUseCase,
} from '../../application/use-cases/exam.use-cases';
import type {
  ExamQuestion,
  ExamReview,
  ExamSession,
} from '../../domain/models/exam-attempt.model';
import { ExamReviewComponent } from '../components/exam-review.component';

@Component({
  selector: 'app-exam-runner-page',
  standalone: true,
  imports: [FormsModule, RouterLink, ExamReviewComponent, SaberIconComponent, StimulusChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <section class="workspace-container">
        <div class="card state-box">Preparando tu prueba...</div>
      </section>
    } @else if (error(); as err) {
      <section class="workspace-container">
        <div class="alert alert-error" role="alert">{{ err }}</div>
        <a routerLink="/dashboard" class="btn btn-outline">
          <app-saber-icon name="arrow-left" [size]="15" />
          <span>Volver a mis materias</span>
        </a>
      </section>
    } @else if (review(); as completedReview) {
      <app-exam-review
        [review]="completedReview"
        [downloadingPdf]="downloadingPdf()"
        (downloadPdf)="onDownloadPdf()"
        (retryIncorrect)="onRetryIncorrect()"
        (startNewRandom)="onStartNewRandom()"
      />
    } @else if (session(); as activeSession) {
      <section class="workspace-container">
        <a routerLink="/dashboard" class="back-link">
          <app-saber-icon name="arrow-left" [size]="15" />
          <span>Volver a mis materias</span>
        </a>

        <header class="workspace-header">
          <div>
            <span class="eyebrow">
              {{ activeSession.moduleCategory === 'specific' ? 'COMPETENCIA ESPECÍFICA' : 'COMPETENCIA GENÉRICA' }}
            </span>
            <h1>{{ activeSession.moduleName }}</h1>
            <p class="subtitle">Lee con calma. Cada pregunta es una oportunidad.</p>
          </div>

          <div class="timer-pill" [class.low]="remainingSeconds() < 120">
            <app-saber-icon name="clock" [size]="17" />
            <span>{{ formattedTimer() }}</span>
          </div>
        </header>

        @if (currentQuestion(); as q) {
          <div class="split-workspace">
            <!-- Left Reading / Reference Panel -->
            <aside class="reading-panel">
              <div class="reading-meta">
                <span class="reading-eyebrow">
                  <app-saber-icon name="book-open" [size]="15" />
                  <span>{{ stimulusHeading(q.stimulus?.contentType) }}</span>
                </span>
                <span class="reading-range">{{ stimulusRange() }}</span>
              </div>

              @if (q.stimulus; as st) {
                <h2 class="reading-title">{{ cleanText(st.title) }}</h2>
                <div class="reading-body">
                  @for (block of stimulusBlocks(); track $index) {
                    @if (block.type === 'text') {
                      <p class="reading-text">{{ block.content }}</p>
                    } @else {
                      <div class="table-wrap">
                        <table class="stimulus-table">
                          <thead>
                            <tr>
                              @for (head of block.headers; track $index) {
                                <th>{{ head }}</th>
                              }
                            </tr>
                          </thead>
                          <tbody>
                            @for (row of block.rows; track $index) {
                              <tr>
                                @for (cell of row; track $index) {
                                  <td>{{ cell }}</td>
                                }
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                      <app-stimulus-chart
                        [headers]="block.headers"
                        [rows]="block.rows"
                        [title]="cleanText(st.title)"
                      />
                    }
                  }
                </div>

                @if (st.sourceCitation) {
                  <p class="reading-citation">{{ st.sourceCitation }}</p>
                }
              } @else {
                <h2 class="reading-title">{{ q.competencyName }}</h2>
                <p class="reading-text">
                  Analiza cuidadosamente el enunciado y cada alternativa de respuesta antes de seleccionar tu opción.
                </p>
              }
            </aside>

            <!-- Right Question Panel -->
            <article class="question-panel">
              <div class="progress-head">
                <strong>Pregunta {{ currentIndex() + 1 }} de {{ activeSession.questions.length }}</strong>
                <span>{{ answeredCount() }} respondidas</span>
              </div>
              <div class="progress-track">
                <div
                  class="progress-fill"
                  [style.width.%]="((currentIndex() + 1) / activeSession.questions.length) * 100"
                ></div>
              </div>

              <div class="q-meta-line">
                N.º {{ q.itemOrder }} en el cuadernillo · {{ q.competencyName }}
              </div>

              <h2 class="q-stem">{{ cleanText(q.promptMarkdown) }}</h2>

              @if (q.questionType === 'essay') {
                <div class="form-field">
                  <label for="essay-input">Tu ensayo argumentativo</label>
                  <textarea
                    id="essay-input"
                    rows="14"
                    [ngModel]="essayDraft()"
                    (ngModelChange)="onEssayChange(q, $event)"
                    placeholder="Redacta tu introducción (tesis), desarrollo (argumentos) y conclusión..."
                  ></textarea>
                  <div class="essay-stats">
                    <span>Palabras: <strong>{{ essayWordCount() }}</strong> / 200 recomendadas</span>
                    <span>Párrafos: <strong>{{ essayParagraphCount() }}</strong></span>
                  </div>
                </div>
              } @else {
                <div
                  class="options-list"
                  role="radiogroup"
                  [attr.aria-label]="'Opciones para pregunta ' + (currentIndex() + 1)"
                >
                  @for (opt of q.options; track opt.id) {
                    <button
                      type="button"
                      class="option-card"
                      [class.selected]="q.selectedOptionId === opt.id"
                      (click)="selectOption(q, opt.id)"
                    >
                      <span class="opt-letter">{{ opt.label }}</span>
                      <span class="opt-text">{{ cleanText(opt.contentMarkdown) }}</span>
                      @if (q.selectedOptionId === opt.id) {
                        <span class="opt-check" aria-hidden="true">
                          <app-saber-icon name="check" [size]="16" [strokeWidth]="2.4" />
                        </span>
                      }
                    </button>
                  }
                </div>
              }

              <p class="helper-caption">
                {{
                  savingAnswer()
                    ? 'Guardando tu respuesta...'
                    : 'Tus respuestas se guardan al seleccionarlas.'
                }}
              </p>

              <div class="nav-row">
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  [disabled]="currentIndex() === 0"
                  (click)="goTo(currentIndex() - 1)"
                >
                  <app-saber-icon name="arrow-left" [size]="15" />
                  <span>Anterior</span>
                </button>

                @if (currentIndex() < activeSession.questions.length - 1) {
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    (click)="goTo(currentIndex() + 1)"
                  >
                    <span>Siguiente</span>
                    <app-saber-icon name="arrow-right" [size]="15" />
                  </button>
                }
              </div>

              <nav class="question-grid" aria-label="Mapa de preguntas">
                @for (item of activeSession.questions; track item.itemId; let idx = $index) {
                  <button
                    type="button"
                    class="grid-pill"
                    [class.answered]="isAnswered(item)"
                    [class.current]="idx === currentIndex()"
                    (click)="goTo(idx)"
                  >
                    {{ idx + 1 }}
                  </button>
                }
              </nav>

              <button
                type="button"
                class="finish-btn"
                [disabled]="submitting()"
                (click)="confirmValidateOpen.set(true)"
              >
                <span>{{ submitting() ? 'Validando...' : 'Finalizar y validar' }}</span>
                <app-saber-icon name="flag" [size]="15" />
              </button>
            </article>
          </div>
        }
      </section>

      <!-- Validation Confirmation Modal -->
      @if (confirmValidateOpen()) {
        <div
          class="modal-backdrop"
          role="presentation"
          (click)="confirmValidateOpen.set(false)"
        >
          <div
            class="dialog-card validate-dialog"
            role="dialog"
            aria-modal="true"
            tabindex="-1"
            aria-labelledby="validate-modal-title"
            (click)="$event.stopPropagation()"
            (keydown.escape)="confirmValidateOpen.set(false)"
          >
            <button
              type="button"
              class="dialog-close"
              aria-label="Cerrar"
              (click)="confirmValidateOpen.set(false)"
            >
              <app-saber-icon name="x" [size]="18" />
            </button>

            <h2 id="validate-modal-title" class="validate-title">¿Validar tu prueba?</h2>
            <p class="validate-desc">
              Has respondido {{ answeredCount() }} de {{ activeSession.questions.length }} preguntas.
              Las no respondidas se contarán como incorrectas. Después de validar no podrás cambiar
              tus respuestas.
            </p>

            <div class="validate-actions">
              <button
                type="button"
                class="btn btn-outline"
                (click)="confirmValidateOpen.set(false)"
              >
                Seguir respondiendo
              </button>
              <button
                type="button"
                class="btn btn-primary"
                [disabled]="submitting()"
                (click)="confirmAndSubmit()"
              >
                {{ submitting() ? 'Validando...' : 'Validar respuestas' }}
              </button>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: [
    `
      .workspace-container {
        max-width: 1180px;
        margin: 0 auto;
        padding: 32px 34px 56px;
      }
      .state-box {
        text-align: center;
        color: var(--muted-foreground);
      }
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
      .workspace-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        margin-bottom: 24px;
      }
      .workspace-header h1 {
        margin: 8px 0 6px;
        font-size: clamp(26px, 3vw, 34px);
        font-weight: 700;
        letter-spacing: -0.9px;
        line-height: 1.18;
      }
      .subtitle {
        margin: 0;
        font-size: 14px;
        color: var(--muted-foreground);
      }
      .timer-pill {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        padding: 13px 18px;
        border-radius: 9px;
        border: 1px solid var(--border);
        background: var(--secondary);
        color: var(--primary);
        font-size: 18px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .timer-pill.low {
        background: var(--tone-1);
        color: var(--destructive);
        border-color: oklch(85% 0.06 50);
      }
      /* 2-Column Split */
      .split-workspace {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24px;
        align-items: start;
      }
      .reading-panel {
        background: var(--reading-bg);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 28px;
      }
      .reading-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 14px;
        margin-bottom: 22px;
        border-bottom: 1px solid var(--border);
      }
      .reading-eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: var(--primary);
      }
      .reading-range {
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .reading-title {
        margin: 0 0 18px;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.4px;
        line-height: 1.3;
      }
      .reading-text {
        margin: 0 0 14px;
        font-family: var(--font-serif);
        font-size: 15px;
        line-height: 1.92;
        color: var(--foreground);
        white-space: pre-wrap;
      }
      .table-wrap {
        overflow-x: auto;
        margin: 14px 0 18px;
      }
      .stimulus-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13.5px;
        background: var(--card);
        border-radius: 8px;
        overflow: hidden;
      }
      .stimulus-table th,
      .stimulus-table td {
        border: 1px solid var(--border);
        padding: 9px 11px;
        text-align: left;
      }
      .stimulus-table th {
        background: var(--secondary);
        color: var(--primary);
        font-weight: 600;
      }
      .reading-citation {
        margin: 18px 0 0;
        padding-top: 12px;
        border-top: 1px solid var(--border);
        font-size: 11.5px;
        color: var(--muted-foreground);
      }
      /* Question Panel */
      .question-panel {
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 28px;
      }
      .progress-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 13px;
        margin-bottom: 10px;
      }
      .progress-head span {
        color: var(--muted-foreground);
      }
      .progress-track {
        height: 4px;
        border-radius: 999px;
        background: var(--secondary);
        overflow: hidden;
      }
      .progress-fill {
        height: 100%;
        background: var(--primary);
        transition: width 0.2s ease;
      }
      .q-meta-line {
        margin-top: 22px;
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .q-stem {
        margin: 10px 0 22px;
        font-size: 19px;
        font-weight: 600;
        line-height: 1.6;
        letter-spacing: -0.25px;
        white-space: pre-wrap;
      }
      .options-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .option-card {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 13px;
        padding: 13px 16px;
        text-align: left;
        border: 1px solid var(--border);
        border-radius: 10px;
        background: var(--card);
        color: var(--foreground);
        font-size: 14px;
        line-height: 1.45;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .option-card:hover {
        border-color: var(--available-border);
        background: var(--reading-bg);
      }
      .option-card.selected {
        background: var(--secondary);
        border-color: var(--primary);
      }
      .opt-letter {
        width: 28px;
        height: 28px;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--background);
        color: var(--foreground);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 700;
        flex-shrink: 0;
      }
      .option-card.selected .opt-letter {
        background: var(--primary);
        border-color: var(--primary);
        color: var(--primary-foreground);
      }
      .opt-text {
        flex: 1;
      }
      .opt-check {
        color: var(--primary);
        display: inline-flex;
      }
      .essay-stats {
        display: flex;
        gap: 18px;
        margin-top: 6px;
        font-size: 12.5px;
        color: var(--muted-foreground);
      }
      .helper-caption {
        margin: 14px 0 0;
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .nav-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-top: 22px;
        padding-top: 18px;
        border-top: 1px solid var(--border);
      }
      .question-grid {
        display: grid;
        grid-template-columns: repeat(8, 1fr);
        gap: 7px;
        margin-top: 18px;
      }
      .grid-pill {
        height: 31px;
        border-radius: 5px;
        border: 1px solid var(--border);
        background: var(--card);
        color: var(--foreground);
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
      }
      .grid-pill.answered {
        background: var(--secondary);
        border-color: transparent;
        color: var(--primary);
      }
      .grid-pill.current {
        background: var(--primary);
        border-color: var(--primary);
        color: var(--primary-foreground);
      }
      .finish-btn {
        width: 100%;
        height: 38px;
        margin-top: 18px;
        border-radius: 10px;
        border: 1px solid var(--border);
        background: var(--background);
        color: var(--foreground);
        font-size: 13.5px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
      }
      .finish-btn:hover:not(:disabled) {
        background: var(--secondary);
        border-color: var(--available-border);
        color: var(--primary);
      }
      .finish-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      /* Validation Modal */
      .validate-title {
        margin: 0 0 10px;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: -0.4px;
      }
      .validate-desc {
        margin: 0 0 22px;
        font-size: 14px;
        line-height: 1.6;
        color: var(--muted-foreground);
      }
      .validate-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        flex-wrap: wrap;
      }
      @media (max-width: 960px) {
        .split-workspace {
          grid-template-columns: 1fr;
        }
        .workspace-container {
          padding: 24px 16px 40px;
        }
      }
      @media (max-width: 480px) {
        .question-grid {
          grid-template-columns: repeat(5, 1fr);
        }
      }
    `,
  ],
})
export class ExamRunnerPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly startAttemptUseCase = inject(StartAttemptUseCase);
  private readonly getAttemptUseCase = inject(GetAttemptUseCase);
  private readonly saveAnswerUseCase = inject(SaveAnswerUseCase);
  private readonly submitAttemptUseCase = inject(SubmitAttemptUseCase);
  private readonly downloadPdfUseCase = inject(DownloadAttemptPdfUseCase);
  private readonly retryUseCase = inject(RetryFromReviewUseCase);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly session = signal<ExamSession | null>(null);
  protected readonly review = signal<ExamReview | null>(null);
  protected readonly currentIndex = signal(0);
  protected readonly savingAnswer = signal(false);
  protected readonly submitting = signal(false);
  protected readonly downloadingPdf = signal(false);
  protected readonly confirmValidateOpen = signal(false);
  protected readonly remainingSeconds = signal(0);
  protected readonly essayDraft = signal('');

  private timerId: ReturnType<typeof setInterval> | null = null;
  private essaySaveTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly currentQuestion = computed<ExamQuestion | null>(() => {
    const s = this.session();
    if (!s || s.questions.length === 0) return null;
    return s.questions[this.currentIndex()] ?? null;
  });

  protected readonly answeredCount = computed(() => {
    const s = this.session();
    if (!s) return 0;
    return s.questions.filter((q) => this.isAnswered(q)).length;
  });

  protected readonly cleanText = cleanDisplayText;

  protected readonly stimulusBlocks = computed(() => {
    const body = this.currentQuestion()?.stimulus?.bodyMarkdown ?? '';
    return parseStimulusBlocks(body);
  });

  protected readonly stimulusRange = computed(() => {
    const s = this.session();
    const q = this.currentQuestion();
    if (!s || !q) return '';
    return computeStimulusRangeLabel(s.questions, q.stimulus?.id ?? null, q.itemOrder);
  });

  protected readonly formattedTimer = computed(() => {
    const total = Math.max(0, this.remainingSeconds());
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  });

  protected readonly essayWordCount = computed(() => {
    const text = this.essayDraft().trim();
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
  });

  protected readonly essayParagraphCount = computed(() => {
    const text = this.essayDraft().trim();
    return text ? text.split(/\n{2,}|\r\n{2,}/).filter((p) => p.trim().length > 0).length : 0;
  });

  async ngOnInit(): Promise<void> {
    const slug = this.route.snapshot.paramMap.get('slug');
    const attemptId = this.route.snapshot.paramMap.get('attemptId');

    try {
      if (slug) {
        const started = await this.startAttemptUseCase.execute(slug);
        await this.router.navigate(['/exams/attempt', started.id], { replaceUrl: true });
        this.bindSession(started);
      } else if (attemptId) {
        const data = await this.getAttemptUseCase.execute(attemptId);
        if (data.status === 'completed' && 'competencyBreakdown' in data) {
          this.review.set(data);
        } else {
          this.bindSession(data as ExamSession);
        }
      }
    } catch {
      this.error.set(
        'No se pudo cargar o iniciar la prueba. Verifica tu sesión y que el backend esté activo.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
    if (this.essaySaveTimer) clearTimeout(this.essaySaveTimer);
  }

  protected stimulusHeading(contentType: string | undefined): string {
    if (contentType === 'table') return 'TABLA DE REFERENCIA';
    if (contentType === 'prompt') return 'GUÍA DE REFERENCIA';
    if (contentType === 'conversation') return 'CONTEXTO DE REFERENCIA';
    return 'LECTURA DE REFERENCIA';
  }

  private bindSession(session: ExamSession): void {
    this.session.set(session);
    this.review.set(null);
    this.confirmValidateOpen.set(false);
    this.currentIndex.set(0);
    const first = session.questions[0];
    this.essayDraft.set(first?.essayResponse ?? '');

    const elapsed = Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000);
    this.remainingSeconds.set(Math.max(0, session.timeLimitSeconds - Math.max(0, elapsed)));
    this.startTimer();
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerId = setInterval(() => {
      const next = this.remainingSeconds() - 1;
      if (next <= 0) {
        this.remainingSeconds.set(0);
        this.stopTimer();
        void this.submitExam();
      } else {
        this.remainingSeconds.set(next);
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  protected goTo(index: number): void {
    const s = this.session();
    if (!s || index < 0 || index >= s.questions.length) return;
    this.currentIndex.set(index);
    this.essayDraft.set(s.questions[index]?.essayResponse ?? '');
  }

  protected isAnswered(q: ExamQuestion): boolean {
    if (q.questionType === 'essay') {
      return Boolean(q.essayResponse && q.essayResponse.trim().length > 0);
    }
    return q.selectedOptionId !== null;
  }

  protected async selectOption(q: ExamQuestion, optionId: string): Promise<void> {
    const s = this.session();
    if (!s) return;

    const updatedQuestions = s.questions.map((item) =>
      item.itemId === q.itemId ? { ...item, selectedOptionId: optionId } : item,
    );
    this.session.set({ ...s, questions: updatedQuestions });

    this.savingAnswer.set(true);
    try {
      await this.saveAnswerUseCase.execute(s.id, {
        itemId: q.itemId,
        selectedOptionId: optionId,
      });
    } finally {
      this.savingAnswer.set(false);
    }
  }

  protected onEssayChange(q: ExamQuestion, value: string): void {
    this.essayDraft.set(value);
    const s = this.session();
    if (!s) return;

    const updatedQuestions = s.questions.map((item) =>
      item.itemId === q.itemId ? { ...item, essayResponse: value } : item,
    );
    this.session.set({ ...s, questions: updatedQuestions });

    if (this.essaySaveTimer) clearTimeout(this.essaySaveTimer);
    this.essaySaveTimer = setTimeout(async () => {
      this.savingAnswer.set(true);
      try {
        await this.saveAnswerUseCase.execute(s.id, {
          itemId: q.itemId,
          essayResponse: value,
        });
      } finally {
        this.savingAnswer.set(false);
      }
    }, 800);
  }

  protected async confirmAndSubmit(): Promise<void> {
    this.confirmValidateOpen.set(false);
    await this.submitExam();
  }

  protected async submitExam(): Promise<void> {
    const s = this.session();
    if (!s || this.submitting()) return;
    this.submitting.set(true);
    this.stopTimer();

    try {
      const result = await this.submitAttemptUseCase.execute(s.id);
      this.session.set(null);
      this.review.set(result);
    } catch {
      this.error.set('Error al calificar la prueba. Intenta nuevamente.');
    } finally {
      this.submitting.set(false);
    }
  }

  protected async onDownloadPdf(): Promise<void> {
    const r = this.review();
    if (!r) return;
    this.downloadingPdf.set(true);
    try {
      const blob = await this.downloadPdfUseCase.execute(r.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `saber-plus-${r.moduleSlug}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      this.downloadingPdf.set(false);
    }
  }

  protected async onRetryIncorrect(): Promise<void> {
    const r = this.review();
    if (!r) return;
    const retrySession = await this.retryUseCase.execute(r.id, 'retry_incorrect');
    await this.router.navigate(['/exams/attempt', retrySession.id]);
    this.bindSession(retrySession);
  }

  protected async onStartNewRandom(): Promise<void> {
    const r = this.review();
    if (!r) return;
    this.loading.set(true);
    try {
      const fresh = await this.startAttemptUseCase.execute(r.moduleSlug);
      await this.router.navigate(['/exams/attempt', fresh.id]);
      this.bindSession(fresh);
    } finally {
      this.loading.set(false);
    }
  }
}
