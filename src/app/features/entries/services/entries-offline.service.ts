import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NetworkStatusService } from '../../../shared/services/network-status.service';
import { IndexedDbService } from '../../../shared/services/indexed-db.service';
import { LabEntry } from '../pages/entries-page/entries-page';

@Injectable({
  providedIn: 'root'
})
export class EntriesOfflineService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly indexedDb = inject(IndexedDbService);

  isOnline = this.networkStatus.isOnline;
  pendingSyncCount = signal<number>(0);

  constructor() {
    if (this.isBrowser) {
      void this.refreshPendingCount();
    }
  }

  async loadEntriesFromCache(): Promise<LabEntry[] | null> {
    if (!this.isBrowser) return null;
    try {
      const entries = await this.indexedDb.getAll<LabEntry>('entries');
      return entries.length > 0 ? entries : null;
    } catch {
      return null;
    }
  }

  async saveEntriesToCache(entries: LabEntry[]): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await this.indexedDb.replaceAll('entries', entries);
    } catch {
      // Evita ruido en consola si IndexedDB no está disponible
    }
  }

  async queuePendingEntry(entry: LabEntry): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await this.indexedDb.put('pending_entries', entry);
      await this.refreshPendingCount();
    } catch {
      // Evita ruido en consola si IndexedDB no está disponible
    }
  }

  async getPendingEntries(): Promise<LabEntry[]> {
    if (!this.isBrowser) return [];
    try {
      return await this.indexedDb.getAll<LabEntry>('pending_entries');
    } catch {
      return [];
    }
  }

  async clearPendingEntries(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await this.indexedDb.clear('pending_entries');
      this.pendingSyncCount.set(0);
    } catch {
      // Evita ruido en consola si IndexedDB no está disponible
    }
  }

  private async refreshPendingCount(): Promise<void> {
    if (!this.isBrowser) return;
    const pending = await this.getPendingEntries();
    this.pendingSyncCount.set(pending.length);
  }
}