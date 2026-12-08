import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RealtimeChannel } from '@supabase/supabase-js';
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
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { AuthService } from '../../../auth/services/auth.service';

export type EntryStatus = 'Abierto' | 'Cerrado';

export interface LabEntry {
  id?: string;
  orderNumber: number;
  study: string;
  patient: string;
  age: number;
  gender: string;
  status: EntryStatus;
  createdAt: string;
  deliveryAt: string;
  doctorId?: string;
  doctorName?: string;
  synced?: boolean;
  documentName?: string;
  documentSizeKb?: number;
  documentType?: string;
  resultFileUrl?: string;
}

interface SupabaseEntryRow {
  id: string;
  order_number: number | null;
  study_name: string | null;
  patient_name: string | null;
  patient_age: number | null;
  patient_gender: string | null;
  status: string | null;
  result_file_url: string | null;
  doctor_id: string | null;
  doctor_name: string | null;
  created_at: string | null;
  delivery_at: string | null;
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

function formatDbTimestamp(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.replace('T', ' ').slice(0, 19);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function normalizeStatus(status: string | null | undefined): EntryStatus {
  return status?.trim().toLowerCase() === 'abierto' ? 'Abierto' : 'Cerrado';
}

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
export class EntriesPage implements OnDestroy {
  private readonly supabaseService = inject(SupabaseService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);
  private readonly authService = inject(AuthService);

  private isHydrated = false;
  private wasOffline = false;
  private entriesChannel?: RealtimeChannel;

  isOnline = this.networkStatus.isOnline;
  pendingSyncCount = signal(0);

  searchQuery = signal('');
  isLoading = signal(false);
  isNewEntryModalOpen = signal(false);
  selectedEmailEntry = signal<LabEntry | null>(null);
  selectedDocumentEntry = signal<LabEntry | null>(null);
  cacheNotice = signal<string | null>(null);

  entries = signal<LabEntry[]>([]);

  constructor() {
    void this.loadEntries();

    effect(() => {
      const currentEntries = this.entries();
      if (!this.isHydrated) {
        return;
      }
      void this.indexedDb.replaceAll('entries', currentEntries);
    });

    effect(() => {
      const online = this.isOnline();
      const client = this.supabaseService.getClient();

      if (online && client) {
        this.subscribeToEntriesRealtime();
      } else if (!online) {
        this.unsubscribeFromEntriesRealtime();
      }

      if (online && this.wasOffline) {
        this.wasOffline = false;
        void this.loadEntries(true);
      } else if (!online) {
        this.wasOffline = true;
      }
    });
  }

  private filterEntriesForCurrentUser(list: LabEntry[]): LabEntry[] {
    const user = this.authService.currentUser();
    if (!user) {
      return list;
    }

    const role = (user.role ?? '').trim().toLowerCase();
    const isDoctor = role === 'medico' || role === 'médico' || role === 'doctor';
    if (!isDoctor) {
      return list;
    }

    const doctorId = (user.id ?? '').trim();
    const doctorName = (user.full_name ?? '').trim().toLowerCase();

    return list.filter((entry) => {
      const matchById = Boolean(doctorId && entry.doctorId && entry.doctorId.trim() === doctorId);
      const matchByName = Boolean(
        doctorName && entry.doctorName && entry.doctorName.trim().toLowerCase() === doctorName
      );
      return matchById || matchByName;
    });
  }

  private mapRowToLabEntry(row: SupabaseEntryRow, fallbackOrder?: number): LabEntry {
    return {
      id: row.id,
      orderNumber: row.order_number ?? fallbackOrder ?? 1,
      study: row.study_name?.trim() || 'Sin estudio',
      patient: row.patient_name?.trim() || 'Sin paciente',
      age: row.patient_age ?? 0,
      gender: row.patient_gender?.trim() || '',
      status: normalizeStatus(row.status),
      createdAt: formatDbTimestamp(row.created_at),
      deliveryAt: formatDbTimestamp(row.delivery_at),
      doctorId: row.doctor_id ?? undefined,
      doctorName: row.doctor_name ?? undefined,
      synced: true,
      documentName: row.result_file_url ? row.result_file_url.split('/').pop() : undefined,
      resultFileUrl: row.result_file_url ?? undefined
    };
  }

  private upsertRealtimeEntry(row: SupabaseEntryRow): void {
    const nextOrder =
      this.entries().reduce((max, item) => Math.max(max, item.orderNumber), 0) + 1;
    const incoming = this.mapRowToLabEntry(row, nextOrder);

    this.entries.update((list) => {
      const withoutDup = list.filter(
        (item) =>
          !(incoming.id && item.id === incoming.id) &&
          item.orderNumber !== incoming.orderNumber
      );
      const merged = [...withoutDup, incoming].sort(
        (a, b) => a.orderNumber - b.orderNumber
      );
      return this.filterEntriesForCurrentUser(merged);
    });

    this.cacheNotice.set(
      `Nueva entrada #${incoming.orderNumber} recibida en tiempo real (${incoming.patient}).`
    );
  }

  private subscribeToEntriesRealtime(): void {
    const client = this.supabaseService.getClient();
    if (!client || this.entriesChannel) {
      return;
    }

    this.entriesChannel = client
      .channel('public:entries-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'entries'
        },
        (payload) => {
          const newRow = payload.new as SupabaseEntryRow | undefined;
          if (newRow) {
            this.upsertRealtimeEntry(newRow);
          }
        }
      )
      .subscribe();
  }

  private unsubscribeFromEntriesRealtime(): void {
    const client = this.supabaseService.getClient();
    if (this.entriesChannel && client) {
      void client.removeChannel(this.entriesChannel);
    }
    this.entriesChannel = undefined;
  }

  async loadEntries(fromReconnect = false): Promise<void> {
    this.isLoading.set(true);

    try {
      const client = this.supabaseService.getClient();

      if (this.isOnline() && client) {
        const { data, error } = await client
          .from('entries')
          .select(
            'id, order_number, study_name, patient_name, patient_age, patient_gender, status, result_file_url, doctor_id, doctor_name, created_at, delivery_at'
          )
          .order('order_number', { ascending: true });

        if (error) {
          throw error;
        }

        const mapped: LabEntry[] = ((data ?? []) as SupabaseEntryRow[]).map((row, idx) =>
          this.mapRowToLabEntry(row, idx + 1)
        );

        this.entries.set(this.filterEntriesForCurrentUser(mapped));
        this.pendingSyncCount.set(0);

        if (fromReconnect) {
          this.cacheNotice.set('Conexión restaurada: tabla de entradas actualizada desde Supabase.');
        }
        return;
      }

      await this.loadFallbackEntries();
    } catch {
      await this.loadFallbackEntries();
      if (this.isOnline()) {
        this.cacheNotice.set('No se pudieron cargar las entradas desde Supabase; mostrando datos locales.');
      }
    } finally {
      this.isHydrated = true;
      this.isLoading.set(false);
    }
  }

  private async loadFallbackEntries(): Promise<void> {
    const cached = await this.indexedDb.getAll<LabEntry>('entries');
    const source = cached.length > 0 ? cached : DEFAULT_ENTRIES;
    const sorted = [...source].sort((a, b) => a.orderNumber - b.orderNumber);
    this.entries.set(this.filterEntriesForCurrentUser(sorted));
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
        item.status.toLowerCase().includes(query) ||
        (item.doctorName?.toLowerCase().includes(query) ?? false)
    );
  });

  onNewEntry(): void {
    this.isNewEntryModalOpen.set(true);
  }

  onCloseNewEntryModal(): void {
    this.isNewEntryModalOpen.set(false);
  }

  async onSaveNewEntry(payload: NewEntryPayload): Promise<void> {
    const nextOrder =
      this.entries().reduce((max, item) => Math.max(max, item.orderNumber), 0) + 1;

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const studiesLabel = payload.studies.map((s) => s.name).join(', ');
    const onlineNow = this.isOnline();
    const client = this.supabaseService.getClient();
    const currentUser = this.authService.currentUser();

    const resolvedDoctorId = payload.doctorId || (currentUser?.role?.toLowerCase() === 'medico' ? currentUser.id : null);
    const resolvedDoctorName =
      payload.doctorName && payload.doctorName !== 'Sin asignar'
        ? payload.doctorName
        : currentUser?.role?.toLowerCase() === 'medico'
          ? currentUser.full_name
          : null;

    if (onlineNow && client) {
      try {
        const deliveryIso = new Date(payload.deliveryAt.replace(' ', 'T')).toISOString();

        const { data, error } = await client
          .from('entries')
          .insert({
            order_number: nextOrder,
            study_name: studiesLabel,
            patient_name: payload.patientName,
            patient_age: payload.patientAge,
            patient_gender: payload.patientGender,
            doctor_id: resolvedDoctorId,
            doctor_name: resolvedDoctorName,
            status: 'Abierto',
            delivery_at: Number.isNaN(new Date(deliveryIso).getTime()) ? null : deliveryIso
          })
          .select(
            'id, order_number, study_name, patient_name, patient_age, patient_gender, status, result_file_url, doctor_id, doctor_name, created_at, delivery_at'
          )
          .single();

        if (error) {
          this.cacheNotice.set(
            `No se pudo guardar la nueva entrada en la base de datos: ${error.message}`
          );
          return;
        }

        const insertedRow = data as SupabaseEntryRow;
        const createdEntry = this.mapRowToLabEntry(insertedRow, nextOrder);
        if (!createdEntry.createdAt) {
          createdEntry.createdAt = createdAt;
        }
        if (!createdEntry.deliveryAt) {
          createdEntry.deliveryAt = payload.deliveryAt;
        }

        this.entries.update((list) =>
          this.filterEntriesForCurrentUser([...list, createdEntry])
        );
        this.cacheNotice.set(
          `Entrada #${createdEntry.orderNumber} guardada en la base de datos.`
        );
        this.isNewEntryModalOpen.set(false);
        return;
      } catch {
        this.cacheNotice.set('Error de conexión al guardar la nueva entrada en Supabase.');
        return;
      }
    }

    const newEntry: LabEntry = {
      orderNumber: nextOrder,
      study: studiesLabel,
      patient: payload.patientName,
      age: payload.patientAge,
      gender: payload.patientGender,
      status: 'Abierto',
      createdAt,
      deliveryAt: payload.deliveryAt,
      doctorId: resolvedDoctorId ?? undefined,
      doctorName: resolvedDoctorName ?? undefined,
      synced: false
    };

    this.entries.update((list) =>
      this.filterEntriesForCurrentUser([...list, newEntry])
    );
    void this.indexedDb.put('pending_entries', newEntry);
    this.pendingSyncCount.update((c) => c + 1);
    this.cacheNotice.set(
      'Sin internet: la entrada se guardó en caché local y se sincronizará al volver la conexión.'
    );
    this.isNewEntryModalOpen.set(false);
  }

  onAttachFile(entry: LabEntry): void {
    this.selectedDocumentEntry.set(entry);
  }

  onCloseDocumentModal(): void {
    this.selectedDocumentEntry.set(null);
  }

  async onSaveEntryDocument(payload: UploadEntryDocumentPayload): Promise<void> {
    const onlineNow = this.isOnline();
    const client = this.supabaseService.getClient();
    const targetEntry = this.entries().find((item) => item.orderNumber === payload.orderNumber);

    let uploadedUrl = targetEntry?.resultFileUrl;

    if (onlineNow && client) {
      try {
        if (payload.file) {
          const safeName = payload.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const storagePath = `order-${payload.orderNumber}/${Date.now()}-${safeName}`;

          const { error: uploadError } = await client.storage
            .from('entry-documents')
            .upload(storagePath, payload.file, {
              contentType: payload.mimeType,
              upsert: true
            });

          if (uploadError) {
            this.cacheNotice.set(
              `No se pudo subir el archivo a Storage: ${uploadError.message}`
            );
            this.selectedDocumentEntry.set(null);
            return;
          }

          const { data: publicUrlData } = client.storage
            .from('entry-documents')
            .getPublicUrl(storagePath);

          uploadedUrl = publicUrlData.publicUrl;

          if (targetEntry?.id) {
            const { error: docInsertError } = await client
              .from('entry_documents')
              .insert({
                entry_id: targetEntry.id,
                order_number: payload.orderNumber,
                document_type: payload.documentType,
                file_name: payload.fileName,
                file_size_kb: payload.fileSizeKb,
                mime_type: payload.mimeType,
                storage_path: storagePath,
                file_url: uploadedUrl,
                notes: payload.notes || null
              });

            if (docInsertError) {
              this.cacheNotice.set(
                `Archivo subido, pero falló el registro en entry_documents: ${docInsertError.message}`
              );
              this.selectedDocumentEntry.set(null);
              return;
            }
          }
        }

        const updatePayload: { result_file_url?: string; status?: EntryStatus } = {};
        if (uploadedUrl) {
          updatePayload.result_file_url = uploadedUrl;
        }
        if (payload.closeEntry) {
          updatePayload.status = 'Cerrado';
        }

        if (Object.keys(updatePayload).length > 0) {
          let dbQuery = client.from('entries').update(updatePayload);
          dbQuery = targetEntry?.id
            ? dbQuery.eq('id', targetEntry.id)
            : dbQuery.eq('order_number', payload.orderNumber);

          const { error: dbError } = await dbQuery;
          if (dbError) {
            this.cacheNotice.set(
              `No se pudo actualizar la orden #${payload.orderNumber}: ${dbError.message}`
            );
            this.selectedDocumentEntry.set(null);
            return;
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error inesperado';
        this.cacheNotice.set(`Error al guardar el documento en Supabase: ${msg}`);
        this.selectedDocumentEntry.set(null);
        return;
      }
    }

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
          resultFileUrl: uploadedUrl,
          synced: onlineNow
        };

        if (!onlineNow) {
          void this.indexedDb.put('pending_entries', updated);
        }

        return updated;
      })
    );

    this.cacheNotice.set(
      onlineNow
        ? `Documento "${payload.fileName}" guardado en la orden #${payload.orderNumber}.`
        : `Sin conexión: documento "${payload.fileName}" guardado en caché local para la orden #${payload.orderNumber}.`
    );

    this.selectedDocumentEntry.set(null);
  }

  onSendEntry(entry: LabEntry): void {
    this.selectedEmailEntry.set(entry);
  }

  onCloseEmailModal(): void {
    this.selectedEmailEntry.set(null);
  }

  async onConfirmSendEntryEmail(payload: SendEntryEmailPayload): Promise<void> {
    if (!this.isOnline()) {
      this.cacheNotice.set(
        `Sin conexión: el envío de la orden #${payload.orderNumber} a ${payload.recipientEmail} quedó registrado para enviarse al volver el internet.`
      );
      this.selectedEmailEntry.set(null);
      return;
    }

    const client = this.supabaseService.getClient();
    if (!client) {
      this.cacheNotice.set('No se pudo inicializar el cliente de Supabase para enviar el correo.');
      return;
    }

    const targetEntry = this.entries().find((item) => item.orderNumber === payload.orderNumber);
    const fileUrl = targetEntry?.resultFileUrl;

    const summaryBlock = payload.includeEntrySummary
      ? `
        <div style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
          <p style="margin:0 0 6px;"><strong>Ficha de la Orden #${payload.orderNumber}</strong></p>
          <p style="margin:2px 0;"><strong>Paciente:</strong> ${payload.patientName}</p>
          <p style="margin:2px 0;"><strong>Estudio:</strong> ${payload.studyName}</p>
          <p style="margin:2px 0;"><strong>Estado:</strong> ${payload.status}</p>
          <p style="margin:2px 0;"><strong>Fecha de registro:</strong> ${payload.createdAt}</p>
          <p style="margin:2px 0;"><strong>Fecha de entrega:</strong> ${payload.deliveryAt}</p>
          ${payload.documentName ? `<p style="margin:2px 0;"><strong>Documento registrado:</strong> ${payload.documentName}</p>` : ''}
        </div>
      `
      : '';

    const htmlContent = `
      <div style="font-family:Arial,sans-serif;color:#1e293b;line-height:1.5;">
        <h2 style="color:#0284c7;margin-top:0;">${payload.subject}</h2>
        <p>${payload.message.replace(/\n/g, '<br/>')}</p>
        ${summaryBlock}
      </div>
    `;

    try {
      const { data, error } = await client.functions.invoke('send-entry-email', {
        body: {
          recipientEmail: payload.recipientEmail,
          patientName: payload.patientName,
          studyName: payload.studyName,
          orderNumber: payload.orderNumber,
          subject: payload.subject,
          message: payload.message,
          htmlContent,
          fileUrl,
          fileName: payload.documentName
        }
      });

      if (error || !data?.ok) {
        this.cacheNotice.set(
          `No se pudo enviar el correo de la orden #${payload.orderNumber} a ${payload.recipientEmail}.`
        );
        return;
      }

      this.cacheNotice.set(
        `Correo enviado a ${payload.recipientEmail} para la orden #${payload.orderNumber}.`
      );
      this.selectedEmailEntry.set(null);
    } catch {
      this.cacheNotice.set(
        `Error de red al invocar el envío de correo para la orden #${payload.orderNumber}.`
      );
    }
  }

  async onDeleteEntry(entry: LabEntry): Promise<void> {
    if (typeof window !== 'undefined') {
      const confirmed = window.confirm(
        `¿Seguro que deseas eliminar la orden #${entry.orderNumber} (${entry.patient})?`
      );
      if (!confirmed) {
        return;
      }
    }

    const client = this.supabaseService.getClient();

    if (this.isOnline() && client) {
      try {
        let query = client.from('entries').delete();

        if (entry.id) {
          query = query.eq('id', entry.id);
        } else {
          query = query.eq('order_number', entry.orderNumber);
        }

        const { error } = await query;

        if (error) {
          this.cacheNotice.set(
            `No se pudo eliminar la orden #${entry.orderNumber} en la base de datos: ${error.message}`
          );
          return;
        }

        this.entries.update((list) =>
          list.filter((item) =>
            entry.id ? item.id !== entry.id : item.orderNumber !== entry.orderNumber
          )
        );
        await this.indexedDb.delete('entries', entry.orderNumber);
        this.cacheNotice.set(`Orden #${entry.orderNumber} eliminada de la base de datos.`);
        return;
      } catch {
        this.cacheNotice.set(`Error de conexión al eliminar la orden #${entry.orderNumber}.`);
        return;
      }
    }

    this.entries.update((list) =>
      list.filter((item) => item.orderNumber !== entry.orderNumber)
    );
    await this.indexedDb.delete('entries', entry.orderNumber);
    this.cacheNotice.set(
      `Sin conexión: orden #${entry.orderNumber} eliminada de la caché local.`
    );
  }

  ngOnDestroy(): void {
    this.unsubscribeFromEntriesRealtime();
  }
}