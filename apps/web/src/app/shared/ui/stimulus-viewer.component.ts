import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { AttemptStimulusDto } from '@app/shared';
import { cleanDisplayText, parseStimulusBlocks } from '../utils/stimulus-blocks.util';
import { StimulusChartComponent } from './stimulus-chart.component';
import { StimulusMermaidComponent } from './stimulus-mermaid.component';

/**
 * Componente reutilizable que renderiza un estímulo completo (imagen opcional de
 * Wikimedia Commons, párrafos, tablas con gráficos Chart.js, diagramas Mermaid.js
 * y cita bibliográfica) en tanto la vista de examen como la de revisión.
 */
@Component({
  selector: 'app-stimulus-viewer',
  standalone: true,
  imports: [StimulusChartComponent, StimulusMermaidComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let st = stimulus();
    <h2 class="reading-title">{{ cleanText(st.title) }}</h2>

    @if (safeImageUrl(); as imgUrl) {
      <figure class="stimulus-figure">
        <img
          [src]="imgUrl"
          [alt]="st.mediaMetadata?.imageAlt || cleanText(st.title)"
          loading="lazy"
          referrerpolicy="no-referrer"
        />
        @if (st.mediaMetadata?.imageCaption; as caption) {
          <figcaption>{{ caption }}</figcaption>
        }
      </figure>
    }

    <div class="reading-body">
      @for (block of blocks(); track $index) {
        @if (block.type === 'text') {
          <p class="reading-text">{{ block.content }}</p>
        } @else if (block.type === 'mermaid') {
          <app-stimulus-mermaid [code]="block.code" />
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
  `,
  styles: `
    .reading-title {
      margin: 0 0 0.85rem;
      font-size: 1.15rem;
      line-height: 1.35;
      color: var(--text-primary, #0f172a);
    }

    .stimulus-figure {
      margin: 0 0 1rem;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--border-subtle, #e2e8f0);
      background: #f8fafc;
    }

    .stimulus-figure img {
      width: 100%;
      max-height: 280px;
      object-fit: cover;
      display: block;
    }

    .stimulus-figure figcaption {
      padding: 0.45rem 0.7rem;
      font-size: 0.76rem;
      color: var(--text-muted, #64748b);
    }

    .reading-body {
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }

    .reading-text {
      margin: 0;
      font-size: 0.94rem;
      line-height: 1.65;
      color: var(--text-secondary, #334155);
      white-space: pre-line;
    }

    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--border-subtle, #e2e8f0);
      border-radius: 10px;
      background: #ffffff;
    }

    .stimulus-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }

    .stimulus-table th,
    .stimulus-table td {
      padding: 0.55rem 0.7rem;
      text-align: left;
      border-bottom: 1px solid var(--border-subtle, #e2e8f0);
    }

    .stimulus-table thead th {
      font-weight: 600;
      background: #f8fafc;
      color: var(--text-primary, #0f172a);
    }

    .stimulus-table tbody tr:last-child td {
      border-bottom: none;
    }

    .reading-citation {
      margin: 1rem 0 0;
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle, #e2e8f0);
      font-size: 0.78rem;
      color: var(--text-muted, #64748b);
    }
  `,
})
export class StimulusViewerComponent {
  readonly stimulus = input.required<AttemptStimulusDto>();

  protected readonly blocks = computed(() => parseStimulusBlocks(this.stimulus().bodyMarkdown));
  protected readonly safeImageUrl = computed(() => {
    const url = this.stimulus().mediaMetadata?.imageUrl;
    return typeof url === 'string' && url.startsWith('https://') ? url : null;
  });

  protected cleanText(raw: string): string {
    return cleanDisplayText(raw);
  }
}
