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
        <div class="auth-header">
          <span class="brand-mark">SP</span>
          <h1>Crear cuenta</h1>
          <p>Regístrate con correo (SMTP) o Google OAuth para guardar tus simulacros.</p>
        </div>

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
            <label for="reg-name">Nombre completo</label>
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
              placeholder="••••••••"
              autocomplete="new-password"
            />
          </div>

          <button type="submit" class="btn btn-primary full-width" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Creando cuenta...' : 'Registrarme' }}
          </button>
        </form>

        <div class="divider"><span>o regístrate con</span></div>

        <button
          type="button"
          class="btn btn-secondary full-width"
          [disabled]="loading()"
          (click)="registerWithGoogle()"
        >
          Continuar con Google OAuth
        </button>

        <p class="auth-footer">
          ¿Ya tienes cuenta? <a routerLink="/auth/login">Inicia sesión</a>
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
