import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SystemUser } from '../../pages/users-page/users-page';

export type UserRole = 'admin' | 'laboratorista' | 'medico';

export interface RoleOption {
  value: UserRole;
  label: string;
}

export interface UserFormPayload {
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  username: string;
  role: UserRole;
  phone: string;
  email: string;
  password?: string;
}

@Component({
  selector: 'app-user-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './user-form-modal.html',
  styleUrl: './user-form-modal.css'
})
export class UserFormModal {
  user = input<SystemUser | null>(null);
  close = output<void>();
  save = output<UserFormPayload>();

  readonly availableRoles: RoleOption[] = [
    { value: 'admin', label: 'Administrador' },
    { value: 'laboratorista', label: 'Laboratorista' },
    { value: 'medico', label: 'Médico' },
  ];

  paternalLastName = signal('');
  maternalLastName = signal('');
  firstName = signal('');
  username = signal('');
  role = signal<UserRole>('laboratorista');
  phone = signal('');
  email = signal('');
  password = signal('');
  isEditingPassword = signal(false);
  errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      const current = this.user();
      this.errorMessage.set(null);
      this.password.set('');
      this.isEditingPassword.set(false);

      if (current) {
        this.paternalLastName.set(current.paternalLastName);
        this.maternalLastName.set(current.maternalLastName);
        this.firstName.set(current.firstName);
        this.username.set(current.username);
        this.role.set(current.role);
        this.phone.set(current.phone);
        this.email.set(current.email);
      } else {
        this.paternalLastName.set('');
        this.maternalLastName.set('');
        this.firstName.set('');
        this.username.set('');
        this.role.set('laboratorista');
        this.phone.set('');
        this.email.set('');
      }
    });
  }

  togglePasswordEdit(): void {
    this.isEditingPassword.update((v) => !v);
  }

  onSubmit(): void {
    const paternal = this.paternalLastName().trim();
    const maternal = this.maternalLastName().trim();
    const name = this.firstName().trim();
    const userLogin = this.username().trim();
    const contactPhone = this.phone().trim();
    const contactEmail = this.email().trim();
    const cleanPassword = this.password().trim();

    if (!name || !userLogin || !this.role()) {
      this.errorMessage.set('Completa al menos el nombre, usuario y rol del sistema.');
      return;
    }

    if (!this.user() && !cleanPassword) {
      this.errorMessage.set('Asigna una contraseña para el nuevo usuario.');
      return;
    }

    if (this.user() && this.isEditingPassword() && !cleanPassword) {
      this.errorMessage.set('Ingresa la nueva contraseña o cancela la edición.');
      return;
    }

    this.save.emit({
      paternalLastName: paternal,
      maternalLastName: maternal,
      firstName: name,
      username: userLogin,
      role: this.role(),
      phone: contactPhone,
      email: contactEmail,
      password: cleanPassword || undefined
    });
  }
}