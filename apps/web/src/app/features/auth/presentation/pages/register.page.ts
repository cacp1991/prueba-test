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
          Continuar con Google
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
