import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-forgot-password-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-wrapper">
      <div class="auth-card card">
        <h1>Recuperar contraseña</h1>
        <p class="subtitle">Te enviaremos un enlace SMTP para restablecer tu acceso.</p>

        @if (error(); as err) {
          <div class="alert alert-error" role="alert">{{ err }}</div>
        }
        @if (sent()) {
          <div class="alert alert-success" role="status">
            Revisa tu correo electrónico. Hemos enviado las instrucciones para crear una nueva
            contraseña.
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-field">
            <label for="forgot-email">Correo electrónico</label>
            <input id="forgot-email" type="email" formControlName="email" placeholder="tu@correo.com" />
          </div>

          <button type="submit" class="btn btn-primary full-width" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Enviando...' : 'Enviar enlace de recuperación' }}
          </button>
        </form>

        <p class="back-link"><a routerLink="/auth/login">Volver al inicio de sesión</a></p>
      </div>
    </div>
  `,
  styles: [
    `
      .auth-wrapper {
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 1.5rem;
      }
      .auth-card {
        width: 100%;
        max-width: 420px;
        padding: 2rem;
      }
      h1 {
        margin: 0 0 0.25rem;
        font-size: 1.4rem;
      }
      .subtitle {
        margin: 0 0 1.25rem;
        color: var(--text-muted);
        font-size: 0.92rem;
      }
      .full-width {
        width: 100%;
      }
      .back-link {
        margin: 1rem 0 0;
        text-align: center;
        font-size: 0.9rem;
      }
    `,
  ],
})
export class ForgotPasswordPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    const { email } = this.form.getRawValue();
    const result = await this.authService.sendPasswordReset(email);
    this.loading.set(false);
    if (result.error) {
      this.error.set(result.error);
      return;
    }
    this.sent.set(true);
  }
}
