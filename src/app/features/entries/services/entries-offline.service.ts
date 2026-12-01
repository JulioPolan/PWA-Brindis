import { Injectable, signal } from '@angular/core';
import { LabEntry } from '../pages/entries-page/entries-page';

const ENTRIES_CACHE_KEY = 'exlabs_entries_cache_v1';
const PENDING_ENTRIES_KEY = 'exlabs_pending_entries_v1';

@Injectable({
  providedIn: 'root'
})
export class EntriesOfflineService {
  isOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  pendingSyncCount = signal<number>(this.readPending().length);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline.set(true);
      });

      window.addEventListener('offline', () => {
        this.isOnline.set(false);
      });
    }
  }

  saveEntriesToCache(entries: LabEntry[]): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ENTRIES_CACHE_KEY, JSON.stringify(entries));
  }

  loadEntriesFromCache(): LabEntry[] | null {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(ENTRIES_CACHE_KEY);
    if (!raw) return null;

    try {
      return JSON.parse(raw) as LabEntry[];
    } catch {
      return null;
    }
  }

  queuePendingEntry(entry: LabEntry): void {
    if (typeof localStorage === 'undefined') return;
    const current = this.readPending();
    const updated = [...current, entry];
    localStorage.setItem(PENDING_ENTRIES_KEY, JSON.stringify(updated));
    this.pendingSyncCount.set(updated.length);
  }

  clearPendingEntries(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(PENDING_ENTRIES_KEY);
    this.pendingSyncCount.set(0);
  }

  private readPending(): LabEntry[] {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PENDING_ENTRIES_KEY);
    if (!raw) return [];

    try {
      return JSON.parse(raw) as LabEntry[];
    } catch {
      return [];
    }
  }
}