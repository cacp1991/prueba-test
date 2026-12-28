import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import { SupabaseClientService } from '../infrastructure/supabase/supabase-client.service';

export function isApiRequest(requestUrl: string, apiBaseUrl: string): boolean {
  const base = apiBaseUrl.replace(/\/+$/, '');
  if (!base) {
    return false;
  }

  if (base.startsWith('/')) {
    if (requestUrl === base || requestUrl.startsWith(`${base}/`) || requestUrl.startsWith(`${base}?`)) {
      return true;
    }
    if (typeof window !== 'undefined') {
      const originBase = `${window.location.origin}${base}`;
      return (
        requestUrl === originBase ||
        requestUrl.startsWith(`${originBase}/`) ||
        requestUrl.startsWith(`${originBase}?`)
      );
    }
    return false;
  }

  return (
    requestUrl === base || requestUrl.startsWith(`${base}/`) || requestUrl.startsWith(`${base}?`)
  );
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const supabase = inject(SupabaseClientService);
  const config = inject(APP_CONFIG);

  if (!supabase.isConfigured || !isApiRequest(req.url, config.apiBaseUrl)) {
    return next(req);
  }

  return from(supabase.getAccessToken()).pipe(
    switchMap((token) => {
      if (!token) {
        return next(req);
      }

      const authReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
      return next(authReq);
    }),
  );
};
