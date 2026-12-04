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
    const cleanIdentifier = identifier.trim().toLowerCase();

    if (!cleanIdentifier || !password) {
      return { ok: false, message: 'Ingresa tu usuario o correo y contraseña.' };
    }

    const client = this.supabaseService.getClient();
    if (!client) {
      return { ok: false, message: 'No se pudo inicializar la conexión en el navegador.' };
    }

    const { data, error } = await client
      .from('users')
      .select('id, full_name, username, email, role, password_hash, is_active')
      .or(`username.ilike.${cleanIdentifier},email.ilike.${cleanIdentifier}`)
      .limit(1)
      .maybeSingle();

    if (error) {
      return { ok: false, message: 'Error al consultar el usuario en la base de datos.' };
    }

    if (!data) {
      return { ok: false, message: 'Usuario o contraseña incorrectos.' };
    }

    if (data.is_active === false) {
      return { ok: false, message: 'Tu cuenta está inactiva. Contacta al administrador.' };
    }

    if (!this.hasAllowedRole(data.role)) {
      return {
        ok: false,
        message: 'Acceso denegado: solo los roles admin y médico pueden iniciar sesión.'
      };
    }

    if (!data.password_hash || data.password_hash !== password) {
      return { ok: false, message: 'Usuario o contraseña incorrectos.' };
    }

    const sessionUser: AuthUser = {
      id: data.id,
      full_name: data.full_name,
      username: data.username,
      email: data.email,
      role: data.role,
      is_active: data.is_active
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