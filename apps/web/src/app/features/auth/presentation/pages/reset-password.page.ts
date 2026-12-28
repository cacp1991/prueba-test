import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-wrapper">
      <div class="auth-card card">
        <a routerLink="/dashboard" class="wordmark-link">
          <span class="wordmark">saber<span class="plus">+</span></span>
        </a>
        <h1>Nueva contraseña</h1>
        <p class="subtitle">Define una nueva contraseña segura para tu cuenta.</p>

        @if (error(); as err) {
          <div class="alert alert-error" role="alert">{{ err }}</div>
        }
        @if (updated()) {
          <div class="alert alert-success" role="status">
            Contraseña actualizada correctamente.
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-field">
            <label for="reset-pass">Nueva contraseña (mínimo 8 caracteres)</label>
            <input
              id="reset-pass"
              type="password"
              formControlName="password"
              placeholder="Mínimo 8 caracteres"
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary full-width"
            [disabled]="loading() || form.invalid"
          >
            {{ loading() ? 'Guardando...' : 'Actualizar contraseña' }}
          </button>
        </form>

        <p class="back-link"><a routerLink="/auth/login">Ir al inicio de sesión</a></p>
      </div>
    </div>
  `,
  styles: [
    `
      .auth-wrapper {
        min-height: 100dvh;
        display: grid;
        place-items: center;
        padding: 24px;
        background: var(--background);
      }
      .auth-card {
        width: 100%;
        max-width: 440px;
        padding: 32px;
        border-radius: 14px;
        box-shadow: var(--shadow-dialog);
      }
      .wordmark-link {
        display: inline-flex;
        text-decoration: none;
        margin-bottom: 18px;
      }
      h1 {
        margin: 0 0 6px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.5px;
      }
      .subtitle {
        margin: 0 0 22px;
        color: var(--muted-foreground);
        font-size: 14px;
      }
      .full-width {
        width: 100%;
      }
      .back-link {
        margin: 18px 0 0;
        text-align: center;
        font-size: 13.5px;
      }
    `,
  ],
})
export class ResetPasswordPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly updated = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const result = await this.authService.updatePassword(this.form.getRawValue().password);
    this.loading.set(false);
    if (result.error) {
      this.error.set(result.error);
      return;
    }
    this.updated.set(true);
    setTimeout(() => void this.router.navigate(['/dashboard']), 1000);
  }
}
