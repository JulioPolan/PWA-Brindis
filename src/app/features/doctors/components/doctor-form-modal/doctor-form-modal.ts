import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Doctor } from '../../pages/doctors-page/doctors-page';

export interface DoctorFormPayload {
  id?: number;
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  phone: string;
  email: string;
  password?: string;
}

@Component({
  selector: 'app-doctor-form-modal',
  imports: [CommonModule, FormsModule],
  templateUrl: './doctor-form-modal.html',
  styleUrl: './doctor-form-modal.css',
})

export class DoctorFormModal {
  isOpen = input(false);
  doctorToEdit = input<Doctor | null>(null);

  closeModal = output<void>();
  saveDoctor = output<DoctorFormPayload>();

  paternalLastName = signal('');
  maternalLastName = signal('');
  firstName = signal('');
  phone = signal('');
  email = signal('');
  password = signal('');
  isEditingPassword = signal(false);
  errorMessage = signal('');

  constructor() {
    effect(() => {
      if (!this.isOpen()) return;

      const doctor = this.doctorToEdit();
      this.errorMessage.set('');

      if (doctor) {
        this.paternalLastName.set(doctor.paternalLastName);
        this.maternalLastName.set(doctor.maternalLastName);
        this.firstName.set(doctor.firstName);
        this.phone.set(doctor.phone);
        this.email.set(doctor.email);
        this.password.set('');
        this.isEditingPassword.set(false);
      } else {
        this.paternalLastName.set('');
        this.maternalLastName.set('');
        this.firstName.set('');
        this.phone.set('');
        this.email.set('');
        this.password.set('');
        this.isEditingPassword.set(true);
      }
    });
  }

  enablePasswordEdit(): void {
    this.isEditingPassword.set(true);
  }

  onSubmit(): void {
    const trimmedPaternal = this.paternalLastName().trim();
    const trimmedMaternal = this.maternalLastName().trim();
    const trimmedName = this.firstName().trim();
    const trimmedPhone = this.phone().trim();
    const trimmedEmail = this.email().trim();
    const trimmedPassword = this.password().trim();
    const current = this.doctorToEdit();

    if (!trimmedPaternal || !trimmedMaternal || !trimmedName) {
      this.errorMessage.set('Los apellidos y el nombre son obligatorios.');
      return;
    }

    if (!trimmedPhone || !trimmedEmail) {
      this.errorMessage.set('El teléfono celular y el correo son obligatorios.');
      return;
    }

    if (!current && !trimmedPassword) {
      this.errorMessage.set('La contraseña es obligatoria para un nuevo médico.');
      return;
    }

    this.saveDoctor.emit({
      ...(current ? { id: current.id } : {}),
      paternalLastName: trimmedPaternal,
      maternalLastName: trimmedMaternal,
      firstName: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
    });
  }

  onClose(): void {
    this.closeModal.emit();
  }
}