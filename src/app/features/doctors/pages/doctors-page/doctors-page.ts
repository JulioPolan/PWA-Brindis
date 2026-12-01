import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DoctorFormModal } from '../../components/doctor-form-modal/doctor-form-modal';

export interface Doctor {
  id: number;
  maternalLastName: string;
  paternalLastName: string;
  firstName: string;
  email: string;
  phone: string;
}

@Component({
  selector: 'app-doctors-page',
  imports: [CommonModule, FormsModule, DoctorFormModal],
  templateUrl: './doctors-page.html',
  styleUrl: './doctors-page.css',
})

export class DoctorsPage {
  doctors = signal<Doctor[]>([
    {
      id: 1,
      maternalLastName: 'Pearn',
      paternalLastName: 'Druce',
      firstName: 'Corenda',
      email: 'cdruce0@buzzfeed.com',
      phone: '(607) 2834435',
    },
    {
      id: 2,
      maternalLastName: 'Espine',
      paternalLastName: 'Gason',
      firstName: 'Nicolas',
      email: 'ngason1@dyndns.org',
      phone: '(571) 6431823',
    },
    {
      id: 3,
      maternalLastName: 'Redon',
      paternalLastName: 'Toppas',
      firstName: 'Gabe',
      email: 'gtoppas2@networksolutions.com',
      phone: '(572) 6258578',
    },
    {
      id: 4,
      maternalLastName: 'Manjin',
      paternalLastName: 'Clyma',
      firstName: 'Sawyere',
      email: 'sclyma3@intel.com',
      phone: '(977) 8289772',
    },
    {
      id: 5,
      maternalLastName: 'Riddall',
      paternalLastName: 'Scholard',
      firstName: 'Gardener',
      email: 'gscholard4@fastcompany.com',
      phone: '(312) 5360125',
    },
  ]);

  searchQuery = signal('');
  isModalOpen = signal(false);
  selectedDoctor = signal<Doctor | null>(null);

  filteredDoctors = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.doctors();
    }

    return this.doctors().filter(
      (doctor) =>
        doctor.id.toString().includes(query) ||
        doctor.maternalLastName.toLowerCase().includes(query) ||
        doctor.paternalLastName.toLowerCase().includes(query) ||
        doctor.firstName.toLowerCase().includes(query) ||
        doctor.email.toLowerCase().includes(query) ||
        doctor.phone.toLowerCase().includes(query)
    );
  });

  onNewDoctor(): void {
    this.selectedDoctor.set(null);
    this.isModalOpen.set(true);
  }

  onEditDoctor(doctor: Doctor): void {
    this.selectedDoctor.set({ ...doctor });
    this.isModalOpen.set(true);
  }

  onDeleteDoctor(id: number): void {
    this.doctors.update((list) => list.filter((doctor) => doctor.id !== id));
  }

  onSaveDoctor(doctorData: Omit<Doctor, 'id'> & { id?: number }): void {
    if (doctorData.id != null) {
      this.doctors.update((list) =>
        list.map((item) =>
          item.id === doctorData.id ? { ...(doctorData as Doctor) } : item
        )
      );
    } else {
      const nextId =
        this.doctors().length > 0
          ? Math.max(...this.doctors().map((d) => d.id)) + 1
          : 1;
      this.doctors.update((list) => [
        ...list,
        {
          id: nextId,
          maternalLastName: doctorData.maternalLastName,
          paternalLastName: doctorData.paternalLastName,
          firstName: doctorData.firstName,
          email: doctorData.email,
          phone: doctorData.phone,
        },
      ]);
    }
    this.onCloseModal();
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedDoctor.set(null);
  }

  onLogout(): void {
    console.log('Cerrar sesión');
  }
}