/**
 * Tiny IndexedDB key-value wrapper with a localStorage fallback.
 * Used for the content cache (large text JSON) and for user data
 * (settings, bookmarks, journal) via the Zustand store.
 */

const DB_NAME = "gita-sarathi";
const DB_VERSION = 1;
const STORES = ["kv", "content"] as const;
export type StoreName = (typeof STORES)[number];

const LS_PREFIX = "gita-sarathi:";

let dbPromise: Promise<IDBDatabase> | null = null;

function idbAvailable(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const store of STORES) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
      req.onblocked = () => reject(new Error("IndexedDB open blocked"));
    });
  }
  return dbPromise;
}

async function withStore<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (objectStore: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

export async function idbGet<T>(store: StoreName, key: string): Promise<T | null> {
  try {
    if (!idbAvailable()) {
      const raw = window.localStorage.getItem(LS_PREFIX + store + ":" + key);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const value = await withStore<T>(store, "readonly", (os) => os.get(key) as IDBRequest<T>);
    return (value ?? null) as T | null;
  } catch {
    return null;
  }
}

export async function idbSet<T>(store: StoreName, key: string, value: T): Promise<void> {
  try {
    if (!idbAvailable()) {
      window.localStorage.setItem(LS_PREFIX + store + ":" + key, JSON.stringify(value));
      return;
    }
    await withStore(store, "readwrite", (os) => os.put(value, key) as unknown as IDBRequest<undefined>);
  } catch {
    /* storage failures must never break the reading experience */
  }
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  try {
    if (!idbAvailable()) {
      window.localStorage.removeItem(LS_PREFIX + store + ":" + key);
      return;
    }
    await withStore(store, "readwrite", (os) => os.delete(key) as unknown as IDBRequest<undefined>);
  } catch {
    /* ignore */
  }
}

export async function idbClear(store: StoreName): Promise<void> {
  try {
    if (!idbAvailable()) {
      const prefix = LS_PREFIX + store + ":";
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      keys.forEach((k) => window.localStorage.removeItem(k));
      return;
    }
    await withStore(store, "readwrite", (os) => os.clear() as unknown as IDBRequest<undefined>);
  } catch {
    /* ignore */
  }
}
