import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NetworkStatusService } from '../../services/network-status.service';
import { AuthService } from '../../../features/auth/services/auth.service';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css'
})
export class MainLayout {
  private readonly router = inject(Router);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;

  readonly isDoctor = computed(() => {
    const normalizedRole = (this.currentUser()?.role ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return normalizedRole === 'medico' || normalizedRole === 'doctor';
  });

  readonly userName = computed(() => {
    const user = this.currentUser();
    if (!user) return 'Usuario';
    return (
      user.full_name?.trim() ||
      user.username?.trim() ||
      user.email?.trim() ||
      'Usuario'
    );
  });

  isOnline = this.networkStatus.isOnline;
  isSidebarOpen = signal(typeof window !== 'undefined' ? window.innerWidth > 768 : true);

  toggleSidebar(): void {
    this.isSidebarOpen.update((open) => !open);
  }

  closeSidebarOnMobile(): void {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      this.isSidebarOpen.set(false);
    }
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}