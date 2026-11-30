import { Component, computed, EventEmitter, Input, OnChanges, Output, signal, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface SelectOption {
  id: string;
  name: string;
  age?: number;
  gender?: 'Masculino' | 'Femenino' | 'Otro';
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
  doctorId: string;
  doctorName: string;
  studies: StudyCatalogItem[];
  deliveryAt: string;
  deliveryMethods: DeliveryMethod[];
}

@Component({
  selector: 'app-entry-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './entry-form-modal.html',
  styleUrl: './entry-form-modal.css'
})
export class EntryFormModal implements OnChanges {
  @Input() isOpen = false;
  @Output() closeModal = new EventEmitter<void>();
  @Output() saveEntry = new EventEmitter<NewEntryPayload>();
  @Output() quickAddPatient = new EventEmitter<void>();
  @Output() quickAddDoctor = new EventEmitter<void>();
  @Output() quickAddStudy = new EventEmitter<void>();

  // Datos simulados iniciales (luego vendrán de pacientes / médicos / estudios)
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
  selectedStudies = signal<StudyCatalogItem[]>([
    { id: 's-1', name: 'Analisis de Sangre', cost: 50.0, approxTime: '2 Hrs' }
  ]);

  deliveryAt = '2026-11-29T12:00';

  deliveryMethods = signal<Record<DeliveryMethod, boolean>>({
    Impreso: false,
    'Correo Electronico': true,
    Whatsapp: true
  });

  validationError = signal<string | null>(null);

  totalCost = computed(() =>
    this.selectedStudies().reduce((acc, item) => acc + item.cost, 0)
  );

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.resetForm();
    }
  }

  resetForm(): void {
    this.selectedPatientId = '';
    this.selectedDoctorId = '';
    this.selectedStudyId = '';
    this.selectedStudies.set([
      { id: 's-1', name: 'Analisis de Sangre', cost: 50.0, approxTime: '2 Hrs' }
    ]);
    this.deliveryAt = '2026-11-29T12:00';
    this.deliveryMethods.set({
      Impreso: false,
      'Correo Electronico': true,
      Whatsapp: true
    });
    this.validationError.set(null);
  }

  onAddStudy(): void {
    if (!this.selectedStudyId) return;
    const found = this.studyCatalog().find((s) => s.id === this.selectedStudyId);
    if (!found) return;

    const alreadyAdded = this.selectedStudies().some((s) => s.id === found.id);
    if (!alreadyAdded) {
      this.selectedStudies.update((list) => [...list, found]);
    }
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

    this.validationError.set(null);
    this.saveEntry.emit({
      patientId: patient.id,
      patientName: patient.name,
      patientAge: patient.age ?? 30,
      patientGender: patient.gender ?? 'Masculino',
      doctorId: doctor?.id ?? '',
      doctorName: doctor?.name ?? 'Sin asignar',
      studies: this.selectedStudies(),
      deliveryAt: this.deliveryAt.replace('T', ' ') + ':00',
      deliveryMethods: activeMethods
    });
  }
}