/* The browser's database (IndexedDB), wrapped as the small key-value store the
   song engine saves through (`KV` in core/song/persist.ts). The engine never
   names the browser; the app passes one of these in. */
import { memoryKV, type KV } from '../core/song/persist';

export function idbKV(dbName = 'loopbox', storeName = 'song'): KV {
  let opening: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> =>
    (opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(storeName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = f(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    get: (key) => run('readonly', (s) => s.get(key)),
    set: async (key, value) => { await run('readwrite', (s) => s.put(value, key)); },
    del: async (key) => { await run('readwrite', (s) => s.delete(key)); },
  };
}

/** The browser's database, or memory when the browser refuses storage (some private windows): the song is then kept for this visit only. */
export function openSongStore(): KV {
  try {
    if (typeof indexedDB !== 'undefined') return idbKV();
  } catch {
    /* fall through */
  }
  return memoryKV();
}

let askedToKeep = false;

/** Asks the browser once not to clear this site's storage under pressure. Where the browser
    decides by itself there is no prompt; the answer is not shown (docs/redesign/07). */
export function keepStorage(): void {
  if (askedToKeep) return;
  askedToKeep = true;
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* not offered here */
  }
}

/** A channel between this site's open tabs, or null where the browser has none. */
export function tabChannel(name = 'loopbox'): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name);
  } catch {
    return null;
  }
}
