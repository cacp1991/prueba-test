import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-wrapper">
      <div class="auth-card card">
        <a routerLink="/dashboard" class="wordmark-link">
          <span class="wordmark">saber<span class="plus">+</span></span>
        </a>
        <span class="eyebrow auth-eyebrow">TU SIGUIENTE PASO</span>
        <h1>Empieza tu camino.</h1>
        <p class="auth-lead">
          Crea tu cuenta para guardar tu progreso, historial y reportes en PDF.
        </p>

        @if (error(); as err) {
          <div class="alert alert-error" role="alert">{{ err }}</div>
        }

        @if (confirmationSent()) {
          <div class="alert alert-success" role="status">
            Te enviamos un correo de verificación. Revisa tu bandeja de entrada para activar tu
            cuenta antes de iniciar sesión.
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-field">
            <label for="reg-name">Nombre</label>
            <input
              id="reg-name"
              type="text"
              formControlName="fullName"
              placeholder="Ej. María Gómez"
              autocomplete="name"
            />
          </div>

          <div class="form-field">
            <label for="reg-email">Correo electrónico</label>
            <input
              id="reg-email"
              type="email"
              formControlName="email"
              placeholder="tu@correo.com"
              autocomplete="email"
            />
          </div>

          <div class="form-field">
            <label for="reg-password">Contraseña (mínimo 8 caracteres)</label>
            <input
              id="reg-password"
              type="password"
              formControlName="password"
              placeholder="Mínimo 8 caracteres"
              autocomplete="new-password"
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary full-width"
            [disabled]="loading() || form.invalid"
          >
            {{ loading() ? 'Creando cuenta...' : 'Crear mi cuenta' }}
          </button>
        </form>

        <div class="divider"><span>o regístrate con</span></div>

        <button
          type="button"
          class="btn btn-outline full-width"
          [disabled]="loading()"
          (click)="registerWithGoogle()"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span>Continuar con Google</span>
        </button>

        <p class="auth-footer">
          ¿Ya tienes una cuenta? <a routerLink="/auth/login">Iniciar sesión</a>
        </p>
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
      .auth-eyebrow {
        display: flex;
        margin-bottom: 8px;
      }
      .auth-card h1 {
        margin: 0 0 6px;
        font-size: 26px;
        font-weight: 700;
        letter-spacing: -0.6px;
      }
      .auth-lead {
        margin: 0 0 22px;
        font-size: 14px;
        color: var(--muted-foreground);
      }
      .full-width {
        width: 100%;
      }
      .divider {
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 18px 0;
        color: var(--muted-foreground);
        font-size: 12px;
      }
      .divider::before,
      .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border);
      }
      .auth-footer {
        margin: 18px 0 0;
        text-align: center;
        font-size: 13.5px;
        color: var(--muted-foreground);
      }
      .auth-footer a {
        color: var(--foreground);
        font-weight: 600;
      }
    `,
  ],
})
export class RegisterPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmationSent = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    this.confirmationSent.set(false);

    const { fullName, email, password } = this.form.getRawValue();
    const result = await this.authService.signUpWithEmail(fullName, email, password);
    this.loading.set(false);

    if (result.error) {
      this.error.set(result.error);
      return;
    }

    if (result.requiresConfirmation) {
      this.confirmationSent.set(true);
      this.form.reset();
    } else {
      await this.router.navigate(['/dashboard']);
    }
  }

  protected async registerWithGoogle(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    const result = await this.authService.signInWithGoogle();
    if (result.error) {
      this.error.set(result.error);
      this.loading.set(false);
    }
  }
}
