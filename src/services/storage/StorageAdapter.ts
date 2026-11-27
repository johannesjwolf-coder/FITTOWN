/**
 * Speicher-Abstraktion. Heute LocalStorage, später z. B. Cloud-Speicher oder Capacitor Preferences.
 * Alle Methoden sind asynchron, damit ein Netzwerk-Adapter ohne API-Änderung möglich ist.
 */
export interface StorageAdapter {
  readonly name: string;
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly name = 'localStorage';

  private get store(): Storage | null {
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  }

  async read(key: string): Promise<string | null> {
    try {
      return this.store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  async write(key: string, value: string): Promise<void> {
    const s = this.store;
    if (!s) throw new Error('Lokaler Speicher ist nicht verfügbar.');
    try {
      s.setItem(key, value);
    } catch (e) {
      throw new Error('Speichern fehlgeschlagen – ist der Speicher voll oder blockiert?', { cause: e });
    }
  }

  async remove(key: string): Promise<void> {
    try {
      this.store?.removeItem(key);
    } catch {
      /* ignorieren */
    }
  }
}

/** In-Memory-Adapter für Tests und als Fallback, wenn LocalStorage blockiert ist. */
export class MemoryStorageAdapter implements StorageAdapter {
  readonly name = 'memory';
  private data = new Map<string, string>();

  async read(key: string) {
    return this.data.get(key) ?? null;
  }

  async write(key: string, value: string) {
    this.data.set(key, value);
  }

  async remove(key: string) {
    this.data.delete(key);
  }
}

function localStorageWorks(): boolean {
  try {
    const k = '__fittown_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function createDefaultStorage(): StorageAdapter {
  return typeof window !== 'undefined' && localStorageWorks() ? new LocalStorageAdapter() : new MemoryStorageAdapter();
}
