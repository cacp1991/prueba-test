import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface AppEnvironmentConfig {
  readonly production: boolean;
  readonly apiBaseUrl: string;
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly googleClientId?: string;
}

export const APP_CONFIG = new InjectionToken<AppEnvironmentConfig>('APP_CONFIG', {
  providedIn: 'root',
  factory: () => environment,
});
