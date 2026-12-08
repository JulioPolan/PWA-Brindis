import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SupabaseService } from '../../../shared/services/supabase.service';

export type AllowedRole = 'admin' | 'medico';

export interface AuthUser {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface VerifiedUserRow {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: string;
  phone?: string | null;
  is_active: boolean;
}

const ALLOWED_ROLES: readonly AllowedRole[] = ['admin', 'medico'];
const SESSION_STORAGE_KEY = 'exlabs_active_user';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly supabaseService = inject(SupabaseService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly currentUser = signal<AuthUser | null>(this.readStoredUser());
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  hasAllowedRole(role?: string | null): role is AllowedRole {
    if (!role) return false;
    return ALLOWED_ROLES.includes(role.toLowerCase() as AllowedRole);
  }

  async login(identifier: string, password: string): Promise<{ ok: boolean; message?: string }> {
    const cleanIdentifier = identifier.trim();

    if (!cleanIdentifier || !password) {
      return { ok: false, message: 'Ingresa tu usuario o correo y contraseña.' };
    }

    const client = this.supabaseService.getClient();
    if (!client) {
      return { ok: false, message: 'No se pudo inicializar la conexión en el navegador.' };
    }

    const { data, error } = await client.rpc('verify_user_login', {
      p_identifier: cleanIdentifier,
      p_plain_password: password
    });

    if (error) {
      return { ok: false, message: 'Error al validar las credenciales en la base de datos.' };
    }

    const rows = Array.isArray(data) ? (data as VerifiedUserRow[]) : [];
    const verifiedUser = rows[0];

    if (!verifiedUser) {
      return { ok: false, message: 'Usuario o contraseña incorrectos, o cuenta inactiva.' };
    }

    if (!this.hasAllowedRole(verifiedUser.role)) {
      return {
        ok: false,
        message: 'Acceso denegado: solo los roles admin y médico pueden iniciar sesión.'
      };
    }

    const sessionUser: AuthUser = {
      id: verifiedUser.id,
      full_name: verifiedUser.full_name,
      username: verifiedUser.username,
      email: verifiedUser.email,
      role: verifiedUser.role,
      is_active: verifiedUser.is_active
    };

    this.currentUser.set(sessionUser);
    this.writeStoredUser(sessionUser);

    return { ok: true };
  }

  logout(): void {
    this.currentUser.set(null);
    this.writeStoredUser(null);
  }

  private readStoredUser(): AuthUser | null {
    if (!this.isBrowser) return null;
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      return this.hasAllowedRole(parsed?.role) ? parsed : null;
    } catch {
      return null;
    }
  }

  private writeStoredUser(user: AuthUser | null): void {
    if (!this.isBrowser) return;
    try {
      if (user) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  }
}