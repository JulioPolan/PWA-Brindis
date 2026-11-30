import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StudyFormModal } from '../../components/study-form-modal/study-form-modal';


export interface Study {
  id: number;
  name: string;
  isDicam?: boolean;
  description: string;
  cost: number;
  analysisTime: string;
}

@Component({
  selector: 'app-studies-page',
  imports: [CommonModule, FormsModule, StudyFormModal],
  templateUrl: './studies-page.html',
  styleUrl: './studies-page.css',
})

export class StudiesPage {
  studies = signal<Study[]>([
    {
      id: 1,
      name: 'Analisis de Sangre',
      description: 'Análisis clínico de muestra de sangre.',
      cost: 50.0,
      analysisTime: '2 Hrs',
    },
  ]);

  searchQuery = signal('');
  isModalOpen = signal(false);
  selectedStudy = signal<Study | null>(null);

  filteredStudies = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.studies();
    }

    return this.studies().filter(
      (study) =>
        study.name.toLowerCase().includes(query) ||
        study.description.toLowerCase().includes(query) ||
        study.analysisTime.toLowerCase().includes(query) ||
        study.cost.toString().includes(query)
    );
  });

  onNewStudy(): void {
    this.selectedStudy.set(null);
    this.isModalOpen.set(true);
  }

  onEditStudy(study: Study): void {
    this.selectedStudy.set({ ...study });
    this.isModalOpen.set(true);
  }

  onDeleteStudy(id: number): void {
    this.studies.update((list) => list.filter((study) => study.id !== id));
  }

  onSaveStudy(studyData: Omit<Study, 'id'> & { id?: number }): void {
    if (studyData.id != null) {
      this.studies.update((list) =>
        list.map((item) =>
          item.id === studyData.id ? { ...(studyData as Study) } : item
        )
      );
    } else {
      const nextId =
        this.studies().length > 0
          ? Math.max(...this.studies().map((s) => s.id)) + 1
          : 1;
      this.studies.update((list) => [
        ...list,
        {
          id: nextId,
          name: studyData.name,
          description: studyData.description,
          cost: Number(studyData.cost),
          analysisTime: studyData.analysisTime,
        },
      ]);
    }
    this.onCloseModal();
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedStudy.set(null);
  }

  onLogout(): void {
    // Hook up your AuthService logout / router navigation here
    console.log('Cerrar sesión');
  }
}