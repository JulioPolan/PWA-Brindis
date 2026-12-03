import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  UserFormModal,
  UserFormPayload,
  UserRole
} from '../../components/user-form-modal/user-form-modal';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';

export interface SystemUser {
  id: number;
  paternalLastName: string;
  maternalLastName: string;
  firstName: string;
  username: string;
  role: UserRole;
  phone: string;
  email: string;
  isActive?: boolean;
}

const INITIAL_USERS: SystemUser[] = [
  {
    id: 1,
    maternalLastName: 'Pearn',
    paternalLastName: 'Druce',
    firstName: 'Corenda',
    username: 'cdruce0',
    role: 'admin',
    phone: '644-110-2001',
    email: 'cdruce0@exlabs.com',
    isActive: true
  },
  {
    id: 2,
    maternalLastName: 'Espine',
    paternalLastName: 'Gason',
    firstName: 'Nicolas',
    username: 'ngason1',
    role: 'medico',
    phone: '644-110-2002',
    email: 'ngason1@exlabs.com',
    isActive: true
  },
  {
    id: 3,
    maternalLastName: 'Redon',
    paternalLastName: 'Toppas',
    firstName: 'Gabe',
    username: 'gtoppas2',
    role: 'laboratorista',
    phone: '644-110-2003',
    email: 'gtoppas2@exlabs.com',
    isActive: true
  },
  {
    id: 4,
    maternalLastName: 'Manjin',
    paternalLastName: 'Clyma',
    firstName: 'Sawyere',
    username: 'sclyma3',
    role: 'paciente',
    phone: '644-110-2004',
    email: 'sclyma3@exlabs.com',
    isActive: true
  },
  {
    id: 5,
    maternalLastName: 'Riddall',
    paternalLastName: 'Scholard',
    firstName: 'Gardener',
    username: 'gscholard4',
    role: 'laboratorista',
    phone: '644-110-2005',
    email: 'gscholard4@exlabs.com',
    isActive: true
  }
];

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [CommonModule, FormsModule, UserFormModal],
  templateUrl: './users-page.html',
  styleUrl: './users-page.css'
})
export class UsersPage {
  private readonly networkStatus = inject(NetworkStatusService);

  isOnline = this.networkStatus.isOnline;
  searchQuery = signal('');
  isModalOpen = signal(false);
  editingUser = signal<SystemUser | null>(null);
  users = signal<SystemUser[]>(INITIAL_USERS);

  readonly roleLabels: Record<UserRole, string> = {
    admin: 'Administrador',
    laboratorista: 'Laboratorista',
    medico: 'Médico',
    paciente: 'Paciente'
  };

  filteredUsers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.users();

    return this.users().filter((u) =>
      u.maternalLastName.toLowerCase().includes(q) ||
      u.paternalLastName.toLowerCase().includes(q) ||
      u.firstName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      this.roleLabels[u.role].toLowerCase().includes(q)
    );
  });

  onNewUser(): void {
    this.editingUser.set(null);
    this.isModalOpen.set(true);
  }

  onEditUser(user: SystemUser): void {
    this.editingUser.set(user);
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.editingUser.set(null);
  }

  onSaveUser(payload: UserFormPayload): void {
    const currentEditing = this.editingUser();

    if (currentEditing) {
      this.users.update((list) =>
        list.map((u) =>
          u.id === currentEditing.id
            ? {
                ...u,
                paternalLastName: payload.paternalLastName,
                maternalLastName: payload.maternalLastName,
                firstName: payload.firstName,
                username: payload.username,
                role: payload.role,
                phone: payload.phone,
                email: payload.email
              }
            : u
        )
      );
    } else {
      const nextId =
        this.users().reduce((max, u) => Math.max(max, u.id), 0) + 1;

      const created: SystemUser = {
        id: nextId,
        paternalLastName: payload.paternalLastName,
        maternalLastName: payload.maternalLastName,
        firstName: payload.firstName,
        username: payload.username,
        role: payload.role,
        phone: payload.phone,
        email: payload.email,
        isActive: true
      };

      this.users.update((list) => [...list, created]);
    }

    this.onCloseModal();
  }

  onDeleteUser(userId: number): void {
    this.users.update((list) => list.filter((u) => u.id !== userId));
  }
}