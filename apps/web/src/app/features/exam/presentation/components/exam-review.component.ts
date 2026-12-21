import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ExamReview } from '../../domain/models/exam-attempt.model';

@Component({
  selector: 'app-exam-review',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = review();
    <section class="page-container">
      <div class="card review-hero">
        <div>
          <span class="badge badge-generic">Revisión inmediata</span>
          <h1>{{ r.moduleName }}</h1>
          <p class="subtitle">
            Revisa tus respuestas correctas e incorrectas, lee cada explicación y descarga tu
            reporte completo en PDF.
          </p>

          @if (r.comparison; as cmp) {
            <div class="alert" [class]="cmp.delta >= 0 ? 'alert-success' : 'alert-error'">
              Comparativa con intento anterior:
              <strong>{{ cmp.parentScore.toFixed(1) }}% → {{ cmp.currentScore.toFixed(1) }}%</strong>
              ({{ cmp.delta >= 0 ? '+' : '' }}{{ cmp.delta.toFixed(1) }} pts)
            </div>
          }
        </div>

        <div class="score-box">
          <span class="score-value">{{ r.scorePercentage.toFixed(0) }}%</span>
          <span class="score-meta">{{ r.correctCount }} / {{ r.totalQuestions }} correctas</span>
          <span class="score-meta">{{ formatDuration(r.durationSeconds) }}</span>
        </div>
      </div>

      <div class="actions-bar">
        <button type="button" class="btn btn-primary" [disabled]="downloadingPdf()" (click)="downloadPdf.emit()">
          {{ downloadingPdf() ? 'Generando PDF...' : 'Descargar reporte en PDF' }}
        </button>

        @if (hasIncorrect()) {
          <button type="button" class="btn btn-danger" (click)="retryIncorrect.emit()">
            Repetir solo falladas
          </button>
        }

        <button type="button" class="btn btn-secondary" (click)="startNewRandom.emit()">
          Nueva prueba aleatoria
        </button>

        <a routerLink="/history" class="btn btn-secondary">Ir al historial</a>
      </div>

      @if (r.competencyBreakdown.length > 0) {
        <section class="card section-block">
          <h2>Desglose por competencia</h2>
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

      <section class="section-block">
        <h2>Validación pregunta por pregunta</h2>
        <div class="questions-list">
          @for (q of r.questions; track q.itemId; let idx = $index) {
            <article class="card question-review">
              <div class="q-header">
                <span class="q-number">Pregunta {{ idx + 1 }}</span>
                <span class="badge badge-neutral">{{ q.competencyName }}</span>
                @if (q.questionType === 'essay') {
                  <span class="badge badge-generic">
                    Ensayo: {{ q.essayEvaluation?.overallScore ?? 0 }}/100
                  </span>
                } @else if (q.isCorrect) {
                  <span class="badge badge-integral">Correcta</span>
                } @else {
                  <span class="badge badge-danger">Incorrecta</span>
                }
              </div>

              @if (q.stimulus; as st) {
                <div class="stimulus-box">
                  <strong>{{ st.title }}</strong>
                  <p>{{ st.bodyMarkdown }}</p>
                  @if (st.sourceCitation) {
                    <small>{{ st.sourceCitation }}</small>
                  }
                </div>
              }

              <p class="prompt">{{ q.promptMarkdown }}</p>

              @if (q.questionType === 'essay') {
                <div class="essay-box">
                  <strong>Tu texto ({{ q.essayEvaluation?.wordCount ?? 0 }} palabras):</strong>
                  <p>{{ q.essayResponse || 'Sin texto enviado.' }}</p>
                </div>

                @if (q.essayEvaluation; as ev) {
                  <div class="rubric-grid">
                    @for (dim of ev.dimensions; track dim.dimension) {
                      <div class="rubric-card">
                        <div class="rubric-head">
                          <strong>{{ dim.label }}</strong>
                          <span>{{ dim.score }}/100</span>
                        </div>
                        <p>{{ dim.feedback }}</p>
                      </div>
                    }
                  </div>
                }
              } @else {
                <div class="options-review">
                  @for (opt of q.options; track opt.id) {
                    <div
                      class="option-review"
                      [class.correct]="opt.isCorrect"
                      [class.wrong-selected]="opt.id === q.selectedOptionId && !opt.isCorrect"
                    >
                      <div class="opt-top">
                        <strong>{{ opt.label }}. {{ opt.contentMarkdown }}</strong>
                        <div class="opt-badges">
                          @if (opt.isCorrect) {
                            <span class="badge badge-integral">Respuesta correcta</span>
                          }
                          @if (opt.id === q.selectedOptionId) {
                            <span class="badge badge-neutral">Tu respuesta</span>
                          }
                        </div>
                      </div>
                      <p class="opt-exp">{{ opt.explanation }}</p>
                    </div>
                  }
                </div>
              }

              <div class="general-exp">
                <strong>Explicación general:</strong> {{ q.generalExplanation }}
                @if (q.studyTip) {
                  <p class="study-tip">Consejo: {{ q.studyTip }}</p>
                }
              </div>
            </article>
          }
        </div>
      </section>

      @if (r.studyResources.length > 0) {
        <section class="card section-block">
          <h2>Material de estudio público recomendado</h2>
          <div class="resources-grid">
            @for (res of r.studyResources; track res.id) {
              <a
                class="resource-card"
                [href]="res.url"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span class="badge badge-neutral">{{ res.resourceType.toUpperCase() }}</span>
                <strong>{{ res.title }}</strong>
                <p>{{ res.summary }}</p>
                <small>{{ res.authorOrSource }} · {{ res.license }}</small>
              </a>
            }
          </div>
        </section>
      }
    </section>
  `,
  styles: [
    `
      .review-hero {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1.5rem;
        flex-wrap: wrap;
        margin-bottom: 1.25rem;
      }
      .review-hero h1 {
        margin: 0.45rem 0 0.25rem;
      }
      .subtitle {
        margin: 0 0 0.75rem;
        color: var(--text-muted);
      }
      .score-box {
        min-width: 170px;
        padding: 1.25rem;
        border-radius: var(--radius-md);
        background: var(--primary-soft);
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }
      .score-value {
        font-size: 2.2rem;
        font-weight: 800;
        color: var(--primary);
      }
      .score-meta {
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .actions-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 1.5rem;
      }
      .section-block {
        margin-bottom: 1.5rem;
      }
      .breakdown-list {
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
      }
      .breakdown-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.9rem;
        margin-bottom: 0.3rem;
      }
      .progress-track {
        height: 10px;
        border-radius: 999px;
        background: var(--surface-muted);
        overflow: hidden;
      }
      .progress-fill {
        height: 100%;
        background: var(--primary);
      }
      .questions-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .q-header {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
      }
      .q-number {
        font-weight: 700;
      }
      .stimulus-box {
        background: var(--surface-muted);
        border-left: 3px solid var(--primary);
        padding: 0.85rem 1rem;
        border-radius: 6px;
        margin-bottom: 0.85rem;
        font-size: 0.9rem;
      }
      .stimulus-box p {
        margin: 0.35rem 0;
        white-space: pre-wrap;
      }
      .prompt {
        font-weight: 600;
        margin: 0.5rem 0 0.85rem;
        white-space: pre-wrap;
      }
      .options-review {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
      }
      .option-review {
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        padding: 0.75rem 0.95rem;
      }
      .option-review.correct {
        background: var(--success-soft);
        border-color: #6ee7b7;
      }
      .option-review.wrong-selected {
        background: var(--danger-soft);
        border-color: #fda4af;
      }
      .opt-top {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
      }
      .opt-badges {
        display: flex;
        gap: 0.35rem;
      }
      .opt-exp {
        margin: 0.35rem 0 0;
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .essay-box {
        background: var(--surface-muted);
        padding: 1rem;
        border-radius: var(--radius-sm);
        white-space: pre-wrap;
      }
      .rubric-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 0.75rem;
        margin-top: 0.85rem;
      }
      .rubric-card {
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        padding: 0.85rem;
      }
      .rubric-head {
        display: flex;
        justify-content: space-between;
        margin-bottom: 0.35rem;
      }
      .general-exp {
        margin-top: 0.85rem;
        padding-top: 0.75rem;
        border-top: 1px solid var(--border);
        font-size: 0.9rem;
      }
      .study-tip {
        margin: 0.35rem 0 0;
        color: var(--primary);
        font-weight: 500;
      }
      .resources-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 1rem;
      }
      .resource-card {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        padding: 1rem;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        color: var(--text);
        text-decoration: none;
      }
      .resource-card:hover {
        border-color: var(--primary);
        background: var(--primary-soft);
      }
      .resource-card p {
        margin: 0;
        font-size: 0.85rem;
        color: var(--text-muted);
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

  protected readonly hasIncorrect = computed(
    () => this.review().correctCount < this.review().totalQuestions,
  );

  protected formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  }
}
