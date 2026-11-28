import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PatientFormModal,
  PatientFormPayload,
  PatientRecord
} from '../../components/patient-form-modal/patient-form-modal';

@Component({
  selector: 'app-patients-page',
  standalone: true,
  imports: [CommonModule, FormsModule, PatientFormModal],
  templateUrl: './patients-page.html',
  styleUrl: './patients-page.css'
})
export class PatientsPage {
  private readonly router = inject(Router);

  searchQuery = signal('');
  isModalOpen = signal(false);
  selectedPatient = signal<PatientRecord | null>(null);

  patients = signal<PatientRecord[]>([
    {
      id: 1,
      maternalLastName: 'Jard',
      paternalLastName: 'Axston',
      firstName: 'Burch Castro',
      birthDate: '1969-03-15',
      age: 57,
      gender: 'Masculino'
    },
    {
      id: 2,
      maternalLastName: 'Lucian',
      paternalLastName: 'Shewon',
      firstName: 'Ulrika Eke',
      birthDate: '1973-07-22',
      age: 53,
      gender: 'Femenino'
    },
    {
      id: 3,
      maternalLastName: 'Tanney',
      paternalLastName: 'Cropton',
      firstName: 'Stacee Wellan',
      birthDate: '1950-11-05',
      age: 76,
      gender: 'Femenino'
    },
    {
      id: 4,
      maternalLastName: 'Merrick',
      paternalLastName: 'Ezele',
      firstName: 'Fulanito Detal',
      birthDate: '1984-02-14',
      age: 42,
      gender: 'Masculino'
    },
    {
      id: 5,
      maternalLastName: 'Tove',
      paternalLastName: 'Bruins',
      firstName: 'Nissie Pentony',
      birthDate: '1994-09-30',
      age: 32,
      gender: 'Masculino'
    }
  ]);

  filteredPatients = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.patients();

    return this.patients().filter(
      (p) =>
        String(p.id).includes(q) ||
        p.maternalLastName.toLowerCase().includes(q) ||
        p.paternalLastName.toLowerCase().includes(q) ||
        p.firstName.toLowerCase().includes(q) ||
        p.birthDate.includes(q) ||
        p.gender.toLowerCase().includes(q)
    );
  });

  private calculateAge(birthDateStr: string): number {
    const birth = new Date(birthDateStr + 'T00:00:00');
    if (isNaN(birth.getTime())) return 0;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return Math.max(0, age);
  }

  onLogout(): void {
    this.router.navigate(['/login']);
  }

  onNewPatient(): void {
    this.selectedPatient.set(null);
    this.isModalOpen.set(true);
  }

  onEditPatient(patient: PatientRecord): void {
    this.selectedPatient.set({ ...patient });
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedPatient.set(null);
  }

  onSavePatient(payload: PatientFormPayload): void {
    const computedAge = this.calculateAge(payload.birthDate);

    if (payload.id != null) {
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
                phone: payload.phone,
                email: payload.email
              }
            : item
        )
      );
    } else {
      const nextId =
        this.patients().reduce((max, item) => Math.max(max, item.id), 0) + 1;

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
          phone: payload.phone,
          email: payload.email
        }
      ]);
    }

    this.onCloseModal();
  }

  onDeletePatient(id: number): void {
    this.patients.update((list) => list.filter((p) => p.id !== id));
  }
}