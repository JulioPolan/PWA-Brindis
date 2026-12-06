import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LabEntry } from '../../pages/entries-page/entries-page';

export interface UploadEntryDocumentPayload {
  orderNumber: number;
  file?: File;
  fileName: string;
  fileSizeKb: number;
  mimeType: string;
  documentType: string;
  notes: string;
  closeEntry: boolean;
}

@Component({
  selector: 'app-upload-entry-document-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './upload-entry-document-modal.html',
  styleUrl: './upload-entry-document-modal.css'
})
export class UploadEntryDocumentModal {
  entry = input.required<LabEntry>();
  close = output<void>();
  upload = output<UploadEntryDocumentPayload>();

  documentType = signal('Resultado de Laboratorio (PDF)');
  notes = signal('');
  closeEntry = signal(true);
  selectedFile = signal<File | null>(null);
  selectedFileName = signal<string | null>(null);
  selectedFileSizeKb = signal<number>(0);
  selectedMimeType = signal<string>('application/pdf');
  errorMessage = signal<string | null>(null);

  private readonly allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];

  constructor() {
    effect(() => {
      const current = this.entry();
      this.errorMessage.set(null);
      this.notes.set('');
      this.closeEntry.set(true);
      this.selectedFile.set(null);
      this.selectedFileName.set(current.documentName ?? null);
      this.selectedFileSizeKb.set(current.documentSizeKb ?? 0);
      this.selectedMimeType.set('application/pdf');
    });
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    this.errorMessage.set(null);

    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const hasValidExt = this.allowedExtensions.some((ext) => lowerName.endsWith(ext));

    if (!hasValidExt) {
      this.errorMessage.set('Selecciona un archivo válido (PDF, JPG, JPEG, PNG o WEBP).');
      inputEl.value = '';
      return;
    }

    const maxBytes = 10 * 1024 * 1024; // 10 MB
    if (file.size > maxBytes) {
      this.errorMessage.set('El documento no debe superar los 10 MB.');
      inputEl.value = '';
      return;
    }

    this.selectedFile.set(file);
    this.selectedFileName.set(file.name);
    this.selectedFileSizeKb.set(Math.max(1, Math.round(file.size / 1024)));
    this.selectedMimeType.set(file.type || 'application/octet-stream');
  }

  onSubmit(): void {
    const fileName = this.selectedFileName();
    if (!fileName) {
      this.errorMessage.set('Debes seleccionar un documento del paciente antes de guardar.');
      return;
    }

    this.upload.emit({
      orderNumber: this.entry().orderNumber,
      file: this.selectedFile() ?? undefined,
      fileName,
      fileSizeKb: this.selectedFileSizeKb(),
      mimeType: this.selectedMimeType(),
      documentType: this.documentType(),
      notes: this.notes().trim(),
      closeEntry: this.closeEntry()
    });
  }
}