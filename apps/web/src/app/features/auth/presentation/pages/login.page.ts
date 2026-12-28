import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-login-page',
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
        <h1>Qué bueno verte de nuevo.</h1>
        <p class="auth-lead">Guarda tu progreso y practica a tu ritmo.</p>

        @if (!authService.isConfigured()) {
          <div class="alert alert-info">
            Configura <code>supabaseUrl</code> y <code>supabaseAnonKey</code> en
            <code>apps/web/src/environments/environment.development.ts</code> para habilitar el
            inicio de sesión.
          </div>
        }

        @if (error(); as err) {
          <div class="alert alert-error" role="alert">{{ err }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-field">
            <label for="login-email">Correo electrónico</label>
            <input
              id="login-email"
              type="email"
              formControlName="email"
              placeholder="tu@correo.com"
              autocomplete="email"
            />
          </div>

          <div class="form-field">
            <label for="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              formControlName="password"
              placeholder="Mínimo 8 caracteres"
              autocomplete="current-password"
            />
          </div>

          <div class="auth-row">
            <a routerLink="/auth/forgot-password">¿Olvidaste tu contraseña?</a>
          </div>

          <button
            type="submit"
            class="btn btn-primary full-width"
            [disabled]="loading() || form.invalid"
          >
            {{ loading() ? 'Ingresando...' : 'Iniciar sesión' }}
          </button>
        </form>

        <div class="divider"><span>o continúa con</span></div>

        <button
          type="button"
          class="btn btn-outline full-width"
          [disabled]="loading()"
          (click)="loginWithGoogle()"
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
          ¿Aún no tienes una cuenta? <a routerLink="/auth/register">Registrarse</a>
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
      .auth-row {
        display: flex;
        justify-content: flex-end;
        margin-bottom: 14px;
        font-size: 13px;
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
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  protected readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);

    const { email, password } = this.form.getRawValue();
    const result = await this.authService.signInWithEmail(email, password);
    this.loading.set(false);

    if (result.error) {
      this.error.set(result.error);
      return;
    }

    const returnUrl = this.authService.sanitizeReturnUrl(
      this.route.snapshot.queryParamMap.get('returnUrl'),
    );
    await this.router.navigateByUrl(returnUrl);
  }

  protected async loginWithGoogle(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? undefined;
    const result = await this.authService.signInWithGoogle(returnUrl);
    if (result.error) {
      this.error.set(result.error);
      this.loading.set(false);
    }
  }
}
