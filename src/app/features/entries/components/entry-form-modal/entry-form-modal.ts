import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';

export interface SelectOption {
  id: string;
  name: string;
  age?: number;
  gender?: 'Masculino' | 'Femenino' | 'Otro';
  email?: string;
}

export interface StudyCatalogItem {
  id: string;
  name: string;
  cost: number;
  approxTime: string;
}

export type DeliveryMethod = 'Impreso' | 'Correo Electronico' | 'Whatsapp';

export interface NewEntryPayload {
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: 'Masculino' | 'Femenino' | 'Otro';
  patientEmail?: string;
  doctorId: string;
  doctorName: string;
  studies: StudyCatalogItem[];
  deliveryAt: string;
  deliveryMethods: DeliveryMethod[];
}

interface SupabasePatientRow {
  id: string;
  first_name: string | null;
  paternal_last_name: string | null;
  maternal_last_name: string | null;
  birth_date: string | null;
  gender: string | null;
  email: string | null;
}

interface SupabaseUserDoctorRow {
  id: string;
  full_name: string | null;
  role: string | null;
  is_active: boolean | null;
}

interface SupabaseStudyRow {
  id: string;
  name: string | null;
  price: number | string | null;
  estimated_hours: number | null;
  is_active: boolean | null;
}

function calculateAge(birthDate: string | null | undefined): number {
  if (!birthDate) return 30;
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return 30;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

function normalizeGender(gender: string | null | undefined): 'Masculino' | 'Femenino' | 'Otro' {
  const value = gender?.trim().toLowerCase();
  if (value === 'femenino' || value === 'f' || value === 'female') return 'Femenino';
  if (value === 'masculino' || value === 'm' || value === 'male') return 'Masculino';
  return 'Otro';
}

function formatDefaultDeliveryLocal(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T12:00`;
}

@Component({
  selector: 'app-entry-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './entry-form-modal.html',
  styleUrl: './entry-form-modal.css'
})
export class EntryFormModal {
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);

  isOpen = input<boolean>(false);
  closeModal = output<void>();
  saveEntry = output<NewEntryPayload>();
  quickAddPatient = output<void>();
  quickAddDoctor = output<void>();
  quickAddStudy = output<void>();

  isLoadingCatalogs = signal(false);

  patients = signal<SelectOption[]>([
    { id: 'p-1', name: 'Burch Castro', age: 57, gender: 'Masculino' },
    { id: 'p-2', name: 'Ulrika Eke', age: 53, gender: 'Femenino' },
    { id: 'p-3', name: 'Stacee Wellan', age: 76, gender: 'Femenino' },
    { id: 'p-4', name: 'Fulanito Detal', age: 42, gender: 'Masculino' },
    { id: 'p-5', name: 'Nissie Pentony', age: 32, gender: 'Masculino' }
  ]);

  doctors = signal<SelectOption[]>([
    { id: 'd-1', name: 'Dr. Alejandro Mendoza' },
    { id: 'd-2', name: 'Dra. Sofía Navarro' },
    { id: 'd-3', name: 'Dr. Ricardo Valdez' }
  ]);

  studyCatalog = signal<StudyCatalogItem[]>([
    { id: 's-1', name: 'Analisis de Sangre', cost: 50.0, approxTime: '2 Hrs' },
    { id: 's-2', name: 'Quimica Sanguinea', cost: 120.0, approxTime: '4 Hrs' },
    { id: 's-3', name: 'Examen General de Orina', cost: 35.0, approxTime: '1 Hr' }
  ]);

  selectedPatientId = '';
  selectedDoctorId = '';
  selectedStudyId = '';
  selectedStudies = signal<StudyCatalogItem[]>([]);

  deliveryAt = formatDefaultDeliveryLocal();

  deliveryMethods = signal<Record<DeliveryMethod, boolean>>({
    Impreso: false,
    'Correo Electronico': true,
    Whatsapp: true
  });

  validationError = signal<string | null>(null);

  totalCost = computed(() =>
    this.selectedStudies().reduce((acc, item) => acc + item.cost, 0)
  );

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.resetForm();
        void this.loadCatalogsFromDatabase();
      }
    });
  }

  resetForm(): void {
    this.selectedPatientId = '';
    this.selectedDoctorId = '';
    this.selectedStudyId = '';
    this.selectedStudies.set([]);
    this.deliveryAt = formatDefaultDeliveryLocal();
    this.deliveryMethods.set({
      Impreso: false,
      'Correo Electronico': true,
      Whatsapp: true
    });
    this.validationError.set(null);
  }

  async loadCatalogsFromDatabase(): Promise<void> {
    const client = this.supabaseService.getClient();
    if (!this.networkStatus.isOnline() || !client) {
      return;
    }

    this.isLoadingCatalogs.set(true);

    try {
      const [patientsRes, usersRes, studiesRes] = await Promise.all([
        client
          .from('patients')
          .select('id, first_name, paternal_last_name, maternal_last_name, birth_date, gender, email')
          .order('paternal_last_name', { ascending: true }),
        client
          .from('users')
          .select('id, full_name, role, is_active')
          .order('full_name', { ascending: true }),
        client
          .from('studies')
          .select('id, name, price, estimated_hours, is_active')
          .order('name', { ascending: true })
      ]);

      if (!patientsRes.error && patientsRes.data) {
        const mappedPatients: SelectOption[] = (patientsRes.data as SupabasePatientRow[]).map(
          (row) => {
            const fullName = [row.first_name, row.paternal_last_name, row.maternal_last_name]
              .map((part) => part?.trim())
              .filter(Boolean)
              .join(' ');
            return {
              id: row.id,
              name: fullName || 'Paciente sin nombre',
              age: calculateAge(row.birth_date),
              gender: normalizeGender(row.gender),
              email: row.email?.trim() || undefined
            };
          }
        );
        this.patients.set(mappedPatients);
      }

      if (!usersRes.error && usersRes.data) {
        const doctorRows = (usersRes.data as SupabaseUserDoctorRow[]).filter((u) => {
          const isActive = u.is_active !== false;
          const r = (u.role ?? '').trim().toLowerCase();
          return isActive && (r === 'doctor' || r === 'medico' || r === 'médico');
        });

        const sourceDoctors = doctorRows.length > 0 ? doctorRows : (usersRes.data as SupabaseUserDoctorRow[]);
        this.doctors.set(
          sourceDoctors.map((u) => ({
            id: u.id,
            name: u.full_name?.trim() || 'Médico sin nombre'
          }))
        );
      }

      if (!studiesRes.error && studiesRes.data) {
        const activeStudies = (studiesRes.data as SupabaseStudyRow[]).filter(
          (s) => s.is_active !== false
        );
        const mappedStudies: StudyCatalogItem[] = activeStudies.map((s) => {
          const parsedCost = typeof s.price === 'number' ? s.price : Number(s.price ?? 0);
          const hours = s.estimated_hours ?? 1;
          return {
            id: s.id,
            name: s.name?.trim() || 'Estudio sin nombre',
            cost: Number.isFinite(parsedCost) ? parsedCost : 0,
            approxTime: hours === 1 ? '1 Hr' : `${hours} Hrs`
          };
        });
        this.studyCatalog.set(mappedStudies);
      }
    } finally {
      this.isLoadingCatalogs.set(false);
    }
  }

  onAddStudy(): void {
    if (!this.selectedStudyId) return;
    const found = this.studyCatalog().find((s) => s.id === this.selectedStudyId);
    if (!found) return;

    const alreadyAdded = this.selectedStudies().some((s) => s.id === found.id);
    if (!alreadyAdded) {
      this.selectedStudies.update((list) => [...list, found]);
    }
    this.selectedStudyId = '';
    this.validationError.set(null);
  }

  onRemoveStudy(studyId: string): void {
    this.selectedStudies.update((list) => list.filter((s) => s.id !== studyId));
  }

  toggleDeliveryMethod(method: DeliveryMethod, checked: boolean): void {
    this.deliveryMethods.update((current) => ({
      ...current,
      [method]: checked
    }));
  }

  onCancel(): void {
    this.closeModal.emit();
  }

  onSave(): void {
    const patient = this.patients().find((p) => p.id === this.selectedPatientId);
    const doctor = this.doctors().find((d) => d.id === this.selectedDoctorId);

    if (!patient) {
      this.validationError.set('Selecciona un paciente antes de guardar.');
      return;
    }

    if (this.selectedStudies().length === 0) {
      this.validationError.set('Agrega al menos un estudio a la entrada.');
      return;
    }

    if (!this.deliveryAt) {
      this.validationError.set('Indica la fecha y hora de entrega.');
      return;
    }

    const methods = this.deliveryMethods();
    const activeMethods = (Object.keys(methods) as DeliveryMethod[]).filter(
      (key) => methods[key]
    );

    const formattedDelivery =
      this.deliveryAt.length === 16
        ? `${this.deliveryAt.replace('T', ' ')}:00`
        : this.deliveryAt.replace('T', ' ');

    this.validationError.set(null);
    this.saveEntry.emit({
      patientId: patient.id,
      patientName: patient.name,
      patientAge: patient.age ?? 30,
      patientGender: patient.gender ?? 'Masculino',
      patientEmail: patient.email,
      doctorId: doctor?.id ?? '',
      doctorName: doctor?.name ?? 'Sin asignar',
      studies: this.selectedStudies(),
      deliveryAt: formattedDelivery,
      deliveryMethods: activeMethods
    });
  }
}