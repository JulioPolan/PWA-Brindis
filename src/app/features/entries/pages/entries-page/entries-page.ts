import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  EntryFormModal,
  NewEntryPayload
} from '../../components/entry-form-modal/entry-form-modal';
import {
  SendEntryEmailModal,
  SendEntryEmailPayload
} from '../../components/send-entry-email-modal/send-entry-email-modal';
import {
  UploadEntryDocumentModal,
  UploadEntryDocumentPayload
} from '../../components/upload-entry-document-modal/upload-entry-document-modal';
import { EntriesOfflineService } from '../../services/entries-offline.service';

export type EntryStatus = 'Abierto' | 'Cerrado';

export interface LabEntry {
  orderNumber: number;
  study: string;
  patient: string;
  age: number;
  gender: string;
  status: EntryStatus;
  createdAt: string;
  deliveryAt: string;
  synced?: boolean;
  documentName?: string;
  documentSizeKb?: number;
  documentType?: string;
}

const DEFAULT_ENTRIES: LabEntry[] = [
  {
    orderNumber: 1,
    study: 'Analisis de Sangre',
    patient: 'Burch Castro',
    age: 57,
    gender: 'Masculino',
    status: 'Cerrado',
    createdAt: '2026-08-28 17:36:58',
    deliveryAt: '2026-08-29 19:30:00',
    synced: true
  },
  {
    orderNumber: 2,
    study: 'Analisis de Sangre',
    patient: 'Ulrika Eke',
    age: 53,
    gender: 'Femenino',
    status: 'Cerrado',
    createdAt: '2026-08-31 21:23:11',
    deliveryAt: '2026-09-01 08:00:00',
    synced: true
  },
  {
    orderNumber: 3,
    study: 'Analisis de Sangre',
    patient: 'Stacee Wellan',
    age: 76,
    gender: 'Femenino',
    status: 'Cerrado',
    createdAt: '2026-09-05 14:19:15',
    deliveryAt: '2026-09-05 16:00:00',
    synced: true
  },
  {
    orderNumber: 4,
    study: 'Analisis de Sangre',
    patient: 'Fulanito Detal',
    age: 42,
    gender: 'Masculino',
    status: 'Abierto',
    createdAt: '2026-09-15 09:24:11',
    deliveryAt: '2026-09-15 10:30:00',
    synced: true
  },
  {
    orderNumber: 5,
    study: 'Analisis de Sangre',
    patient: 'Nissie Pentony',
    age: 32,
    gender: 'Masculino',
    status: 'Cerrado',
    createdAt: '2026-09-15 08:10:22',
    deliveryAt: '2026-09-15 10:00:00',
    synced: true
  }
];

@Component({
  selector: 'app-entries-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    EntryFormModal,
    SendEntryEmailModal,
    UploadEntryDocumentModal
  ],
  templateUrl: './entries-page.html',
  styleUrl: './entries-page.css'
})
export class EntriesPage {
  private readonly offlineService = inject(EntriesOfflineService);
  private isHydrated = false;

  isOnline = this.offlineService.isOnline;
  pendingSyncCount = this.offlineService.pendingSyncCount;

  searchQuery = signal('');
  isNewEntryModalOpen = signal(false);
  selectedEmailEntry = signal<LabEntry | null>(null);
  selectedDocumentEntry = signal<LabEntry | null>(null);
  cacheNotice = signal<string | null>(null);

  entries = signal<LabEntry[]>(DEFAULT_ENTRIES);

  constructor() {
    void this.initFromIndexedDb();

    effect(() => {
      const currentEntries = this.entries();
      if (!this.isHydrated) {
        return;
      }
      void this.offlineService.saveEntriesToCache(currentEntries);
    });

    effect(() => {
      if (this.isOnline() && this.pendingSyncCount() > 0) {
        this.entries.update((list) =>
          list.map((item) => ({ ...item, synced: true }))
        );
        void this.offlineService.clearPendingEntries();
        this.cacheNotice.set(
          'Conexión restaurada: entradas guardadas en IndexedDB listas para sincronizar.'
        );
      }
    });
  }

