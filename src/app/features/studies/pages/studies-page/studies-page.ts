import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  StudyFormModal,
  StudyFormPayload
} from '../../components/study-form-modal/study-form-modal';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';

export interface Study {
  id: number;
  name: string;
  studyType: string;
  isDicam?: boolean;
  description: string;
  cost: number;
  analysisTime: string;
}

function isDoctorRole(role?: string | null): boolean {
  const clean = String(role ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return clean === 'medico' || clean === 'doctor';
}

function parseHoursFromAnalysisTime(analysisTime: string): number {
  const match = analysisTime.trim().match(/^(\d+(?:\.\d+)?)\s*(hrs|horas|dias|días)$/i);
  if (!match) return 0;
  const num = Number(match[1]);
  if (Number.isNaN(num)) return 0;
  const unit = match[2].toLowerCase();
  return unit.startsWith('d') ? num * 24 : num;
}

@Component({
  selector: 'app-studies-page',
  standalone: true,
  imports: [CommonModule, FormsModule, StudyFormModal],
  templateUrl: './studies-page.html',
  styleUrl: './studies-page.css',
})
export class StudiesPage {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);

  private isHydrated = false;
  private wasOffline = false;
  private uuidByStudyLocalId = new Map<number, string>();

  isOnline = this.networkStatus.isOnline;
  searchQuery = signal('');
  isLoading = signal(false);
  isModalOpen = signal(false);
  selectedStudy = signal<Study | null>(null);
  cacheNotice = signal<string | null>(null);
  studies = signal<Study[]>([]);

  get isDoctor(): boolean {
    return isDoctorRole(this.authService.currentUser()?.role);
  }

  get canManageStudies(): boolean {
    return !this.isDoctor;
  }

  constructor() {
    void this.loadStudies();

    effect(() => {
      const current = this.studies();
      if (!this.isHydrated) {
        return;
      }
      void this.indexedDb.replaceAll('studies', current);
    });

    effect(() => {
      const online = this.isOnline();
      if (online && this.wasOffline) {
        this.wasOffline = false;
        void this.loadStudies(true);
      } else if (!online) {
        this.wasOffline = true;
      }
    });
  }

  filteredStudies = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.studies();
    }

    return this.studies().filter(
      (study) =>
        study.name.toLowerCase().includes(query) ||
        study.studyType.toLowerCase().includes(query) ||
        study.description.toLowerCase().includes(query) ||
        study.analysisTime.toLowerCase().includes(query) ||
        study.cost.toString().includes(query)
    );
  });

  async loadStudies(fromReconnect = false): Promise<void> {
    this.isLoading.set(true);

    try {
      const client = this.supabaseService.getClient() as any;

      if (this.isOnline() && client) {
        const { data, error } = await client
          .from('studies')
          .select('id, code, name, category, description, price, estimated_hours, is_active, created_at')
          .order('created_at', { ascending: true });

        if (error) {
          throw error;
        }

        const rows = Array.isArray(data) ? data : [];
        this.uuidByStudyLocalId.clear();

        const mapped: Study[] = rows
          .filter((row: any) => row?.is_active !== false)
          .map((row: any, index: number) => {
            const numericId = index + 1;
            const uuid = typeof row?.id === 'string' ? row.id : '';
            if (uuid) {
              this.uuidByStudyLocalId.set(numericId, uuid);
            }

            const rawCategory =
              typeof row?.category === 'string' && row.category.trim()
                ? row.category.trim()
                : 'General';
            const hours = typeof row?.estimated_hours === 'number' ? row.estimated_hours : 0;

            return {
              id: numericId,
              name:
                typeof row?.name === 'string' && row.name.trim()
                  ? row.name.trim()
                  : 'Sin nombre',
              studyType: rawCategory,
              isDicam: rawCategory.toLowerCase() === 'dicam',
              description:
                typeof row?.description === 'string' ? row.description.trim() : '',
              cost: typeof row?.price === 'number' ? row.price : Number(row?.price ?? 0) || 0,
              analysisTime: `${hours} Hrs`
            };
          });

        this.studies.set(mapped);
        if (fromReconnect) {
          this.cacheNotice.set('Conexión restaurada: catálogo de estudios actualizado desde Supabase.');
        }
        return;
      }

      await this.loadFallbackStudies();
    } catch {
      await this.loadFallbackStudies();
      if (this.isOnline()) {
        this.cacheNotice.set(
          'No se pudieron cargar los estudios desde Supabase; mostrando respaldo en caché local.'
        );
      }
    } finally {
      this.isHydrated = true;
      this.isLoading.set(false);
    }
  }

  private async loadFallbackStudies(): Promise<void> {
    const cached = await this.indexedDb.getAll<Study>('studies');
    this.studies.set(cached);
  }

  onNewStudy(): void {
    if (!this.canManageStudies) {
      return;
    }
    this.selectedStudy.set(null);
    this.isModalOpen.set(true);
  }

  onEditStudy(study: Study): void {
    if (!this.canManageStudies) {
      return;
    }
    this.selectedStudy.set({ ...study });
    this.isModalOpen.set(true);
  }

  async onDeleteStudy(id: number): Promise<void> {
    if (!this.canManageStudies) {
      return;
    }

    const study = this.studies().find((s) => s.id === id);
    const label = study?.name ?? `Estudio #${id}`;

    if (typeof window !== 'undefined') {
      const confirmed = window.confirm(`¿Seguro que deseas eliminar el estudio "${label}"?`);
      if (!confirmed) {
        return;
      }
    }

    const client = this.supabaseService.getClient() as any;
    const studyUuid = this.uuidByStudyLocalId.get(id);

    if (this.isOnline() && client && studyUuid) {
      const { error } = await client
        .from('studies')
        .delete()
        .eq('id', studyUuid);

      if (error) {
        this.cacheNotice.set(`No se pudo eliminar el estudio en Supabase: ${error.message}`);
        return;
      }

      this.uuidByStudyLocalId.delete(id);
    }

    this.studies.update((list) => list.filter((item) => item.id !== id));
    await this.indexedDb.delete('studies', id);
    this.cacheNotice.set(`Estudio "${label}" eliminado correctamente.`);
  }

  async onSaveStudy(studyData: StudyFormPayload): Promise<void> {
    if (!this.canManageStudies) {
      return;
    }

    const client = this.supabaseService.getClient() as any;
    const estimatedHours = parseHoursFromAnalysisTime(studyData.analysisTime);
    const categoryValue = studyData.isDicam ? 'DICAM' : studyData.studyType.trim() || 'General';

    const dbPayload: Record<string, any> = {
      name: studyData.name.trim(),
      category: categoryValue,
      description: studyData.description.trim() || null,
      price: Number(studyData.cost) || 0,
      estimated_hours: estimatedHours,
      is_active: true
    };

    if (studyData.id != null) {
      const studyUuid = this.uuidByStudyLocalId.get(studyData.id);

      if (this.isOnline() && client && studyUuid) {
        const { error } = await client
          .from('studies')
          .update(dbPayload)
          .eq('id', studyUuid);

        if (error) {
          this.cacheNotice.set(`No se pudo actualizar el estudio: ${error.message}`);
          return;
        }
      }

      this.studies.update((list) =>
        list.map((item) =>
          item.id === studyData.id
            ? {
                ...item,
                name: studyData.name.trim(),
                studyType: categoryValue,
                isDicam: studyData.isDicam,
                description: studyData.description.trim(),
                cost: Number(studyData.cost) || 0,
                analysisTime: studyData.analysisTime
              }
            : item
        )
      );

      this.cacheNotice.set('Estudio actualizado correctamente.');
    } else {
      const nextId =
        this.studies().reduce(
          (max, item) => Math.max(max, typeof item.id === 'number' ? item.id : 0),
          0
        ) + 1;

      if (this.isOnline() && client) {
        const generatedCode = `EST-${Date.now().toString().slice(-6)}`;
        const { data: inserted, error } = await client
          .from('studies')
          .insert({
            ...dbPayload,
            code: generatedCode
          })
          .select('id')
          .single();

        if (error) {
          this.cacheNotice.set(`No se pudo registrar el estudio en Supabase: ${error.message}`);
          return;
        }

        const createdUuid = typeof inserted?.id === 'string' ? inserted.id : '';
        if (createdUuid) {
          this.uuidByStudyLocalId.set(nextId, createdUuid);
        }
      }

      this.studies.update((list) => [
        ...list,
        {
          id: nextId,
          name: studyData.name.trim(),
          studyType: categoryValue,
          isDicam: studyData.isDicam,
          description: studyData.description.trim(),
          cost: Number(studyData.cost) || 0,
          analysisTime: studyData.analysisTime
        }
      ]);

      this.cacheNotice.set('Estudio registrado correctamente.');
    }

    await this.indexedDb.replaceAll('studies', this.studies());
    this.onCloseModal();
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedStudy.set(null);
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}