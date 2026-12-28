import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import type { ExamModuleSummaryDto } from '@app/shared';
import { AuthService, type ProfileAvatarKey } from '../auth/services/auth.service';
import { SaberIconComponent } from '../../shared/ui/saber-icon.component';
import { NavigationUiService } from './navigation-ui.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, ReactiveFormsModule, FormsModule, SaberIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell-root">
      <header class="topbar">
        <div class="topbar-brand">
          <button
            type="button"
            class="icon-btn"
            aria-label="Abrir menú de materias"
            (click)="ui.openDrawer()"
          >
            <app-saber-icon name="menu" [size]="20" />
          </button>

          <a routerLink="/dashboard" class="wordmark-link" aria-label="Inicio saber+">
            <span class="wordmark">saber<span class="plus">+</span></span>
          </a>

          <span class="brand-divider" aria-hidden="true"></span>
          <span class="brand-tagline">Un paso más cerca.</span>
        </div>

        <div class="topbar-actions">
          <span class="prep-tag">
            <app-saber-icon name="graduation-cap" [size]="16" />
            <span>Preparación Saber Pro</span>
          </span>

          @if (authService.isAuthenticated()) {
            <button
              type="button"
              class="profile-pill"
              aria-label="Editar mi perfil"
              (click)="openProfileModal()"
            >
              <span class="avatar-circle">
                <app-saber-icon [name]="avatarIconName()" [size]="14" />
              </span>
              <span class="profile-name">{{ authService.displayName() }}</span>
            </button>

            <button
              type="button"
              class="icon-btn"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              (click)="logout()"
            >
              <app-saber-icon name="log-out" [size]="18" />
            </button>
          } @else {
            <button type="button" class="btn btn-ghost" (click)="openAuthModal('login')">
              Iniciar sesión
            </button>
            <button type="button" class="btn btn-primary" (click)="openAuthModal('register')">
              <span>Registrarse</span>
              <app-saber-icon name="arrow-right" [size]="15" />
            </button>
          }
        </div>
      </header>

      <main class="shell-main">
        <router-outlet />
      </main>

      <footer class="site-footer">
        <div class="footer-row">
          <span class="wordmark footer-wordmark">saber<span class="plus">+</span></span>
          <span class="footer-center">Hecho para aprender. Diseñado para avanzar.</span>
          <span class="footer-right">
            Práctica académica independiente · No es un sitio oficial del Icfes.
          </span>
        </div>
        <p class="footer-note">
          Contenido original elaborado para fines académicos y de preparación Saber Pro.
        </p>
      </footer>
    </div>

    <!-- Left Slide-Over Drawer ("Materias") -->
    @if (ui.drawerOpen()) {
      <div
        class="drawer-backdrop"
        role="presentation"
        (click)="ui.closeDrawer()"
      >
        <aside
          class="drawer-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de materias"
          tabindex="-1"
          (click)="$event.stopPropagation()"
          (keydown.escape)="ui.closeDrawer()"
        >
          <div class="drawer-header">
            <button
              type="button"
              class="dialog-close"
              aria-label="Cerrar menú"
              (click)="ui.closeDrawer()"
            >
              <app-saber-icon name="x" [size]="18" />
            </button>
            <h2>Tu camino empieza aquí.</h2>
            <p>Elige una materia para practicar.</p>
          </div>

          <nav class="drawer-list" aria-label="Las 9 materias">
            @for (mod of ui.modules(); track mod.id) {
              <button
                type="button"
                class="drawer-item"
                (click)="ui.requestStartModule(mod)"
              >
                <span class="drawer-item-left">
                  <app-saber-icon [name]="mod.icon" [size]="18" />
                  <span class="drawer-item-name">{{ mod.name }}</span>
                </span>
                <app-saber-icon name="chevron-right" [size]="16" />
              </button>
            } @empty {
              <p class="drawer-empty">Cargando materias...</p>
            }
          </nav>

          <div class="drawer-footer">
            <span>Paso a paso, pregunta a pregunta.</span>
          </div>
        </aside>
      </div>
    }

    <!-- Start / Resume Confirmation Dialog -->
    @if (ui.selectedModuleForStart(); as mod) {
      <div
        class="modal-backdrop"
        role="presentation"
        (click)="ui.closeStartDialog()"
      >
        <div
          class="dialog-card start-dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-labelledby]="'start-title-' + mod.slug"
          (click)="$event.stopPropagation()"
          (keydown.escape)="ui.closeStartDialog()"
        >
          <button
            type="button"
            class="dialog-close"
            aria-label="Cerrar"
            (click)="ui.closeStartDialog()"
          >
            <app-saber-icon name="x" [size]="18" />
          </button>

          <div class="icon-tile start-icon" [class]="'icon-tile start-icon tone-' + toneIndex(mod.sortOrder)">
            <app-saber-icon [name]="mod.icon" [size]="22" />
          </div>

          <h2 class="dialog-title" [id]="'start-title-' + mod.slug">{{ mod.name }}</h2>
          <p class="dialog-desc">
            ¿Deseas empezar la prueba? Tienes {{ mod.defaultDurationMinutes }} minutos en total para
            responder {{ questionLabel(mod) }}. El tiempo continúa si sales de la página.
          </p>

          <div class="start-meta-row">
            <span class="meta-item">
              <app-saber-icon name="clock" [size]="15" />
              <span>{{ mod.defaultDurationMinutes }} minutos</span>
            </span>
            <span class="meta-item">
              <app-saber-icon name="pen-line" [size]="15" />
              <span>{{ questionLabel(mod) }}</span>
            </span>
          </div>

          <p class="dialog-hint">
            Al validar verás la clave y una explicación de cada respuesta.
            @if (mod.activeAttemptId) {
              <strong class="resume-note">
                Tienes un intento en curso; se retomará con el tiempo restante.
              </strong>
            }
          </p>

          @if (!authService.isAuthenticated()) {
            <div class="guest-banner">
              Inicia sesión o regístrate para guardar tu progreso.
            </div>
          }

          <div class="dialog-actions">
            <button type="button" class="btn btn-outline" (click)="ui.closeStartDialog()">
              No, por ahora
            </button>
            <button
              type="button"
              class="btn btn-primary"
              (click)="confirmStartModule(mod)"
            >
              <span>{{ mod.activeAttemptId ? 'Retomar prueba' : 'Sí, empezar' }}</span>
              <app-saber-icon name="arrow-right" [size]="15" />
            </button>
          </div>

          @if (authService.isAuthenticated() && mod.activeAttemptId) {
            <button
              type="button"
              class="new-attempt-link"
              (click)="startFreshAttempt(mod)"
            >
              Iniciar una nueva prueba aleatoria
            </button>
          }
        </div>
      </div>
    }

    <!-- Auth Modal (Login / Register) -->
    @if (ui.authModalMode(); as mode) {
      <div
        class="modal-backdrop"
        role="presentation"
        (click)="ui.closeAuth()"
      >
        <div
          class="dialog-card auth-dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          aria-labelledby="auth-modal-title"
          (click)="$event.stopPropagation()"
          (keydown.escape)="ui.closeAuth()"
        >
          <button
            type="button"
            class="dialog-close"
            aria-label="Cerrar"
            (click)="ui.closeAuth()"
          >
            <app-saber-icon name="x" [size]="18" />
          </button>

          <span class="eyebrow">TU SIGUIENTE PASO</span>
          <h2 id="auth-modal-title" class="dialog-title auth-title">
            {{ mode === 'login' ? 'Qué bueno verte de nuevo.' : 'Empieza tu camino.' }}
          </h2>
          <p class="dialog-desc">
            {{
              mode === 'login'
                ? 'Guarda tu progreso y practica a tu ritmo.'
                : 'Crea tu cuenta para guardar resultados, historial y reportes PDF.'
            }}
          </p>

          @if (authError(); as err) {
            <div class="alert alert-error" role="alert">{{ err }}</div>
          }

          @if (authSuccess(); as msg) {
            <div class="alert alert-success" role="status">{{ msg }}</div>
          }

          @if (mode === 'login') {
            <form [formGroup]="loginForm" (ngSubmit)="submitLogin()">
              <div class="form-field">
                <label for="modal-login-email">Correo electrónico</label>
                <input
                  id="modal-login-email"
                  type="email"
                  formControlName="email"
                  placeholder="tu@correo.com"
                  autocomplete="email"
                />
              </div>
              <div class="form-field">
                <label for="modal-login-password">Contraseña</label>
                <input
                  id="modal-login-password"
                  type="password"
                  formControlName="password"
                  placeholder="Mínimo 8 caracteres"
                  autocomplete="current-password"
                />
              </div>

              <button
                type="submit"
                class="btn btn-primary full-width"
                [disabled]="authLoading() || loginForm.invalid"
              >
                {{ authLoading() ? 'Ingresando...' : 'Iniciar sesión' }}
              </button>
            </form>
          } @else {
            <form [formGroup]="registerForm" (ngSubmit)="submitRegister()">
              <div class="form-field">
                <label for="modal-reg-name">Nombre</label>
                <input
                  id="modal-reg-name"
                  type="text"
                  formControlName="fullName"
                  placeholder="Tu nombre"
                  autocomplete="name"
                />
              </div>
              <div class="form-field">
                <label for="modal-reg-email">Correo electrónico</label>
                <input
                  id="modal-reg-email"
                  type="email"
                  formControlName="email"
                  placeholder="tu@correo.com"
                  autocomplete="email"
                />
              </div>
              <div class="form-field">
                <label for="modal-reg-password">Contraseña</label>
                <input
                  id="modal-reg-password"
                  type="password"
                  formControlName="password"
                  placeholder="Mínimo 8 caracteres"
                  autocomplete="new-password"
                />
              </div>

              <button
                type="submit"
                class="btn btn-primary full-width"
                [disabled]="authLoading() || registerForm.invalid"
              >
                {{ authLoading() ? 'Creando cuenta...' : 'Crear mi cuenta' }}
              </button>
            </form>
          }

          <div class="auth-divider"><span>o continúa con</span></div>

          <button
            type="button"
            class="btn btn-outline full-width"
            [disabled]="authLoading()"
            (click)="continueWithGoogle()"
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

          <p class="auth-switch">
            @if (mode === 'login') {
              ¿Aún no tienes una cuenta?
              <button type="button" class="text-link-btn" (click)="openAuthModal('register')">
                Registrarse
              </button>
            } @else {
              ¿Ya tienes una cuenta?
              <button type="button" class="text-link-btn" (click)="openAuthModal('login')">
                Iniciar sesión
              </button>
            }
          </p>
        </div>
      </div>
    }

    <!-- Profile Modal -->
    @if (ui.profileModalOpen()) {
      <div
        class="modal-backdrop"
        role="presentation"
        (click)="ui.closeProfile()"
      >
        <div
          class="dialog-card profile-dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          aria-labelledby="profile-modal-title"
          (click)="$event.stopPropagation()"
          (keydown.escape)="ui.closeProfile()"
        >
          <button
            type="button"
            class="dialog-close"
            aria-label="Cerrar"
            (click)="ui.closeProfile()"
          >
            <app-saber-icon name="x" [size]="18" />
          </button>

          <h2 id="profile-modal-title" class="dialog-title">Tu perfil</h2>
          <p class="dialog-desc">Haz que este espacio sea tuyo.</p>

          @if (profileError(); as err) {
            <div class="alert alert-error" role="alert">{{ err }}</div>
          }

          <div class="form-field">
            <label for="profile-name-input">Nombre</label>
            <input
              id="profile-name-input"
              type="text"
              [(ngModel)]="profileNameDraft"
              placeholder="Tu nombre"
            />
          </div>

          <div class="form-field">
            <span class="avatar-label">Elige tu avatar</span>
            <div class="avatar-options" role="radiogroup" aria-label="Opciones de avatar">
              @for (av of avatarOptions; track av.key) {
                <button
                  type="button"
                  class="avatar-choice"
                  [class.selected]="profileAvatarDraft() === av.key"
                  [attr.aria-label]="av.label"
                  (click)="profileAvatarDraft.set(av.key)"
                >
                  <app-saber-icon [name]="av.icon" [size]="20" />
                </button>
              }
            </div>
          </div>

          <button
            type="button"
            class="btn btn-primary full-width"
            [disabled]="profileSaving()"
            (click)="saveProfile()"
          >
            {{ profileSaving() ? 'Guardando...' : 'Guardar perfil' }}
          </button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .shell-root {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        background: var(--background);
      }
      .shell-main {
        flex: 1;
      }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 30;
        height: 88px;
        padding: 0 4.5%;
        background: var(--card);
        border-bottom: 1px solid var(--border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
      }
      .topbar-brand {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
      }
      .wordmark-link {
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      }
      .wordmark-link:hover {
        text-decoration: none;
      }
      .brand-divider {
        width: 1px;
        height: 22px;
        background: var(--border);
      }
      .brand-tagline {
        font-size: 13.5px;
        color: var(--muted-foreground);
        white-space: nowrap;
      }
      .topbar-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;
      }
      .prep-tag {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        color: var(--muted-foreground);
        margin-right: 8px;
      }
      .icon-btn {
        width: 38px;
        height: 38px;
        border-radius: 9px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--foreground);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .icon-btn:hover {
        background: var(--muted);
      }
      .profile-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 38px;
        padding: 0 14px 0 6px;
        border-radius: 999px;
        border: 1px solid var(--border);
        background: var(--card);
        color: var(--foreground);
        font-size: 13.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .profile-pill:hover {
        background: var(--muted);
      }
      .avatar-circle {
        width: 26px;
        height: 26px;
        border-radius: 999px;
        background: var(--secondary);
        color: var(--primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .profile-name {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      /* Footer */
      .site-footer {
        width: 100%;
        max-width: 1112px;
        margin: 0 auto;
        border-top: 1px solid var(--border);
        padding: 26px 24px 28px;
      }
      .footer-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
      }
      .footer-wordmark {
        font-size: 20px;
        letter-spacing: -1px;
      }
      .footer-center,
      .footer-right {
        font-size: 11.5px;
        color: var(--muted-foreground);
      }
      .footer-note {
        margin: 14px 0 0;
        font-size: 10.5px;
        color: var(--muted-foreground);
      }
      /* Drawer */
      .drawer-backdrop {
        position: fixed;
        inset: 0;
        z-index: 55;
        background: rgba(29, 44, 40, 0.28);
        display: flex;
      }
      .drawer-panel {
        width: min(350px, 90vw);
        height: 100dvh;
        background: var(--background);
        border-right: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        box-shadow: var(--shadow-dialog);
      }
      .drawer-header {
        position: relative;
        padding: 36px 24px 18px;
        flex-shrink: 0;
      }
      .drawer-header h2 {
        margin: 0 28px 6px 0;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.6px;
        line-height: 1.25;
      }
      .drawer-header p {
        margin: 0;
        font-size: 13.5px;
        color: var(--muted-foreground);
      }
      .drawer-list {
        flex: 1;
        overflow-y: auto;
        padding: 8px 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .drawer-item {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 13px 12px;
        border: none;
        border-radius: 10px;
        background: transparent;
        color: var(--foreground);
        font-size: 14px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .drawer-item:hover {
        background: var(--secondary);
        color: var(--primary);
      }
      .drawer-item-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .drawer-item-name {
        line-height: 1.35;
      }
      .drawer-empty {
        padding: 16px;
        font-size: 13.5px;
        color: var(--muted-foreground);
      }
      .drawer-footer {
        flex-shrink: 0;
        padding: 16px 24px 20px;
        border-top: 1px solid var(--border);
        font-size: 12px;
        color: var(--muted-foreground);
      }
      /* Dialogs */
      .start-icon {
        margin-bottom: 18px;
      }
      .dialog-title {
        margin: 0 0 8px;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: -0.6px;
        line-height: 1.25;
      }
      .auth-title {
        margin-top: 8px;
      }
      .dialog-desc {
        margin: 0 0 18px;
        font-size: 14px;
        color: var(--muted-foreground);
        line-height: 1.6;
      }
      .start-meta-row {
        display: flex;
        align-items: center;
        gap: 20px;
        padding: 14px 0;
        margin-bottom: 16px;
        border-top: 1px solid var(--border);
        border-bottom: 1px solid var(--border);
        font-size: 13.5px;
        color: var(--foreground);
      }
      .meta-item {
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }
      .dialog-hint {
        margin: 0 0 18px;
        font-size: 13.5px;
        color: var(--muted-foreground);
        line-height: 1.55;
      }
      .resume-note {
        display: block;
        margin-top: 6px;
        color: var(--primary);
        font-weight: 600;
      }
      .guest-banner {
        padding: 11px 14px;
        margin-bottom: 20px;
        border-radius: 10px;
        background: var(--secondary);
        color: var(--primary);
        font-size: 13px;
        font-weight: 500;
      }
      .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
      }
      .new-attempt-link {
        display: block;
        margin: 14px 0 0 auto;
        border: none;
        background: transparent;
        color: var(--muted-foreground);
        font-size: 12.5px;
        text-decoration: underline;
        cursor: pointer;
      }
      .new-attempt-link:hover {
        color: var(--primary);
      }
      .full-width {
        width: 100%;
      }
      .auth-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 18px 0;
        color: var(--muted-foreground);
        font-size: 12px;
      }
      .auth-divider::before,
      .auth-divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border);
      }
      .auth-switch {
        margin: 18px 0 0;
        text-align: center;
        font-size: 13px;
        color: var(--muted-foreground);
      }
      .text-link-btn {
        border: none;
        background: transparent;
        color: var(--foreground);
        font-weight: 600;
        font-size: 13px;
        cursor: pointer;
        padding: 0 2px;
      }
      .text-link-btn:hover {
        color: var(--primary);
        text-decoration: underline;
      }
      .avatar-label {
        font-size: 13px;
        font-weight: 500;
        color: var(--foreground);
      }
      .avatar-options {
        display: flex;
        gap: 12px;
        margin-top: 4px;
      }
      .avatar-choice {
        width: 50px;
        height: 50px;
        border-radius: 999px;
        border: 1.5px solid var(--border);
        background: var(--card);
        color: var(--foreground);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .avatar-choice.selected {
        background: var(--secondary);
        border-color: var(--primary);
        color: var(--primary);
      }
      @media (max-width: 900px) {
        .prep-tag,
        .brand-divider,
        .brand-tagline {
          display: none;
        }
      }
      @media (max-width: 600px) {
        .topbar {
          height: 72px;
          padding: 0 14px;
        }
        .wordmark {
          font-size: 24px;
        }
        .profile-name {
          display: none;
        }
        .profile-pill {
          padding: 0 6px;
        }
        .btn-ghost {
          padding: 0 8px;
          font-size: 13px;
        }
        .topbar-actions .btn-primary {
          padding: 0 12px;
          font-size: 13px;
        }
      }
    `,
  ],
})
export class AppShellComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  protected readonly ui = inject(NavigationUiService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly authLoading = signal(false);
  protected readonly authError = signal<string | null>(null);
  protected readonly authSuccess = signal<string | null>(null);

  protected profileNameDraft = '';
  protected readonly profileAvatarDraft = signal<ProfileAvatarKey>('leaf');
  protected readonly profileSaving = signal(false);
  protected readonly profileError = signal<string | null>(null);

  protected readonly avatarOptions: Array<{
    key: ProfileAvatarKey;
    icon: string;
    label: string;
  }> = [
    { key: 'leaf', icon: 'leaf', label: 'Avatar hoja' },
    { key: 'book', icon: 'book-open', label: 'Avatar libro' },
    { key: 'sparkles', icon: 'sparkles', label: 'Avatar estrella' },
  ];

  protected readonly avatarIconName = computed(() => {
    const key = this.authService.avatarKey();
    if (key === 'book') return 'book-open';
    if (key === 'sparkles') return 'sparkles';
    return 'leaf';
  });

  protected readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected readonly registerForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    effect(() => {
      if (!this.ui.authModalMode()) {
        this.authError.set(null);
        this.authSuccess.set(null);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    await this.authService.ensureInitialized();
  }

  protected toneIndex(sortOrder: number): number {
    return (Math.max(1, sortOrder) - 1) % 4;
  }

  protected questionLabel(mod: ExamModuleSummaryDto): string {
    const count = mod.availableQuestionCount || mod.defaultQuestionCount;
    if (mod.supportsEssay) {
      return '1 ensayo';
    }
    return `${count} ${count === 1 ? 'pregunta' : 'preguntas'}`;
  }

  protected openAuthModal(mode: 'login' | 'register'): void {
    this.authError.set(null);
    this.authSuccess.set(null);
    this.ui.openAuth(mode);
  }

  protected openProfileModal(): void {
    this.profileNameDraft = this.authService.fullName();
    this.profileAvatarDraft.set(this.authService.avatarKey());
    this.profileError.set(null);
    this.ui.openProfile();
  }

  protected async confirmStartModule(mod: ExamModuleSummaryDto): Promise<void> {
    if (!this.authService.isAuthenticated()) {
      this.ui.pendingModuleAfterAuth.set(mod);
      this.ui.closeStartDialog();
      this.openAuthModal('login');
      return;
    }

    this.ui.closeStartDialog();
    if (mod.activeAttemptId) {
      await this.router.navigate(['/exams/attempt', mod.activeAttemptId]);
    } else {
      await this.router.navigate(['/exams/start', mod.slug]);
    }
  }

  protected async startFreshAttempt(mod: ExamModuleSummaryDto): Promise<void> {
    this.ui.closeStartDialog();
    await this.router.navigate(['/exams/start', mod.slug]);
  }

  protected async submitLogin(): Promise<void> {
    if (this.loginForm.invalid) return;
    this.authLoading.set(true);
    this.authError.set(null);

    const { email, password } = this.loginForm.getRawValue();
    const res = await this.authService.signInWithEmail(email, password);
    this.authLoading.set(false);

    if (res.error) {
      this.authError.set(res.error);
      return;
    }

    this.loginForm.reset();
    this.ui.closeAuth();
    await this.handlePostAuthNavigation();
  }

  protected async submitRegister(): Promise<void> {
    if (this.registerForm.invalid) return;
    this.authLoading.set(true);
    this.authError.set(null);
    this.authSuccess.set(null);

    const { fullName, email, password } = this.registerForm.getRawValue();
    const res = await this.authService.signUpWithEmail(fullName, email, password);
    this.authLoading.set(false);

    if (res.error) {
      this.authError.set(res.error);
      return;
    }

    if (res.requiresConfirmation) {
      this.authSuccess.set(
        'Te enviamos un correo de verificación. Activa tu cuenta para guardar tu progreso.',
      );
      this.registerForm.reset();
      return;
    }

    this.registerForm.reset();
    this.ui.closeAuth();
    await this.handlePostAuthNavigation();
  }

  protected async continueWithGoogle(): Promise<void> {
    this.authLoading.set(true);
    this.authError.set(null);
    const pending = this.ui.pendingModuleAfterAuth();
    const returnUrl = pending ? `/exams/start/${pending.slug}` : undefined;
    const res = await this.authService.signInWithGoogle(returnUrl);
    if (res.error) {
      this.authError.set(res.error);
      this.authLoading.set(false);
    }
  }

  private async handlePostAuthNavigation(): Promise<void> {
    const pending = this.ui.pendingModuleAfterAuth();
    this.ui.clearPendingModule();
    if (pending) {
      await this.router.navigate(['/exams/start', pending.slug]);
    }
  }

  protected async saveProfile(): Promise<void> {
    this.profileSaving.set(true);
    this.profileError.set(null);
    const res = await this.authService.updateProfile(
      this.profileNameDraft,
      this.profileAvatarDraft(),
    );
    this.profileSaving.set(false);
    if (res.error) {
      this.profileError.set(res.error);
      return;
    }
    this.ui.closeProfile();
  }

  protected async logout(): Promise<void> {
    await this.authService.signOut();
    await this.router.navigate(['/dashboard']);
  }
}
