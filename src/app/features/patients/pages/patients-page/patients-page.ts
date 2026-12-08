import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  DoctorOption,
  PatientFormModal,
  PatientFormPayload,
  PatientRecord
} from '../../components/patient-form-modal/patient-form-modal';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';

const DEFAULT_PATIENTS: PatientRecord[] = [
  {
    id: 1,
    maternalLastName: 'Jard',
    paternalLastName: 'Axston',
    firstName: 'Burch Castro',
    birthDate: '1969-03-15',
    age: 57,
    gender: 'Masculino',
    doctorId: null
  },
  {
    id: 2,
    maternalLastName: 'Lucian',
    paternalLastName: 'Shewon',
    firstName: 'Ulrika Eke',
    birthDate: '1973-07-22',
    age: 53,
    gender: 'Femenino',
    doctorId: null
  },
  {
    id: 3,
    maternalLastName: 'Tanney',
    paternalLastName: 'Cropton',
    firstName: 'Stacee Wellan',
    birthDate: '1950-11-05',
    age: 76,
    gender: 'Femenino',
    doctorId: null
  },
  {
    id: 4,
    maternalLastName: 'Merrick',
    paternalLastName: 'Ezele',
    firstName: 'Fulanito Detal',
    birthDate: '1984-02-14',
    age: 42,
    gender: 'Masculino',
    doctorId: null
  },
  {
    id: 5,
    maternalLastName: 'Tove',
    paternalLastName: 'Bruins',
    firstName: 'Nissie Pentony',
    birthDate: '1994-09-30',
    age: 32,
    gender: 'Masculino',
    doctorId: null
  }
];

function normalizeGender(gender: unknown): 'Masculino' | 'Femenino' | 'Sin Definir' {
  const val = typeof gender === 'string' ? gender.trim().toLowerCase() : '';
  if (val === 'femenino' || val === 'f' || val === 'female') return 'Femenino';
  if (val === 'masculino' || val === 'm' || val === 'male') return 'Masculino';
  return 'Sin Definir';
}

