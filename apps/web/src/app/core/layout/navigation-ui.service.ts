import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { ApiResponse, ExamModuleSummaryDto } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';

export type AuthModalMode = 'login' | 'register' | null;

@Injectable({ providedIn: 'root' })
export class NavigationUiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  readonly modules = signal<ExamModuleSummaryDto[]>([]);
  readonly drawerOpen = signal(false);
  readonly authModalMode = signal<AuthModalMode>(null);
  readonly profileModalOpen = signal(false);
  readonly selectedModuleForStart = signal<ExamModuleSummaryDto | null>(null);
  readonly pendingModuleAfterAuth = signal<ExamModuleSummaryDto | null>(null);

  setModules(list: ExamModuleSummaryDto[]): void {
    this.modules.set(list);
  }

  async ensureModulesLoaded(): Promise<void> {
    if (this.modules().length > 0) return;
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<ExamModuleSummaryDto[]>>(`${this.config.apiBaseUrl}/modules`),
      );
      this.modules.set(res.data);
    } catch {
      // Ignored: drawer can remain empty until dashboard refreshes.
    }
  }

  openDrawer(): void {
    this.drawerOpen.set(true);
    void this.ensureModulesLoaded();
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  openAuth(mode: 'login' | 'register'): void {
    this.authModalMode.set(mode);
  }

  closeAuth(): void {
    this.authModalMode.set(null);
  }

  openProfile(): void {
    this.profileModalOpen.set(true);
  }

  closeProfile(): void {
    this.profileModalOpen.set(false);
  }

  requestStartModule(mod: ExamModuleSummaryDto): void {
    this.drawerOpen.set(false);
    this.selectedModuleForStart.set(mod);
  }

  closeStartDialog(): void {
    this.selectedModuleForStart.set(null);
  }

  clearPendingModule(): void {
    this.pendingModuleAfterAuth.set(null);
  }
}
