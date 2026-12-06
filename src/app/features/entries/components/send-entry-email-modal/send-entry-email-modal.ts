import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LabEntry } from '../../pages/entries-page/entries-page';

export interface SendEntryEmailPayload {
  orderNumber: number;
  patientName: string;
  studyName: string;
  status: string;
  createdAt: string;
  deliveryAt: string;
  recipientEmail: string;
  subject: string;
  message: string;
  includeEntrySummary: boolean;
  documentName?: string;
}

@Component({
  selector: 'app-send-entry-email-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './send-entry-email-modal.html',
  styleUrl: './send-entry-email-modal.css'
})
export class SendEntryEmailModal {
  entry = input.required<LabEntry>();
  patientEmail = input<string>('');
  close = output<void>();
  send = output<SendEntryEmailPayload>();

  recipientEmail = signal('');
  subject = signal('');
  message = signal('');
  includeEntrySummary = signal(true);
  errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      const currentEntry = this.entry();
      const suggestedEmail = this.patientEmail().trim();

      this.errorMessage.set(null);
      this.recipientEmail.set(suggestedEmail);
      this.subject.set(
        `EX-Labs | Información de entrada #${currentEntry.orderNumber} - ${currentEntry.study}`
      );
      this.message.set(
        `Hola ${currentEntry.patient}, te compartimos los datos de tu orden #${currentEntry.orderNumber} (${currentEntry.study}) con estado "${currentEntry.status}" y fecha estimada de entrega ${currentEntry.deliveryAt}.`
      );
      this.includeEntrySummary.set(true);
    });
  }

  onSubmit(): void {
    const email = this.recipientEmail().trim();
    const mailSubject = this.subject().trim();
    const mailBody = this.message().trim();

    if (!email || !email.includes('@')) {
      this.errorMessage.set('Ingresa un correo electrónico válido para el paciente.');
      return;
    }

    if (!mailSubject || !mailBody) {
      this.errorMessage.set('El asunto y el mensaje no pueden estar vacíos.');
      return;
    }

    const currentEntry = this.entry();

    this.send.emit({
      orderNumber: currentEntry.orderNumber,
      patientName: currentEntry.patient,
      studyName: currentEntry.study,
      status: currentEntry.status,
      createdAt: currentEntry.createdAt,
      deliveryAt: currentEntry.deliveryAt,
      recipientEmail: email,
      subject: mailSubject,
      message: mailBody,
      includeEntrySummary: this.includeEntrySummary(),
      documentName: currentEntry.documentName
    });
  }
}