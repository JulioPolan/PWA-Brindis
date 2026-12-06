import { Component, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Study } from '../../pages/studies-page/studies-page';

export interface StudyFormPayload {
  id?: number;
  name: string;
  studyType: string;
  isDicam: boolean;
  description: string;
  cost: number;
  analysisTime: string;
}

const DEFAULT_STUDY_TYPES = [
  'Laboratorio Clínico',
  'DICAM',
  'Imagenología',
  'Gabinete'
];

@Component({
  selector: 'app-study-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './study-form-modal.html',
  styleUrl: './study-form-modal.css',
})
export class StudyFormModal {
  isOpen = input(false);
  studyToEdit = input<Study | null>(null);

  closeModal = output<void>();
  saveStudy = output<StudyFormPayload>();

  readonly studyTypes = DEFAULT_STUDY_TYPES;

  name = signal('');
  studyType = signal('Laboratorio Clínico');
  isDicam = signal(false);
  description = signal('');
  timeValue = signal<number>(0);
  timeUnit = signal<'Hrs' | 'Dias'>('Hrs');
  cost = signal<string>('');
  errorMessage = signal('');

  constructor() {
    effect(() => {
      if (!this.isOpen()) return;

      const study = this.studyToEdit();
      this.errorMessage.set('');

      if (study) {
        this.name.set(study.name);
        this.studyType.set(study.studyType || 'Laboratorio Clínico');
        this.isDicam.set(study.isDicam ?? study.studyType?.toLowerCase() === 'dicam');
        this.description.set(study.description);
        this.cost.set(study.cost.toString());

        const match = study.analysisTime.match(/^(\d+)\s*(Hrs|Dias)$/i);
        if (match) {
          this.timeValue.set(Number(match[1]));
          this.timeUnit.set(match[2].toLowerCase() === 'dias' ? 'Dias' : 'Hrs');
        } else {
          this.timeValue.set(0);
          this.timeUnit.set('Hrs');
        }
      } else {
        this.name.set('');
        this.studyType.set('Laboratorio Clínico');
        this.isDicam.set(false);
        this.description.set('');
        this.timeValue.set(0);
        this.timeUnit.set('Hrs');
        this.cost.set('');
      }
    });
  }

  onDicamChange(checked: boolean): void {
    this.isDicam.set(checked);
    if (checked) {
      this.studyType.set('DICAM');
    } else if (this.studyType().toLowerCase() === 'dicam') {
      this.studyType.set('Laboratorio Clínico');
    }
  }

  onStudyTypeChange(typeValue: string): void {
    this.studyType.set(typeValue);
    this.isDicam.set(typeValue.trim().toLowerCase() === 'dicam');
  }

  onSubmit(): void {
    const trimmedName = this.name().trim();
    const trimmedType = this.studyType().trim();
    const trimmedDescription = this.description().trim();
    const numericCost = parseFloat(this.cost().replace(/[^0-9.]/g, ''));

    if (!trimmedName) {
      this.errorMessage.set('El nombre del estudio es obligatorio.');
      return;
    }

    if (!trimmedType) {
      this.errorMessage.set('Selecciona o ingresa el tipo de estudio.');
      return;
    }

    if (!trimmedDescription) {
      this.errorMessage.set('La descripción es obligatoria.');
      return;
    }

    if (this.timeValue() < 0 || Number.isNaN(this.timeValue())) {
      this.errorMessage.set('Ingresa un tiempo válido.');
      return;
    }

    if (Number.isNaN(numericCost) || numericCost < 0) {
      this.errorMessage.set('Ingresa un costo válido.');
      return;
    }

    const current = this.studyToEdit();
    this.saveStudy.emit({
      ...(current ? { id: current.id } : {}),
      name: trimmedName,
      studyType: trimmedType,
      isDicam: this.isDicam() || trimmedType.toLowerCase() === 'dicam',
      description: trimmedDescription,
      cost: numericCost,
      analysisTime: `${this.timeValue()} ${this.timeUnit()}`,
    });
  }

  onClose(): void {
    this.closeModal.emit();
  }
}