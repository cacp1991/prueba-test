import {
  ChangeDetectionStrategy,
  Component,
  effect,
  type ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';

let mermaidInitialized = false;
let renderCounter = 0;

/**
 * Renderiza diagramas Mermaid.js de forma perezosa (`import('mermaid')`) con
 * `securityLevel: 'strict'`. Si el entorno no soporta SVG o la sintaxis falla,
 * muestra el código fuente de forma legible como respaldo.
 */
@Component({
  selector: 'app-stimulus-mermaid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mermaid-card">
      <div #container class="mermaid-svg" [class.hidden]="fallback()"></div>
      @if (fallback()) {
        <pre class="mermaid-fallback"><code>{{ code() }}</code></pre>
      }
    </div>
  `,
  styles: `
    .mermaid-card {
      margin: 0.9rem 0;
      padding: 0.85rem;
      border: 1px solid var(--border-subtle, #e2e8f0);
      border-radius: 12px;
      background: #ffffff;
      overflow-x: auto;
    }

    .mermaid-svg :global(svg) {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
    }

    .mermaid-svg.hidden {
      display: none;
    }

    .mermaid-fallback {
      margin: 0;
      font-size: 0.8rem;
      line-height: 1.45;
      color: var(--text-secondary, #334155);
      white-space: pre-wrap;
      word-break: break-word;
    }
  `,
})
export class StimulusMermaidComponent {
  readonly code = input.required<string>();
  protected readonly fallback = signal(false);
  private readonly container = viewChild<ElementRef<HTMLDivElement>>('container');

  constructor() {
    effect(() => {
      const diagramCode = this.code();
      const host = this.container()?.nativeElement;
      if (!host || !diagramCode.trim()) {
        return;
      }
      void this.renderDiagram(diagramCode, host);
    });
  }

  private async renderDiagram(diagramCode: string, host: HTMLDivElement): Promise<void> {
    try {
      const mermaidModule = await import('mermaid');
      const mermaid = mermaidModule.default;
      if (!mermaidInitialized) {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'neutral',
        });
        mermaidInitialized = true;
      }

      renderCounter += 1;
      const renderId = `saber-mermaid-${renderCounter}`;
      const { svg } = await mermaid.render(renderId, diagramCode);
      host.innerHTML = svg;
      this.fallback.set(false);
    } catch {
      host.textContent = '';
      this.fallback.set(true);
    }
  }
}
