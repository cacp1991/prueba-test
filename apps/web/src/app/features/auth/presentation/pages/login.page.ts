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
        <div class="auth-header">
          <span class="brand-mark">SP</span>
          <h1>Iniciar sesión</h1>
          <p>Accede a los 9 módulos de práctica Saber Pro y a tu historial.</p>
        </div>

        @if (!authService.isConfigured()) {
          <div class="alert alert-info">
            Configura <code>supabaseUrl</code> y <code>supabaseAnonKey</code> en
            <code>apps/web/src/environments/environment.development.ts</code> para habilitar el inicio
            de sesión.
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
              placeholder="••••••••"
              autocomplete="current-password"
            />
          </div>

          <div class="auth-row">
            <a routerLink="/auth/forgot-password">¿Olvidaste tu contraseña?</a>
          </div>

          <button type="submit" class="btn btn-primary full-width" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Ingresando...' : 'Ingresar con correo' }}
          </button>
        </form>

        <div class="divider"><span>o continúa con</span></div>

        <button
          type="button"
          class="btn btn-secondary full-width"
          [disabled]="loading()"
          (click)="loginWithGoogle()"
        >
          Continuar con Google OAuth
        </button>

        <p class="auth-footer">
          ¿Aún no tienes cuenta? <a routerLink="/auth/register">Regístrate gratis</a>
        </p>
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
        background: linear-gradient(135deg, #eef2ff 0%, #f8fafc 60%);
      }
      .auth-card {
        width: 100%;
        max-width: 440px;
        padding: 2rem;
        box-shadow: var(--shadow-md);
      }
      .auth-header {
        text-align: center;
        margin-bottom: 1.5rem;
      }
      .auth-header h1 {
        margin: 0.75rem 0 0.25rem;
        font-size: 1.5rem;
      }
      .auth-header p {
        margin: 0;
        color: var(--text-muted);
        font-size: 0.92rem;
      }
      .brand-mark {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: var(--primary);
        color: #ffffff;
        font-weight: 800;
      }
      .auth-row {
        display: flex;
        justify-content: flex-end;
        margin-bottom: 1rem;
        font-size: 0.85rem;
      }
      .full-width {
        width: 100%;
      }
      .divider {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin: 1.25rem 0;
        color: var(--text-muted);
        font-size: 0.82rem;
      }
      .divider::before,
      .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border);
      }
      .auth-footer {
        margin: 1.25rem 0 0;
        text-align: center;
        font-size: 0.9rem;
        color: var(--text-muted);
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

    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
    await this.router.navigateByUrl(returnUrl);
  }

  protected async loginWithGoogle(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    const result = await this.authService.signInWithGoogle();
    if (result.error) {
      this.error.set(result.error);
      this.loading.set(false);
    }
  }
}