  private async initFromIndexedDb(): Promise<void> {
    const cached = await this.offlineService.loadEntriesFromCache();
    if (cached && cached.length > 0) {
      this.entries.set(cached);
    } else {
      await this.offlineService.saveEntriesToCache(this.entries());
    }
    this.isHydrated = true;
  }

  pendingCount = computed(
    () => this.entries().filter((item) => item.status === 'Abierto').length
  );

  closedCount = computed(
    () => this.entries().filter((item) => item.status === 'Cerrado').length
  );

  filteredEntries = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.entries();
    }

    return this.entries().filter(
      (item) =>
        String(item.orderNumber).includes(query) ||
        item.study.toLowerCase().includes(query) ||
        item.patient.toLowerCase().includes(query) ||
        item.gender.toLowerCase().includes(query) ||
        item.status.toLowerCase().includes(query)
    );
  });

  onNewEntry(): void {
    this.isNewEntryModalOpen.set(true);
  }

  onCloseNewEntryModal(): void {
    this.isNewEntryModalOpen.set(false);
  }

  onSaveNewEntry(payload: NewEntryPayload): void {
    const nextOrder =
      this.entries().reduce((max, item) => Math.max(max, item.orderNumber), 0) + 1;

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const studiesLabel = payload.studies.map((s) => s.name).join(', ');
    const onlineNow = this.isOnline();

    const newEntry: LabEntry = {
      orderNumber: nextOrder,
      study: studiesLabel,
      patient: payload.patientName,
      age: payload.patientAge,
      gender: payload.patientGender,
      status: 'Abierto',
      createdAt,
      deliveryAt: payload.deliveryAt,
      synced: onlineNow
    };

    this.entries.update((list) => [...list, newEntry]);

    if (!onlineNow) {
      void this.offlineService.queuePendingEntry(newEntry);
      this.cacheNotice.set(
        'Sin internet: la entrada se guardó en IndexedDB y se sincronizará al volver la conexión.'
      );
    } else {
      this.cacheNotice.set('Entrada guardada y actualizada en IndexedDB.');
    }

    this.isNewEntryModalOpen.set(false);
  }

  onAttachFile(entry: LabEntry): void {
    this.selectedDocumentEntry.set(entry);
  }

  onCloseDocumentModal(): void {
    this.selectedDocumentEntry.set(null);
  }

  onSaveEntryDocument(payload: UploadEntryDocumentPayload): void {
    const onlineNow = this.isOnline();

    this.entries.update((list) =>
      list.map((item) => {
        if (item.orderNumber !== payload.orderNumber) {
          return item;
        }

        const updated: LabEntry = {
          ...item,
          status: payload.closeEntry ? 'Cerrado' : item.status,
          documentName: payload.fileName,
          documentSizeKb: payload.fileSizeKb,
          documentType: payload.documentType,
          synced: onlineNow
        };

        if (!onlineNow) {
          void this.offlineService.queuePendingEntry(updated);
        }

        return updated;
      })
    );

    this.cacheNotice.set(
      onlineNow
        ? `Documento "${payload.fileName}" guardado en la orden #${payload.orderNumber}.`
        : `Sin conexión: documento "${payload.fileName}" guardado en IndexedDB para la orden #${payload.orderNumber}.`
    );

    this.selectedDocumentEntry.set(null);
  }

  onSendEntry(entry: LabEntry): void {
    this.selectedEmailEntry.set(entry);
  }

  onCloseEmailModal(): void {
    this.selectedEmailEntry.set(null);
  }

  onConfirmSendEntryEmail(payload: SendEntryEmailPayload): void {
    if (!this.isOnline()) {
      this.cacheNotice.set(
        `Sin conexión: el envío de la orden #${payload.orderNumber} a ${payload.recipientEmail} quedó registrado para enviarse al volver el internet.`
      );
    } else {
      console.log('Enviar entrada por correo:', payload);
      this.cacheNotice.set(
        `Datos de la orden #${payload.orderNumber} preparados/enviados a ${payload.recipientEmail}.`
      );
    }

    this.selectedEmailEntry.set(null);
  }

  onDeleteEntry(orderNumber: number): void {
    this.entries.update((list) =>
      list.filter((item) => item.orderNumber !== orderNumber)
    );
  }
}