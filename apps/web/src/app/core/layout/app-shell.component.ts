import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/services/auth.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a routerLink="/dashboard" class="brand">
          <span class="brand-mark">SP</span>
          <span>Saber Pro Simulator</span>
        </a>

        <nav class="nav-links" aria-label="Navegación principal">
          <a routerLink="/dashboard" routerLinkActive="active">9 Módulos</a>
          <a routerLink="/history" routerLinkActive="active">Historial</a>
        </nav>

        <div class="user-actions">
          @if (authService.user(); as user) {
            <span class="user-email">{{ user.email }}</span>
          }
          <button type="button" class="btn btn-secondary" (click)="logout()">
            Cerrar sesión
          </button>
        </div>
      </div>
    </header>

    <main>
      <router-outlet />
    </main>
  `,
  styles: [
    `
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
      }
      .topbar-inner {
        max-width: 1200px;
        margin: 0 auto;
        padding: 0.75rem 1.25rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 0.6rem;
        font-weight: 700;
        color: var(--text);
        text-decoration: none;
      }
      .brand-mark {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: var(--primary);
        color: #ffffff;
        font-size: 0.85rem;
      }
      .nav-links {
        display: flex;
        gap: 0.5rem;
      }
      .nav-links a {
        padding: 0.45rem 0.9rem;
        border-radius: 8px;
        color: var(--text-muted);
        font-weight: 600;
        font-size: 0.9rem;
        text-decoration: none;
      }
      .nav-links a.active,
      .nav-links a:hover {
        background: var(--primary-soft);
        color: var(--primary);
      }
      .user-actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }
      .user-email {
        font-size: 0.85rem;
        color: var(--text-muted);
        max-width: 220px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (max-width: 640px) {
        .user-email {
          display: none;
        }
      }
    `,
  ],
})
export class AppShellComponent {
  protected readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected async logout(): Promise<void> {
    await this.authService.signOut();
    await this.router.navigate(['/auth/login']);
  }
}
