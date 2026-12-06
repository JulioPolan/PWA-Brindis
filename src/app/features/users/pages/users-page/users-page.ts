import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  UserFormModal,
  UserFormPayload,
  UserRole
} from '../../components/user-form-modal/user-form-modal';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';

export interface SystemUser {
  id: number;
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  username: string;
  role: UserRole;
  phone: string;
  email: string;
  isActive?: boolean;
}

function normalizeRole(role?: string | null): UserRole {
  const clean = String(role ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (clean === 'admin' || clean === 'administrador') return 'admin';
  if (clean === 'medico' || clean === 'doctor') return 'medico';
  return 'laboratorista';
}

function splitFullName(fullName?: string | null, fallback?: string | null): {
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
} {
  const raw =
    (typeof fullName === 'string' && fullName.trim()) ||
    (typeof fallback === 'string' && fallback.trim()) ||
    'Sin nombre';

  const parts = raw.split(/\s+/).filter(Boolean);

  if (parts.length === 1) {
    return {
      firstName: parts[0],
      paternalLastName: '',
      maternalLastName: ''
    };
  }

  if (parts.length === 2) {
    return {
      firstName: parts[0],
      paternalLastName: parts[1],
      maternalLastName: ''
    };
  }

  return {
    firstName: parts.slice(0, -2).join(' '),
    paternalLastName: parts[parts.length - 2],
    maternalLastName: parts[parts.length - 1]
  };
}

function buildFullName(payload: UserFormPayload): string {
  return [payload.firstName.trim(), payload.paternalLastName.trim(), payload.maternalLastName.trim()]
    .filter(Boolean)
    .join(' ');
}

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [CommonModule, FormsModule, UserFormModal],
  templateUrl: './users-page.html',
  styleUrl: './users-page.css'
})
export class UsersPage {
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);

  private isHydrated = false;
  private wasOffline = false;
  private uuidByUserLocalId = new Map<number, string>();

  isOnline = this.networkStatus.isOnline;
  searchQuery = signal('');
  isLoading = signal(false);
  isModalOpen = signal(false);
  editingUser = signal<SystemUser | null>(null);
  cacheNotice = signal<string | null>(null);
  users = signal<SystemUser[]>([]);

  readonly roleLabels: Record<UserRole, string> = {
    admin: 'Administrador',
    laboratorista: 'Laboratorista',
    medico: 'Médico',
  };

  constructor() {
    void this.loadUsers();

    effect(() => {
      const current = this.users();
      if (!this.isHydrated) {
        return;
      }
      void this.indexedDb.replaceAll('users', current);
    });

    effect(() => {
      const online = this.isOnline();
      if (online && this.wasOffline) {
        this.wasOffline = false;
        void this.loadUsers(true);
      } else if (!online) {
        this.wasOffline = true;
      }
    });
  }

  filteredUsers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.users();

    return this.users().filter((u) =>
      u.maternalLastName.toLowerCase().includes(q) ||
      u.paternalLastName.toLowerCase().includes(q) ||
      u.firstName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      this.roleLabels[u.role].toLowerCase().includes(q)
    );
  });

  async loadUsers(fromReconnect = false): Promise<void> {
    this.isLoading.set(true);

    try {
      const client = this.supabaseService.getClient() as any;

      if (this.isOnline() && client) {
        const { data, error } = await client
          .from('users')
          .select('id, full_name, username, email, role, phone, is_active, created_at')
          .order('created_at', { ascending: true });

        if (error) {
          throw error;
        }

        const rows = Array.isArray(data) ? data : [];
        this.uuidByUserLocalId.clear();

        const mapped: SystemUser[] = rows
          .filter((row: any) => row?.is_active !== false)
          .map((row: any, index: number) => {
            const numericId = index + 1;
            const uuid = typeof row?.id === 'string' ? row.id : '';
            if (uuid) {
              this.uuidByUserLocalId.set(numericId, uuid);
            }

            const names = splitFullName(row?.full_name, row?.username);

            return {
              id: numericId,
              firstName: names.firstName,
              paternalLastName: names.paternalLastName,
              maternalLastName: names.maternalLastName,
              username: typeof row?.username === 'string' ? row.username.trim() : '',
              role: normalizeRole(row?.role),
              phone: typeof row?.phone === 'string' && row.phone.trim() ? row.phone.trim() : '',
              email: typeof row?.email === 'string' && row.email.trim() ? row.email.trim() : '',
              isActive: row?.is_active !== false
            };
          });

        this.users.set(mapped);
        if (fromReconnect) {
          this.cacheNotice.set('Conexión restaurada: lista de usuarios actualizada desde Supabase.');
        }
        return;
      }

      await this.loadFallbackUsers();
    } catch {
      await this.loadFallbackUsers();
      if (this.isOnline()) {
        this.cacheNotice.set(
          'No se pudieron cargar los usuarios desde Supabase; mostrando respaldo en caché local.'
        );
      }
    } finally {
      this.isHydrated = true;
      this.isLoading.set(false);
    }
  }

  private async loadFallbackUsers(): Promise<void> {
    const cached = await this.indexedDb.getAll<SystemUser>('users');
    this.users.set(cached);
  }

  onNewUser(): void {
    this.editingUser.set(null);
    this.isModalOpen.set(true);
  }

  onEditUser(user: SystemUser): void {
    this.editingUser.set(user);
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.editingUser.set(null);
  }

  async onSaveUser(payload: UserFormPayload): Promise<void> {
    const currentEditing = this.editingUser();
    const client = this.supabaseService.getClient() as any;
    const fullNameValue = buildFullName(payload);
    const emailValue =
      payload.email.trim() || `${payload.username.trim().toLowerCase()}@exlabs.local`;

    const baseDbPayload: Record<string, any> = {
      full_name: fullNameValue,
      username: payload.username.trim(),
      email: emailValue,
      role: payload.role,
      phone: payload.phone.trim() || null,
      is_active: true
    };

    if (currentEditing) {
      const userUuid = this.uuidByUserLocalId.get(currentEditing.id);
      const updatePayload: Record<string, any> = { ...baseDbPayload };

      if (payload.password) {
        updatePayload['password_hash'] = payload.password;
      }

      if (this.isOnline() && client && userUuid) {
        const { error } = await client
          .from('users')
          .update(updatePayload)
          .eq('id', userUuid);

        if (error) {
          this.cacheNotice.set(`No se pudo actualizar el usuario: ${error.message}`);
          return;
        }
      }

      this.users.update((list) =>
        list.map((u) =>
          u.id === currentEditing.id
            ? {
                ...u,
                paternalLastName: payload.paternalLastName,
                maternalLastName: payload.maternalLastName,
                firstName: payload.firstName,
                username: payload.username,
                role: payload.role,
                phone: payload.phone,
                email: emailValue
              }
            : u
        )
      );

      this.cacheNotice.set('Usuario actualizado correctamente.');
    } else {
      const nextId =
        this.users().reduce((max, u) => Math.max(max, u.id), 0) + 1;

      if (this.isOnline() && client) {
        const insertPayload: Record<string, any> = {
          ...baseDbPayload,
          password_hash: payload.password || '12345678'
        };

        const { data: inserted, error } = await client
          .from('users')
          .insert(insertPayload)
          .select('id')
          .single();

        if (error) {
          this.cacheNotice.set(`No se pudo registrar el usuario en Supabase: ${error.message}`);
          return;
        }

        const createdUuid = typeof inserted?.id === 'string' ? inserted.id : '';
        if (createdUuid) {
          this.uuidByUserLocalId.set(nextId, createdUuid);
        }
      }

      const created: SystemUser = {
        id: nextId,
        paternalLastName: payload.paternalLastName,
        maternalLastName: payload.maternalLastName,
        firstName: payload.firstName,
        username: payload.username,
        role: payload.role,
        phone: payload.phone,
        email: emailValue,
        isActive: true
      };

      this.users.update((list) => [...list, created]);
      this.cacheNotice.set('Usuario registrado correctamente.');
    }

    await this.indexedDb.replaceAll('users', this.users());
    this.onCloseModal();
  }

  async onDeleteUser(userId: number): Promise<void> {
    const target = this.users().find((u) => u.id === userId);
    const label = target ? `${target.firstName} (${target.username})` : `Usuario #${userId}`;

    if (typeof window !== 'undefined') {
      const confirmed = window.confirm(`¿Seguro que deseas eliminar al usuario "${label}"?`);
      if (!confirmed) {
        return;
      }
    }

    const client = this.supabaseService.getClient() as any;
    const userUuid = this.uuidByUserLocalId.get(userId);

    if (this.isOnline() && client && userUuid) {
      const { error } = await client
        .from('users')
        .delete()
        .eq('id', userUuid);

      if (error) {
        this.cacheNotice.set(`No se pudo eliminar el usuario en Supabase: ${error.message}`);
        return;
      }

      this.uuidByUserLocalId.delete(userId);
    }

    this.users.update((list) => list.filter((u) => u.id !== userId));
    await this.indexedDb.delete('users', userId);
    this.cacheNotice.set(`Usuario "${label}" eliminado correctamente.`);
  }
}