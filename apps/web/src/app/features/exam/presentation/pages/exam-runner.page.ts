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
  imports: [FormsModule, RouterLink, ExamReviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <section class="page-container">
        <div class="card state-box">Preparando tu prueba aleatoria...</div>
      </section>
    } @else if (error(); as err) {
      <section class="page-container">
        <div class="alert alert-error" role="alert">{{ err }}</div>
        <a routerLink="/dashboard" class="btn btn-secondary">Volver a los 9 módulos</a>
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
      <section class="page-container exam-layout">
        <header class="card exam-topbar">
          <div>
            <span class="badge badge-generic">{{ activeSession.moduleName }}</span>
            <h1>
              Pregunta {{ currentIndex() + 1 }} de {{ activeSession.questions.length }}
            </h1>
          </div>

          <div class="topbar-right">
            <div class="timer" [class.low]="remainingSeconds() < 120">
              {{ formattedTimer() }}
            </div>
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="submitting()"
              (click)="submitExam()"
            >
              {{ submitting() ? 'Calificando...' : 'Finalizar y validar' }}
            </button>
          </div>
        </header>

        @if (currentQuestion(); as q) {
          <div class="exam-body" [class.has-stimulus]="q.stimulus !== null">
            @if (q.stimulus; as st) {
              <aside class="card stimulus-panel">
                <h2>{{ st.title }}</h2>
                <div class="stimulus-content">{{ st.bodyMarkdown }}</div>
                @if (st.sourceCitation) {
                  <p class="citation">{{ st.sourceCitation }}</p>
                }
              </aside>
            }

            <article class="card question-panel">
              <div class="q-meta">
                <span class="badge badge-neutral">{{ q.competencyName }}</span>
                <span class="badge badge-neutral">Dificultad: {{ difficultyLabel(q.difficulty) }}</span>
                @if (savingAnswer()) {
                  <span class="saving-hint">Guardando...</span>
                }
              </div>

              <p class="q-prompt">{{ q.promptMarkdown }}</p>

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
                <div class="options-list" role="radiogroup" [attr.aria-label]="'Opciones para pregunta ' + (currentIndex() + 1)">
                  @for (opt of q.options; track opt.id) {
                    <button
                      type="button"
                      class="option-btn"
                      [class.selected]="q.selectedOptionId === opt.id"
                      (click)="selectOption(q, opt.id)"
                    >
                      <span class="opt-letter">{{ opt.label }}</span>
                      <span class="opt-text">{{ opt.contentMarkdown }}</span>
                    </button>
                  }
                </div>
              }

              <div class="nav-footer">
                <button
                  type="button"
                  class="btn btn-secondary"
                  [disabled]="currentIndex() === 0"
                  (click)="goTo(currentIndex() - 1)"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  class="btn btn-primary"
                  [disabled]="currentIndex() >= activeSession.questions.length - 1"
                  (click)="goTo(currentIndex() + 1)"
                >
                  Siguiente
                </button>
              </div>
            </article>
          </div>
        }

        <nav class="card palette" aria-label="Mapa de preguntas">
          @for (q of activeSession.questions; track q.itemId; let idx = $index) {
            <button
              type="button"
              class="palette-btn"
              [class.current]="idx === currentIndex()"
              [class.answered]="isAnswered(q)"
              (click)="goTo(idx)"
            >
              {{ idx + 1 }}
            </button>
          }
        </nav>
      </section>
    }
  `,
  styles: [
    `
      .state-box {
        text-align: center;
        color: var(--text-muted);
      }
      .exam-layout {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
      }
      .exam-topbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 1rem;
      }
      .exam-topbar h1 {
        margin: 0.35rem 0 0;
        font-size: 1.25rem;
      }
      .topbar-right {
        display: flex;
        align-items: center;
        gap: 1rem;
      }
      .timer {
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 1.2rem;
        font-weight: 700;
        padding: 0.4rem 0.8rem;
        border-radius: var(--radius-sm);
        background: var(--surface-muted);
      }
      .timer.low {
        background: var(--danger-soft);
        color: var(--danger);
      }
      .exam-body {
        display: grid;
        grid-template-columns: 1fr;
        gap: 1.25rem;
      }
      .exam-body.has-stimulus {
        grid-template-columns: minmax(280px, 1fr) minmax(320px, 1.2fr);
      }
      @media (max-width: 900px) {
        .exam-body.has-stimulus {
          grid-template-columns: 1fr;
        }
      }
      .stimulus-panel h2 {
        margin: 0 0 0.75rem;
        font-size: 1.05rem;
      }
      .stimulus-content {
        white-space: pre-wrap;
        font-size: 0.94rem;
        color: var(--text);
      }
      .citation {
        margin: 0.85rem 0 0;
        font-size: 0.78rem;
        color: var(--text-muted);
      }
      .q-meta {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.85rem;
      }
      .saving-hint {
        margin-left: auto;
        font-size: 0.78rem;
        color: var(--text-muted);
      }
      .q-prompt {
        font-size: 1.05rem;
        font-weight: 600;
        margin: 0 0 1.25rem;
        white-space: pre-wrap;
      }
      .options-list {
        display: flex;
        flex-direction: column;
        gap: 0.7rem;
      }
      .option-btn {
        display: flex;
        align-items: flex-start;
        gap: 0.85rem;
        width: 100%;
        padding: 0.9rem 1rem;
        text-align: left;
        border: 1.5px solid var(--border);
        border-radius: var(--radius-sm);
        background: var(--surface);
        cursor: pointer;
        color: var(--text);
        font-size: 0.95rem;
      }
      .option-btn:hover {
        border-color: var(--primary);
        background: var(--primary-soft);
      }
      .option-btn.selected {
        border-color: var(--primary);
        background: var(--primary-soft);
        font-weight: 600;
      }
      .opt-letter {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 28px;
        height: 28px;
        border-radius: 6px;
        background: var(--surface-muted);
        font-weight: 700;
      }
      .option-btn.selected .opt-letter {
        background: var(--primary);
        color: #ffffff;
      }
      .essay-stats {
        display: flex;
        gap: 1.5rem;
        margin-top: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .nav-footer {
        display: flex;
        justify-content: space-between;
        margin-top: 1.5rem;
        padding-top: 1rem;
        border-top: 1px solid var(--border);
      }
      .palette {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .palette-btn {
        width: 38px;
        height: 38px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: var(--surface);
        font-weight: 600;
        cursor: pointer;
      }
      .palette-btn.answered {
        background: var(--success-soft);
        border-color: #6ee7b7;
        color: var(--success);
      }
      .palette-btn.current {
        border: 2px solid var(--primary);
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
  protected readonly remainingSeconds = signal(0);
  protected readonly essayDraft = signal('');

  private timerId: ReturnType<typeof setInterval> | null = null;
  private essaySaveTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly currentQuestion = computed<ExamQuestion | null>(() => {
    const s = this.session();
    if (!s || s.questions.length === 0) return null;
    return s.questions[this.currentIndex()] ?? null;
  });

  protected readonly formattedTimer = computed(() => {
    const total = Math.max(0, this.remainingSeconds());
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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

  private bindSession(session: ExamSession): void {
    this.session.set(session);
    this.review.set(null);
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

  protected difficultyLabel(level: string): string {
    if (level === 'low') return 'Baja';
    if (level === 'high') return 'Alta';
    return 'Media';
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
      link.download = `saber-pro-${r.moduleSlug}.pdf`;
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
