import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

/**
 * Functional route guard. Usage: canActivate: [roleGuard('ADMIN')].
 * Signed-out users go to /login; signed-in users with another role go to their own dashboard.
 */
export const roleGuard =
  (...roles: Role[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const role = auth.role();
    if (!auth.isLoggedIn() || !role) return router.parseUrl('/login');
    if (roles.includes(role)) return true;
    return router.parseUrl(auth.homeFor(role));
  };

/** Sends signed-in users away from the login page to their dashboard. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? inject(Router).parseUrl(auth.homeFor(auth.role())) : true;
};
