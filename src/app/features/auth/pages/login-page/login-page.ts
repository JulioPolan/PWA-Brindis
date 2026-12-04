import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css'
})
export class LoginPage {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  heroImageUrl: string | null = '/images/Exlabs-logo.jpg';
  username = '';
  password = '';
  errorMessage = signal<string | null>(null);
  isSubmitting = signal(false);

  async onLogin(): Promise<void> {
    this.errorMessage.set(null);

    if (!this.username.trim() || !this.password) {
      this.errorMessage.set('Ingresa tu usuario y contraseña.');
      return;
    }

    this.isSubmitting.set(true);

    try {
      const result = await this.authService.login(this.username, this.password);

      if (!result.ok) {
        this.errorMessage.set(result.message ?? 'No se pudo iniciar sesión.');
        return;
      }

      await this.router.navigate(['/entries']);
    } catch {
      this.errorMessage.set('Ocurrió un error inesperado al iniciar sesión.');
    } finally {
      this.isSubmitting.set(false);
    }
  }
}