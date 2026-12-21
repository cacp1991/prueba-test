import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GetSystemStatusUseCase } from '../../application/use-cases/get-system-status.use-case';
import type { SystemStatus } from '../../domain/models/system-status.model';

@Component({
  selector: 'app-home-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="container">
      <h1>Angular + NestJS + Supabase</h1>
      <p>Modular monolith with Clean Architecture ready to build.</p>

      <section class="status-card">
        <button type="button" (click)="checkApi()" [disabled]="loading()">
          {{ loading() ? 'Checking API...' : 'Check API Health' }}
        </button>

        @if (status(); as s) {
          <dl>
            <dt>Status</dt>
            <dd>{{ s.status }}</dd>
            <dt>Service</dt>
            <dd>{{ s.service }}</dd>
            <dt>Environment</dt>
            <dd>{{ s.environment }}</dd>
            <dt>Database</dt>
            <dd>{{ s.database }}</dd>
          </dl>
        }

        @if (error(); as err) {
          <p class="error">{{ err }}</p>
        }
      </section>
    </main>
  `,
  styles: [
    `
      .container {
        max-width: 720px;
        margin: 4rem auto;
        padding: 0 1.5rem;
        font-family: system-ui, sans-serif;
      }
      .status-card {
        margin-top: 2rem;
        padding: 1.5rem;
        border: 1px solid #d0d7de;
        border-radius: 8px;
      }
      button {
        padding: 0.6rem 1.2rem;
        border-radius: 6px;
        border: none;
        background: #0969da;
        color: #fff;
        font-weight: 600;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      dl {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 0.5rem 1.5rem;
        margin-top: 1.25rem;
      }
      dt {
        font-weight: 600;
      }
      .error {
        margin-top: 1rem;
        color: #cf222e;
      }
    `,
  ],
})
export class HomePage {
  private readonly getSystemStatus = inject(GetSystemStatusUseCase);

  protected readonly loading = signal(false);
  protected readonly status = signal<SystemStatus | null>(null);
  protected readonly error = signal<string | null>(null);

  protected async checkApi(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const result = await this.getSystemStatus.execute();
      this.status.set(result);
    } catch {
      this.error.set('Could not reach API. Make sure NestJS is running on port 3000.');
    } finally {
      this.loading.set(false);
    }
  }
}
