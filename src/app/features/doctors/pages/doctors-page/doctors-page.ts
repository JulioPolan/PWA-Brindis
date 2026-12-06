import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';

export interface Doctor {
  id: string;
  maternalLastName: string;
  paternalLastName: string;
  firstName: string;
  email: string;
  phone: string;
}

function isDoctorRole(role?: string | null): boolean {
  const clean = String(role ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return clean === 'medico';
}

function splitFullName(fullName?: string | null, fallback?: string | null): {
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
} {
  const raw = (typeof fullName === 'string' && fullName.trim()) ||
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

@Component({
  selector: 'app-doctors-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './doctors-page.html',
  styleUrl: './doctors-page.css',
})
export class DoctorsPage {
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);

  private isHydrated = false;
  private wasOffline = false;

  isOnline = this.networkStatus.isOnline;
  searchQuery = signal('');
  isLoading = signal(false);
  cacheNotice = signal<string | null>(null);
  doctors = signal<Doctor[]>([]);

  constructor() {
    void this.loadDoctors();

    effect(() => {
      const current = this.doctors();
      if (!this.isHydrated) {
        return;
      }
      void this.indexedDb.replaceAll('doctors', current);
    });

    effect(() => {
      const online = this.isOnline();
      if (online && this.wasOffline) {
        this.wasOffline = false;
        void this.loadDoctors(true);
      } else if (!online) {
        this.wasOffline = true;
      }
    });
  }

  filteredDoctors = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.doctors();
    }

    return this.doctors().filter(
      (doctor) =>
        doctor.maternalLastName.toLowerCase().includes(query) ||
        doctor.paternalLastName.toLowerCase().includes(query) ||
        doctor.firstName.toLowerCase().includes(query) ||
        doctor.email.toLowerCase().includes(query) ||
        doctor.phone.toLowerCase().includes(query)
    );
  });

  async loadDoctors(fromReconnect = false): Promise<void> {
    this.isLoading.set(true);

    try {
      const client = this.supabaseService.getClient() as any;

      if (this.isOnline() && client) {
        const { data, error } = await client
          .from('users')
          .select('id, full_name, username, email, phone, role, is_active')
          .order('full_name', { ascending: true });

        if (error) {
          throw error;
        }

        const rows = Array.isArray(data) ? data : [];
        const mapped: Doctor[] = rows
          .filter((u: any) => {
            if (!u?.id) return false;
            if (u.is_active === false) return false;
            return isDoctorRole(u.role);
          })
          .map((u: any) => {
            const names = splitFullName(u.full_name, u.username);
            return {
              id: String(u.id),
              firstName: names.firstName,
              paternalLastName: names.paternalLastName,
              maternalLastName: names.maternalLastName,
              email: typeof u.email === 'string' && u.email.trim() ? u.email.trim() : '-',
              phone: typeof u.phone === 'string' && u.phone.trim() ? u.phone.trim() : '-'
            };
          });

        this.doctors.set(mapped);
        if (fromReconnect) {
          this.cacheNotice.set('Conexión restaurada: lista de médicos actualizada desde Supabase.');
        }
        return;
      }

      await this.loadFallbackDoctors();
    } catch {
      await this.loadFallbackDoctors();
      if (this.isOnline()) {
        this.cacheNotice.set(
          'No se pudieron cargar los médicos desde Supabase; mostrando respaldo en caché local.'
        );
      }
    } finally {
      this.isHydrated = true;
      this.isLoading.set(false);
    }
  }

  private async loadFallbackDoctors(): Promise<void> {
    const cached = await this.indexedDb.getAll<Doctor>('doctors');
    this.doctors.set(cached);
  }
}