import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  signal,
  SimpleChanges
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export type PatientGender = 'Masculino' | 'Femenino' | 'Sin Definir';

export interface DoctorOption {
  id: string;
  name: string;
}

export interface PatientRecord {
  id: number;
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  birthDate: string; // YYYY-MM-DD
  age: number;
  gender: PatientGender;
  doctorId?: string | null;
  phone?: string;
  email?: string;
  password?: string;
}

export interface PatientFormPayload {
  id?: number;
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  birthDate: string;
  gender: PatientGender;
  doctorId: string | null;
  phone: string;
  email: string;
  password: string;
}

@Component({
  selector: 'app-patient-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './patient-form-modal.html',
  styleUrl: './patient-form-modal.css'
})
export class PatientFormModal implements OnChanges {
  @Input() isOpen = false;
  @Input() patientToEdit: PatientRecord | null = null;
  @Input() doctors: DoctorOption[] = [];

  @Output() closeModal = new EventEmitter<void>();
  @Output() savePatient = new EventEmitter<PatientFormPayload>();

  paternalLastName = '';
  maternalLastName = '';
  firstName = '';
  birthDate = '';
  gender: PatientGender | '' = '';
  doctorId = '';
  phone = '';
  email = '';
  password = '';

  validationError = signal<string | null>(null);

  get modalTitle(): string {
    return this.patientToEdit ? 'Editar Paciente' : 'Nuevo Paciente';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] || changes['patientToEdit']) {
      if (this.isOpen) {
        this.populateForm();
      }
    }
  }

  private populateForm(): void {
    this.validationError.set(null);

    if (this.patientToEdit) {
      this.paternalLastName = this.patientToEdit.paternalLastName;
      this.maternalLastName = this.patientToEdit.maternalLastName;
      this.firstName = this.patientToEdit.firstName;
      this.birthDate = this.patientToEdit.birthDate;
      this.gender = this.patientToEdit.gender;
      this.doctorId = this.patientToEdit.doctorId ?? '';
      this.phone = this.patientToEdit.phone ?? '';
      this.email = this.patientToEdit.email ?? '';
      this.password = this.patientToEdit.password ?? '';
    } else {
      this.paternalLastName = '';
      this.maternalLastName = '';
      this.firstName = '';
      this.birthDate = '';
      this.gender = '';
      this.doctorId = '';
      this.phone = '';
      this.email = '';
      this.password = '';
    }
  }

  onCancel(): void {
    this.closeModal.emit();
  }

  onSave(): void {
    if (!this.paternalLastName.trim() || !this.maternalLastName.trim() || !this.firstName.trim()) {
      this.validationError.set('Completa apellido paterno, apellido materno y nombre.');
      return;
    }

    if (!this.gender) {
      this.validationError.set('Selecciona un género.');
      return;
    }

    if (!this.birthDate) {
      this.validationError.set('Selecciona la fecha de nacimiento.');
      return;
    }

    const trimmedPassword = this.password.trim();
    const existingPassword = (this.patientToEdit?.password ?? '').trim();
    const finalPassword = trimmedPassword || existingPassword;

    if (!finalPassword) {
      this.validationError.set('Asigna una contraseña para el paciente.');
      return;
    }

    this.validationError.set(null);
    this.savePatient.emit({
      id: this.patientToEdit?.id,
      paternalLastName: this.paternalLastName.trim(),
      maternalLastName: this.maternalLastName.trim(),
      firstName: this.firstName.trim(),
      birthDate: this.birthDate,
      gender: this.gender,
      doctorId: this.doctorId.trim() ? this.doctorId.trim() : null,
      phone: this.phone.trim(),
      email: this.email.trim(),
      password: finalPassword
    });
  }
}