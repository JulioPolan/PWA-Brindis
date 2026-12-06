import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AllowedRole, AuthService } from '../../features/auth/services/auth.service';

function normalizeRole(role?: string | null): string {
  return (role ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const roleGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.currentUser();
  if (!user) {
    return router.createUrlTree(['/login']);
  }

  const allowedRoles = (route.data?.['roles'] as AllowedRole[] | undefined) ?? [];
  if (allowedRoles.length === 0) {
    return true;
  }

  const currentRole = normalizeRole(user.role);
  if (allowedRoles.includes(currentRole as AllowedRole)) {
    return true;
  }

  return router.createUrlTree(['/entries']);
};