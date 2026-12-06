import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type StoreName = 'entries' | 'pending_entries' | 'patients' | 'doctors' | 'studies' | 'users';

@Injectable({
  providedIn: 'root'
})
export class IndexedDbService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly dbName = 'exlabs_offline_db';
  private readonly dbVersion = 5;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDatabase(): Promise<IDBDatabase> {
    if (!this.isBrowser || typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB solo está disponible en el navegador.'));
    }

    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('entries')) {
          db.createObjectStore('entries', { keyPath: 'orderNumber' });
        }

        if (!db.objectStoreNames.contains('pending_entries')) {
          db.createObjectStore('pending_entries', { keyPath: 'orderNumber' });
        }

        if (!db.objectStoreNames.contains('patients')) {
          db.createObjectStore('patients', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('doctors')) {
          db.createObjectStore('doctors', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('studies')) {
          db.createObjectStore('studies', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('users')) {
          db.createObjectStore('users', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  async getAll<T>(storeName: StoreName): Promise<T[]> {
    if (!this.isBrowser) return [];
    try {
      const db = await this.openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();

        request.onsuccess = () => resolve((request.result as T[]) ?? []);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return [];
    }
  }

  async put<T>(storeName: StoreName, item: T): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.put(item);

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // En SSR o entornos sin IndexedDB se omite sin romper el render
    }
  }

  async replaceAll<T>(storeName: StoreName, items: T[]): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();

        for (const item of items) {
          store.put(item);
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // En SSR o entornos sin IndexedDB se omite sin romper el render
    }
  }

  async delete(storeName: StoreName, key: IDBValidKey): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.delete(key);

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // En SSR o entornos sin IndexedDB se omite sin romper el render
    }
  }

  async clear(storeName: StoreName): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // En SSR o entornos sin IndexedDB se omite sin romper el render
    }
  }
}