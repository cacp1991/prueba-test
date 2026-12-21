import type { Routes } from '@angular/router';
import { guestGuard } from '../../core/guards/guest.guard';
import { ForgotPasswordPage } from './presentation/pages/forgot-password.page';
import { LoginPage } from './presentation/pages/login.page';
import { OAuthCallbackPage } from './presentation/pages/oauth-callback.page';
import { RegisterPage } from './presentation/pages/register.page';
import { ResetPasswordPage } from './presentation/pages/reset-password.page';

export const AUTH_ROUTES: Routes = [
  { path: 'login', component: LoginPage, canActivate: [guestGuard] },
  { path: 'register', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'forgot-password', component: ForgotPasswordPage, canActivate: [guestGuard] },
  { path: 'reset-password', component: ResetPasswordPage },
  { path: 'callback', component: OAuthCallbackPage },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
];
