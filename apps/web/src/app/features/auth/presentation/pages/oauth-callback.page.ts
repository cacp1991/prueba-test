import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-oauth-callback-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="callback-wrapper">
      <div class="callback-card card">
        @if (error(); as err) {
          <h1>No se pudo iniciar sesión</h1>
          <div class="alert alert-error" role="alert">{{ err }}</div>
          <a routerLink="/auth/login" class="btn btn-primary full-width">
            Volver a iniciar sesión
          </a>
        } @else {
          <div class="spinner" aria-hidden="true"></div>
          <h1>Completando autenticación...</h1>
          <p class="callback-lead">Estamos validando tu cuenta de Google.</p>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .callback-wrapper {
        min-height: 100dvh;
        display: grid;
        place-items: center;
        padding: 24px;
        background: var(--background);
      }
      .callback-card {
        width: 100%;
        max-width: 440px;
        padding: 32px;
        border-radius: 14px;
        box-shadow: var(--shadow-dialog);
        text-align: center;
      }
      .callback-card h1 {
        margin: 0 0 10px;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.4px;
      }
      .callback-lead {
        margin: 0;
        font-size: 14px;
        color: var(--muted-foreground);
      }
      .spinner {
        width: 32px;
        height: 32px;
        margin: 0 auto 16px;
        border: 3px solid var(--border);
        border-top-color: var(--primary, #2563eb);
        border-radius: 50%;
        animation: callback-spin 0.8s linear infinite;
      }
      .full-width {
        width: 100%;
        margin-top: 16px;
      }
      @keyframes callback-spin {
        to {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class OAuthCallbackPage implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const result = await this.authService.completeOAuthCallback(
      window.location.search,
      window.location.hash,
    );
    if (result.error) {
      this.error.set(result.error);
      return;
    }
    await this.router.navigateByUrl(result.returnUrl, { replaceUrl: true });
  }
}
