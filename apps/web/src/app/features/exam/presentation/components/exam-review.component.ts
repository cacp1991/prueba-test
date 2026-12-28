import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SaberIconComponent } from '../../../../shared/ui/saber-icon.component';
import { StimulusChartComponent } from '../../../../shared/ui/stimulus-chart.component';
import {
  cleanDisplayText,
  computeStimulusRangeLabel,
  parseStimulusBlocks,
} from '../../../../shared/utils/stimulus-blocks.util';
import type { ExamReview } from '../../domain/models/exam-attempt.model';

@Component({
  selector: 'app-exam-review',
  standalone: true,
  imports: [RouterLink, SaberIconComponent, StimulusChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = review();
    <section class="workspace-container">
      <a routerLink="/dashboard" class="back-link">
        <app-saber-icon name="arrow-left" [size]="15" />
        <span>Volver a mis materias</span>
      </a>

      <header class="workspace-header">
        <div>
          <span class="eyebrow">
            {{ r.moduleCategory === 'specific' ? 'COMPETENCIA ESPECÍFICA' : 'COMPETENCIA GENÉRICA' }}
          </span>
          <h1>{{ r.moduleName }}</h1>
          <p class="subtitle">Revisa tus respuestas y aprende de cada una.</p>
        </div>

        <div class="timer-pill finished">
          <app-saber-icon name="clock" [size]="17" />
          <span>Prueba finalizada</span>
        </div>
      </header>

      <!-- Score Summary Banner -->
      <div class="score-banner">
        <div class="score-banner-left">
          <span class="score-check">
            <app-saber-icon name="check-circle" [size]="22" />
          </span>
          <div>
            <strong>
              {{ r.correctCount }} de {{ r.totalQuestions }} respuestas correctas
              <span class="score-pct">({{ r.scorePercentage.toFixed(0) }}%)</span>
            </strong>
            <p>
              Resultado según la clave de la prueba · Tiempo: {{ formatDuration(r.durationSeconds) }}.
              @if (r.comparison; as cmp) {
                <span class="cmp-text">
                  Comparativa: {{ cmp.parentScore.toFixed(0) }}% → {{ cmp.currentScore.toFixed(0) }}%
                  ({{ cmp.delta >= 0 ? '+' : '' }}{{ cmp.delta.toFixed(0) }} pts).
                </span>
              }
            </p>
          </div>
        </div>

        <div class="score-banner-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            [disabled]="downloadingPdf()"
            (click)="downloadPdf.emit()"
          >
            <app-saber-icon name="download" [size]="15" />
            <span>{{ downloadingPdf() ? 'Generando...' : 'Descargar PDF' }}</span>
          </button>

          @if (hasIncorrect()) {
            <button type="button" class="btn btn-outline btn-sm" (click)="retryIncorrect.emit()">
              <app-saber-icon name="rotate-ccw" [size]="14" />
              <span>Repetir falladas</span>
            </button>
          }

          <button type="button" class="btn btn-outline btn-sm" (click)="startNewRandom.emit()">
            <span>Nueva prueba</span>
          </button>
        </div>
      </div>

      <!-- Unified 2-Column Split Workspace (Locked Review Mode) -->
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
              <p class="reading-text">{{ q.affirmation || 'Revisa el enunciado y analiza cada opción con base en la evidencia del área.' }}</p>
            }
          </aside>

          <!-- Right Question & Feedback Panel -->
          <article class="question-panel">
            <div class="progress-head">
              <strong>Pregunta {{ currentIndex() + 1 }} de {{ r.questions.length }}</strong>
              <span>{{ answeredCount() }} respondidas</span>
            </div>
            <div class="progress-track">
              <div
                class="progress-fill"
                [style.width.%]="((currentIndex() + 1) / r.questions.length) * 100"
              ></div>
            </div>

            <div class="q-meta-line">
              N.º {{ q.itemOrder }} en el cuadernillo · {{ q.competencyName }}
            </div>

            <h2 class="q-stem">{{ cleanText(q.promptMarkdown) }}</h2>

            @if (q.questionType === 'essay') {
              <div class="essay-review-box">
                <span class="essay-label">Tu ensayo ({{ q.essayEvaluation?.wordCount ?? 0 }} palabras)</span>
                <p>{{ q.essayResponse || 'Sin texto enviado.' }}</p>
              </div>
              <p class="helper-caption">Las respuestas de esta prueba están cerradas.</p>

              @if (q.essayEvaluation; as ev) {
                <div class="feedback" [class.incorrect]="ev.overallScore < 60">
                  <strong>Puntaje del ensayo: {{ ev.overallScore }}/100</strong>
                  <div class="rubric-list">
                    @for (dim of ev.dimensions; track dim.dimension) {
                      <div class="rubric-row">
                        <div class="rubric-top">
                          <span>{{ dim.label }}</span>
                          <strong>{{ dim.score }}/100</strong>
                        </div>
                        <p>{{ dim.feedback }}</p>
                      </div>
                    }
                  </div>
                  @if (ev.recommendations.length > 0) {
                    <p class="feedback-source">
                      Sugerencia: {{ ev.recommendations[0] }}
                    </p>
                  }
                </div>
              }
            } @else {
              <div class="options-list">
                @for (opt of q.options; track opt.id) {
                  <div
                    class="option-card locked"
                    [class.selected]="opt.id === q.selectedOptionId"
                  >
                    <span class="opt-letter">{{ opt.label }}</span>
                    <span class="opt-text">{{ cleanText(opt.contentMarkdown) }}</span>
                    @if (opt.id === q.selectedOptionId) {
                      <span class="opt-check" aria-label="Tu respuesta">
                        <app-saber-icon name="check" [size]="16" [strokeWidth]="2.4" />
                      </span>
                    }
                  </div>
                }
              </div>

              <p class="helper-caption">Las respuestas de esta prueba están cerradas.</p>

              <!-- Feedback Callout (mint if correct, calm peach if incorrect) -->
              <div class="feedback" [class.incorrect]="!q.isCorrect">
                <strong>
                  {{ q.isCorrect ? 'Respuesta correcta' : 'Respuesta incorrecta' }}
                  @if (correctOption(q); as cOpt) {
                    · Clave: {{ cOpt.label }}
                  }
                </strong>

                @if (selectedWrongOption(q); as wOpt) {
                  <p>{{ wOpt.explanation }}</p>
                }

                @if (correctOption(q); as cOpt) {
                  <p>{{ cOpt.explanation }}</p>
                }

                <p>{{ cleanText(q.generalExplanation) }}</p>

                @if (q.studyTip) {
                  <p class="tip-line">Consejo: {{ cleanText(q.studyTip) }}</p>
                }

                <span class="feedback-source">
                  Explicación elaborada para esta práctica a partir de la referencia.
                </span>
              </div>
            }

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

              @if (currentIndex() < r.questions.length - 1) {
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
              @for (item of r.questions; track item.itemId; let idx = $index) {
                <button
                  type="button"
                  class="grid-pill answered"
                  [class.current]="idx === currentIndex()"
                  [class.wrong-pill]="item.isCorrect === false && idx !== currentIndex()"
                  (click)="goTo(idx)"
                >
                  {{ idx + 1 }}
                </button>
              }
            </nav>
          </article>
        </div>
      }

      <!-- Post-workspace calm editorial supplements -->
      <div class="supplements-grid">
        @if (r.competencyBreakdown.length > 0) {
          <section class="card supplement-card">
            <h3>Desglose por competencia</h3>
            <div class="breakdown-list">
              @for (item of r.competencyBreakdown; track item.competencyName) {
                <div class="breakdown-item">
                  <div class="breakdown-head">
                    <span>{{ item.competencyName }}</span>
                    <strong>{{ item.correct }}/{{ item.total }} ({{ item.percentage }}%)</strong>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" [style.width.%]="item.percentage"></div>
                  </div>
                </div>
              }
            </div>
          </section>
        }

        @if (r.studyResources.length > 0) {
          <section class="card supplement-card">
            <h3>Material de estudio recomendado</h3>
            <div class="resources-list">
              @for (res of r.studyResources; track res.id) {
                <a
                  class="resource-row"
                  [href]="res.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <div>
                    <strong>{{ res.title }}</strong>
                    <p>{{ res.authorOrSource }} · {{ res.license }}</p>
                  </div>
                  <app-saber-icon name="chevron-right" [size]="16" />
                </a>
              }
            </div>
          </section>
        }
      </div>
    </section>
  `,
  styles: [
    `
      .workspace-container {
        max-width: 1180px;
        margin: 0 auto;
        padding: 32px 34px 56px;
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
        font-size: 16px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .score-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        padding: 18px 22px;
        margin-bottom: 24px;
        border-radius: 12px;
        background: var(--secondary);
        border: 1px solid var(--available-border);
      }
      .score-banner-left {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .score-check {
        color: var(--primary);
        display: inline-flex;
      }
      .score-banner-left strong {
        display: block;
        font-family: var(--font-display);
        font-size: 17px;
        font-weight: 700;
        color: var(--foreground);
      }
      .score-pct {
        color: var(--primary);
        font-weight: 700;
      }
      .score-banner-left p {
        margin: 3px 0 0;
        font-size: 12.5px;
        color: var(--muted-foreground);
      }
      .cmp-text {
        display: inline-block;
        margin-left: 6px;
        font-weight: 600;
        color: var(--primary);
      }
      .score-banner-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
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
        display: flex;
        align-items: center;
        gap: 13px;
        padding: 13px 16px;
        border: 1px solid var(--border);
        border-radius: 10px;
        background: var(--card);
        font-size: 14px;
        line-height: 1.45;
        color: var(--foreground);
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
      .helper-caption {
        margin: 14px 0 0;
        font-size: 12px;
        color: var(--muted-foreground);
      }
      .feedback {
        margin-top: 16px;
        padding: 16px 18px;
        border-radius: 10px;
        background: var(--secondary);
        color: var(--primary);
        font-size: 13px;
        line-height: 1.65;
      }
      .feedback.incorrect {
        background: var(--tone-1);
        color: var(--foreground);
      }
      .feedback strong {
        display: block;
        font-size: 13.5px;
        margin-bottom: 6px;
      }
      .feedback p {
        margin: 0 0 6px;
      }
      .tip-line {
        font-weight: 500;
      }
      .feedback-source {
        display: block;
        margin-top: 8px;
        font-size: 11px;
        opacity: 0.8;
      }
      .essay-review-box {
        padding: 16px;
        border-radius: 10px;
        background: var(--reading-bg);
        border: 1px solid var(--border);
        font-size: 14px;
        white-space: pre-wrap;
      }
      .essay-label {
        display: block;
        font-size: 12px;
        font-weight: 600;
        color: var(--muted-foreground);
        margin-bottom: 8px;
      }
      .rubric-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 8px;
      }
      .rubric-row {
        padding: 10px 12px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.55);
      }
      .rubric-top {
        display: flex;
        justify-content: space-between;
        margin-bottom: 3px;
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
      .grid-pill.wrong-pill {
        background: var(--tone-1);
        color: var(--foreground);
      }
      .grid-pill.current {
        background: var(--primary);
        border-color: var(--primary);
        color: var(--primary-foreground);
      }
      /* Supplements */
      .supplements-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 20px;
        margin-top: 28px;
      }
      .supplement-card h3 {
        margin: 0 0 16px;
        font-size: 17px;
        font-weight: 700;
      }
      .breakdown-list {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .breakdown-head {
        display: flex;
        justify-content: space-between;
        font-size: 13px;
        margin-bottom: 6px;
      }
      .resources-list {
        display: flex;
        flex-direction: column;
      }
      .resource-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 6px;
        border-bottom: 1px solid var(--border);
        color: var(--foreground);
        text-decoration: none;
      }
      .resource-row:last-child {
        border-bottom: none;
      }
      .resource-row:hover {
        background: var(--muted);
        text-decoration: none;
      }
      .resource-row strong {
        display: block;
        font-size: 13.5px;
      }
      .resource-row p {
        margin: 2px 0 0;
        font-size: 12px;
        color: var(--muted-foreground);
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
export class ExamReviewComponent {
  readonly review = input.required<ExamReview>();
  readonly downloadingPdf = input(false);

  readonly downloadPdf = output<void>();
  readonly retryIncorrect = output<void>();
  readonly startNewRandom = output<void>();

  protected readonly currentIndex = signal(0);

  protected readonly currentQuestion = computed(() => {
    const qs = this.review().questions;
    return qs[this.currentIndex()] ?? null;
  });

  protected readonly hasIncorrect = computed(
    () => this.review().correctCount < this.review().totalQuestions,
  );

  protected readonly answeredCount = computed(() => {
    return this.review().questions.filter((q) =>
      q.questionType === 'essay'
        ? Boolean(q.essayResponse && q.essayResponse.trim().length > 0)
        : q.selectedOptionId !== null,
    ).length;
  });

  protected readonly cleanText = cleanDisplayText;

  protected readonly stimulusBlocks = computed(() => {
    const body = this.currentQuestion()?.stimulus?.bodyMarkdown ?? '';
    return parseStimulusBlocks(body);
  });

  protected readonly stimulusRange = computed(() => {
    const q = this.currentQuestion();
    if (!q) return '';
    return computeStimulusRangeLabel(
      this.review().questions,
      q.stimulus?.id ?? null,
      q.itemOrder,
    );
  });

  protected stimulusHeading(contentType: string | undefined): string {
    if (contentType === 'table') return 'TABLA DE REFERENCIA';
    if (contentType === 'prompt') return 'GUÍA DE REFERENCIA';
    if (contentType === 'conversation') return 'CONTEXTO DE REFERENCIA';
    return 'LECTURA DE REFERENCIA';
  }

  protected goTo(idx: number): void {
    const total = this.review().questions.length;
    if (idx < 0 || idx >= total) return;
    this.currentIndex.set(idx);
  }

  protected correctOption(q: ExamReview['questions'][number]) {
    return q.options.find((o) => o.isCorrect) ?? null;
  }

  protected selectedWrongOption(q: ExamReview['questions'][number]) {
    if (!q.selectedOptionId || q.isCorrect) return null;
    return q.options.find((o) => o.id === q.selectedOptionId && !o.isCorrect) ?? null;
  }

  protected formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  }
}
