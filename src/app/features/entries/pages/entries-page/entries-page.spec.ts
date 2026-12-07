import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed, getTestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting
} from '@angular/platform-browser/testing';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntriesPage, LabEntry } from './entries-page';
import { NewEntryPayload } from '../../components/entry-form-modal/entry-form-modal';
import { IndexedDbService } from '../../../../shared/services/indexed-db.service';
import { NetworkStatusService } from '../../../../shared/services/network-status.service';
import { SupabaseService } from '../../../../shared/services/supabase.service';
import { AuthService } from '../../../auth/services/auth.service';

beforeAll(() => {
  const testBed = getTestBed();
  if (!testBed.platform) {
    testBed.initTestEnvironment(
      BrowserTestingModule,
      platformBrowserTesting(),
      {
        teardown: { destroyAfterEach: true }
      }
    );
  }
});

function overrideComponentTemplates(component: Type<unknown>): void {
  TestBed.overrideComponent(component, {
    set: {
      template: '<div></div>',
      styles: ['']
    }
  });
}

function createSamplePayload(): NewEntryPayload {
  return {
    patientName: 'Carlos Mendoza',
    patientAge: 34,
    patientGender: 'Masculino',
    doctorId: 'doc-10',
    doctorName: 'Dra. Elena Ríos',
    deliveryAt: '2026-12-10 10:00:00',
    studies: [{ name: 'Química Sanguínea' }]
  } as unknown as NewEntryPayload;
}

describe('EntriesPage - Modal para añadir entrada', () => {
  let component: EntriesPage;
  let fixture: ComponentFixture<EntriesPage>;

  const isOnlineSignal = signal(true);
  const currentUserSignal = signal<{
    id: string;
    role: string;
    full_name: string;
  } | null>({
    id: 'doc-10',
    role: 'medico',
    full_name: 'Dra. Elena Ríos'
  });

  const singleMock = vi.fn();
  const selectMock = vi.fn(() => ({ single: singleMock }));
  const insertMock = vi.fn(() => ({ select: selectMock }));
  const orderMock = vi.fn().mockResolvedValue({ data: [], error: null });
  const selectListMock = vi.fn(() => ({ order: orderMock }));
  const fromMock = vi.fn(() => ({
    select: selectListMock,
    insert: insertMock
  }));

  const supabaseClientMock = {
    from: fromMock
  };

  const supabaseServiceMock = {
    getClient: vi.fn(() => supabaseClientMock)
  };

  const networkStatusMock = {
    isOnline: isOnlineSignal
  };

  const indexedDbMock = {
    getAll: vi.fn().mockResolvedValue([] as LabEntry[]),
    replaceAll: vi.fn().mockResolvedValue(undefined),
    put: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined)
  };

  const authServiceMock = {
    currentUser: currentUserSignal
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    isOnlineSignal.set(true);
    currentUserSignal.set({
      id: 'doc-10',
      role: 'medico',
      full_name: 'Dra. Elena Ríos'
    });
    indexedDbMock.getAll.mockResolvedValue([]);

    overrideComponentTemplates(EntriesPage);

    await TestBed.configureTestingModule({
      imports: [EntriesPage],
      providers: [
        { provide: SupabaseService, useValue: supabaseServiceMock },
        { provide: NetworkStatusService, useValue: networkStatusMock },
        { provide: IndexedDbService, useValue: indexedDbMock },
        { provide: AuthService, useValue: authServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(EntriesPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('debe abrir y cerrar el modal para añadir una entrada', () => {
    expect(component.isNewEntryModalOpen()).toBe(false);

    component.onNewEntry();
    expect(component.isNewEntryModalOpen()).toBe(true);

    component.onCloseNewEntryModal();
    expect(component.isNewEntryModalOpen()).toBe(false);
  });

  it('debe guardar una nueva entrada en Supabase con el siguiente order_number y cerrar el modal', async () => {
    const payload = createSamplePayload();

    component.entries.set([
      {
        orderNumber: 5,
        study: 'Analisis de Sangre',
        patient: 'Paciente Previo',
        age: 40,
        gender: 'Femenino',
        status: 'Cerrado',
        createdAt: '2026-12-01 08:00:00',
        deliveryAt: '2026-12-02 08:00:00',
        doctorId: 'doc-10',
        doctorName: 'Dra. Elena Ríos'
      }
    ]);

    singleMock.mockResolvedValue({
      data: {
        id: 'entry-uuid-1',
        order_number: 6,
        study_name: 'Química Sanguínea',
        patient_name: 'Carlos Mendoza',
        patient_age: 34,
        patient_gender: 'Masculino',
        status: 'Abierto',
        result_file_url: null,
        doctor_id: 'doc-10',
        doctor_name: 'Dra. Elena Ríos',
        created_at: '2026-12-06T20:00:00.000Z',
        delivery_at: '2026-12-10T10:00:00.000Z'
      },
      error: null
    });

    component.onNewEntry();
    await component.onSaveNewEntry(payload);

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        order_number: 6,
        study_name: 'Química Sanguínea',
        patient_name: 'Carlos Mendoza',
        doctor_id: 'doc-10',
        doctor_name: 'Dra. Elena Ríos',
        status: 'Abierto'
      })
    );
    expect(
      component.entries().some((e) => e.orderNumber === 6 && e.patient === 'Carlos Mendoza')
    ).toBe(true);
    expect(component.isNewEntryModalOpen()).toBe(false);
    expect(component.cacheNotice()).toContain('Entrada #6 guardada en la base de datos.');
  });

  it('debe mostrar mensaje de error sin cerrar el modal ante duplicidad en entries_order_number_key', async () => {
    const payload = createSamplePayload();

    singleMock.mockResolvedValue({
      data: null,
      error: {
        message: 'duplicate key value violates unique constraint "entries_order_number_key"'
      }
    });

    component.onNewEntry();
    await component.onSaveNewEntry(payload);

    expect(component.cacheNotice()).toContain('entries_order_number_key');
    expect(component.isNewEntryModalOpen()).toBe(true);
  });

  it('debe guardar en pending_entries cuando no hay conexión a internet', async () => {
    const payload = createSamplePayload();
    isOnlineSignal.set(false);

    component.onNewEntry();
    await component.onSaveNewEntry(payload);

    expect(indexedDbMock.put).toHaveBeenCalledWith(
      'pending_entries',
      expect.objectContaining({
        patient: 'Carlos Mendoza',
        synced: false
      })
    );
    expect(component.pendingSyncCount()).toBe(1);
    expect(component.isNewEntryModalOpen()).toBe(false);
  });
});