function normalizeRole(role?: string | null): string {
  return String(role ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isDoctorRole(role?: string | null): boolean {
  const clean = normalizeRole(role);
  return clean === 'medico' || clean === 'doctor';
}

function calculateAgeFromBirthDate(birthDateStr: string): number {
  if (!birthDateStr) return 0;
  const cleanDate = birthDateStr.slice(0, 10);
  const birth = new Date(`${cleanDate}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

@Component({
  selector: 'app-patients-page',
  standalone: true,
  imports: [CommonModule, FormsModule, PatientFormModal],
  templateUrl: './patients-page.html',
  styleUrl: './patients-page.css'
})
export class PatientsPage {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);

  private isHydrated = false;
  private wasOffline = false;
  private uuidByPatientLocalId = new Map<number, string>();

  isOnline = this.networkStatus.isOnline;
  searchQuery = signal('');
  isLoading = signal(false);
  isModalOpen = signal(false);
  selectedPatient = signal<PatientRecord | null>(null);
  cacheNotice = signal<string | null>(null);
  patients = signal<PatientRecord[]>([]);
  doctors = signal<DoctorOption[]>([]);

  get isDoctor(): boolean {
    return isDoctorRole(this.authService.currentUser()?.role);
  }

  get canCreatePatient(): boolean {
    return !this.isDoctor;
  }

  constructor() {
    void this.loadPatients();
    void this.loadDoctors();

    effect(() => {
      const current = this.patients();
      if (!this.isHydrated) {
        return;
      }
      void this.indexedDb.replaceAll('patients', current);
    });

    effect(() => {
      const online = this.isOnline();
      if (online && this.wasOffline) {
        this.wasOffline = false;
        void this.loadPatients(true);
        void this.loadDoctors();
      } else if (!online) {
        this.wasOffline = true;
      }
    });
  }

  filteredPatients = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.patients();

    return this.patients().filter((p) => {
      const idText = String(p.id).toLowerCase();
      return (
        idText.includes(q) ||
        p.maternalLastName.toLowerCase().includes(q) ||
        p.paternalLastName.toLowerCase().includes(q) ||
        p.firstName.toLowerCase().includes(q) ||
        p.birthDate.toLowerCase().includes(q) ||
        p.gender.toLowerCase().includes(q)
      );
    });
  });

  async loadDoctors(): Promise<void> {
    const client = this.supabaseService.getClient() as any;
    if (!this.isOnline() || !client) {
      return;
    }

    try {
      const { data, error } = await client
        .from('users')
        .select('id, full_name, username, email, role, is_active')
        .order('full_name', { ascending: true });

      if (error || !Array.isArray(data)) {
        return;
      }

      const doctorOptions: DoctorOption[] = data
        .filter((u: any) => {
          if (!u?.id) return false;
          if (u.is_active === false) return false;
          return isDoctorRole(u.role);
        })
        .map((u: any) => ({
          id: String(u.id),
          name:
            (typeof u.full_name === 'string' && u.full_name.trim()) ||
            (typeof u.username === 'string' && u.username.trim()) ||
            (typeof u.email === 'string' && u.email.trim()) ||
            String(u.id)
        }));

      this.doctors.set(doctorOptions);
    } catch {
      // Si falla la carga de doctores, se mantiene la lista vacía sin romper la vista
    }
  }

  async loadPatients(fromReconnect = false): Promise<void> {
    this.isLoading.set(true);

    try {
      const client = this.supabaseService.getClient() as any;
      const currentUser = this.authService.currentUser();
      const filterByDoctor = isDoctorRole(currentUser?.role) && Boolean(currentUser?.id);

      if (this.isOnline() && client) {
        let query = client
          .from('patients')
          .select(
            'id, paternal_last_name, maternal_last_name, first_name, birth_date, gender, phone, email, password_hash, assigned_doctor_id'
          )
          .order('created_at', { ascending: true });

        if (filterByDoctor && currentUser?.id) {
          query = query.eq('assigned_doctor_id', currentUser.id);
        }

        const { data, error } = await query;

        if (error) {
          throw error;
        }

        const rawRows: any[] = Array.isArray(data) ? data : [];
        this.uuidByPatientLocalId.clear();

        const mapped: PatientRecord[] = rawRows.map((row, index) => {
          const numericId = index + 1;
          const uuid = typeof row?.id === 'string' ? row.id : '';
          if (uuid) {
            this.uuidByPatientLocalId.set(numericId, uuid);
          }

          const birthDate = typeof row?.birth_date === 'string' ? row.birth_date.slice(0, 10) : '';

          return {
            id: numericId,
            maternalLastName:
              typeof row?.maternal_last_name === 'string' ? row.maternal_last_name.trim() : '',
            paternalLastName:
              typeof row?.paternal_last_name === 'string' ? row.paternal_last_name.trim() : '',
            firstName:
              typeof row?.first_name === 'string' && row.first_name.trim()
                ? row.first_name.trim()
                : 'Sin nombre',
            birthDate,
            age: calculateAgeFromBirthDate(birthDate),
            gender: normalizeGender(row?.gender),
            doctorId:
              typeof row?.assigned_doctor_id === 'string' && row.assigned_doctor_id.trim()
                ? row.assigned_doctor_id.trim()
                : null,
            phone: typeof row?.phone === 'string' && row.phone.trim() ? row.phone.trim() : undefined,
            email: typeof row?.email === 'string' && row.email.trim() ? row.email.trim() : undefined,
            password:
              typeof row?.password_hash === 'string' && row.password_hash.trim()
                ? row.password_hash.trim()
                : undefined
          };
        });

        this.patients.set(mapped);
        if (fromReconnect) {
          this.cacheNotice.set('Conexión restaurada: lista de pacientes actualizada desde Supabase.');
        }
        return;
      }

      await this.loadFallbackPatients();
    } catch {
      await this.loadFallbackPatients();
      if (this.isOnline()) {
        this.cacheNotice.set(
          'No se pudieron cargar los pacientes desde Supabase; mostrando respaldo en caché local.'
        );
      }
    } finally {
      this.isHydrated = true;
      this.isLoading.set(false);
    }
  }

  private async loadFallbackPatients(): Promise<void> {
    const cached = await this.indexedDb.getAll<PatientRecord>('patients');
    const baseList = cached.length > 0 ? cached : DEFAULT_PATIENTS;
    const currentUser = this.authService.currentUser();

    if (isDoctorRole(currentUser?.role) && currentUser?.id) {
      this.patients.set(baseList.filter((p) => p.doctorId === currentUser.id));
      return;
    }

    this.patients.set(baseList);
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  onNewPatient(): void {
    if (this.isDoctor) {
      return;
    }
    void this.loadDoctors();
    this.selectedPatient.set(null);
    this.isModalOpen.set(true);
  }

  onEditPatient(patient: PatientRecord): void {
    void this.loadDoctors();
    this.selectedPatient.set({ ...patient });
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedPatient.set(null);
  }

  async onSavePatient(payload: PatientFormPayload): Promise<void> {
    const computedAge = calculateAgeFromBirthDate(payload.birthDate);
    const client = this.supabaseService.getClient() as any;
    const doctorIdValue = payload.doctorId || null;
    const passwordValue = payload.password.trim() || null;

    const dbPatientPayload = {
      paternal_last_name: payload.paternalLastName.trim() || null,
      maternal_last_name: payload.maternalLastName.trim() || null,
      first_name: payload.firstName.trim() || null,
      birth_date: payload.birthDate || null,
      gender: payload.gender,
      phone: payload.phone.trim() || null,
      email: payload.email.trim() || null,
      password_hash: passwordValue,
      assigned_doctor_id: doctorIdValue
    };

    if (payload.id != null) {
      const patientUuid = this.uuidByPatientLocalId.get(payload.id);

      if (this.isOnline() && client && patientUuid) {
        const { error: updateError } = await client
          .from('patients')
          .update(dbPatientPayload)
          .eq('id', patientUuid);

        if (updateError) {
          this.cacheNotice.set(`No se pudo actualizar el paciente: ${updateError.message}`);
          return;
        }
      }

      this.patients.update((list) =>
        list.map((item) =>
          item.id === payload.id
            ? {
                ...item,
                paternalLastName: payload.paternalLastName,
                maternalLastName: payload.maternalLastName,
                firstName: payload.firstName,
                birthDate: payload.birthDate,
                age: computedAge,
                gender: payload.gender,
                doctorId: doctorIdValue,
                phone: payload.phone,
                email: payload.email,
                password: passwordValue ?? item.password
              }
            : item
        )
      );

      this.cacheNotice.set('Paciente actualizado correctamente.');
    } else {
      const nextId =
        this.patients().reduce(
          (max, item) => Math.max(max, typeof item.id === 'number' ? item.id : 0),
          0
        ) + 1;

      if (this.isOnline() && client) {
        const { data: inserted, error: insertError } = await client
          .from('patients')
          .insert(dbPatientPayload)
          .select('id')
          .single();

        if (insertError) {
          this.cacheNotice.set(
            `No se pudo registrar el paciente en Supabase: ${insertError.message}`
          );
          return;
        }

        const createdUuid = typeof inserted?.id === 'string' ? inserted.id : '';
        if (createdUuid) {
          this.uuidByPatientLocalId.set(nextId, createdUuid);
        }
      }

      this.patients.update((list) => [
        ...list,
        {
          id: nextId,
          paternalLastName: payload.paternalLastName,
          maternalLastName: payload.maternalLastName,
          firstName: payload.firstName,
          birthDate: payload.birthDate,
          age: computedAge,
          gender: payload.gender,
          doctorId: doctorIdValue,
          phone: payload.phone,
          email: payload.email,
          password: passwordValue ?? undefined
        }
      ]);

      this.cacheNotice.set('Paciente registrado correctamente.');
    }

    await this.indexedDb.replaceAll('patients', this.patients());
    this.onCloseModal();
  }

  async onDeletePatient(patient: PatientRecord): Promise<void> {
    const fullName = [patient.firstName, patient.paternalLastName, patient.maternalLastName]
      .filter(Boolean)
      .join(' ');

    if (typeof window !== 'undefined') {
      const confirmed = window.confirm(`¿Seguro que deseas eliminar al paciente "${fullName}"?`);
      if (!confirmed) {
        return;
      }
    }

    const client = this.supabaseService.getClient() as any;
    const patientUuid = this.uuidByPatientLocalId.get(patient.id);

    if (this.isOnline() && client && patientUuid) {
      try {
        const { error: patientError } = await client
          .from('patients')
          .delete()
          .eq('id', patientUuid);

        if (patientError) {
          this.cacheNotice.set(
            `No se pudo eliminar el paciente en Supabase: ${patientError.message}`
          );
          return;
        }

        this.uuidByPatientLocalId.delete(patient.id);
        this.patients.update((list) => list.filter((p) => p.id !== patient.id));
        await this.indexedDb.delete('patients', patient.id);
        this.cacheNotice.set(`Paciente "${fullName}" eliminado correctamente.`);
        return;
      } catch {
        this.cacheNotice.set('Error de conexión al intentar eliminar el paciente en Supabase.');
        return;
      }
    }

    this.patients.update((list) => list.filter((p) => p.id !== patient.id));
    await this.indexedDb.delete('patients', patient.id);
    this.cacheNotice.set(
      this.isOnline()
        ? `Paciente "${fullName}" eliminado de la lista y caché local.`
        : `Sin conexión: paciente "${fullName}" eliminado de la caché local.`
    );
  }
}