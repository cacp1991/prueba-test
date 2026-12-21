import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/services/auth.service';

@Component({
  selector: 'app-oauth-callback-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="callback-box">
      <p>Completando autenticación...</p>
    </div>
  `,
  styles: [
    `
      .callback-box {
        min-height: 100vh;
        display: grid;
        place-items: center;
        color: var(--text-muted);
      }
    `,
  ],
})
export class OAuthCallbackPage implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  async ngOnInit(): Promise<void> {
    await this.authService.ensureInitialized();
    const target = this.authService.isAuthenticated() ? '/dashboard' : '/auth/login';
    await this.router.navigate([target]);
  }
}
