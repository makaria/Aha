const DB_NAME = "aha-games-db";
const DB_VERSION = 1;

export interface ConfigRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
}

export interface HistoryRecord {
  id?: number;
  game: string;
  playedAt: number;
  data: unknown;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function resetIdbCacheForTests(): void {
  dbPromise = null;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("config")) {
          db.createObjectStore("config", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("history")) {
          const store = db.createObjectStore("history", {
            keyPath: "id",
            autoIncrement: true,
          });
          store.createIndex("byGame", "game", { unique: false });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function runTx<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  fallback: T,
  execute: (tx: IDBTransaction, resolve: (value: T) => void) => void,
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const db = await openDb();
    if (!db) return fallback;

    let tx: IDBTransaction;
    try {
      tx = db.transaction(storeNames, mode);
    } catch {
      // Closed/evicted IDBDatabase (e.g. iOS Safari PWA resume): clear cache and reopen once.
      dbPromise = null;
      continue;
    }

    return new Promise<T>((resolve) => {
      try {
        execute(tx, resolve);
      } catch {
        resolve(fallback);
      }
    });
  }
  return fallback;
}

export async function isIdbAvailable(): Promise<boolean> {
  const db = await openDb();
  return db !== null;
}

export async function idbGetConfig<T>(key: string): Promise<T | null> {
  return runTx<T | null>("config", "readonly", null, (tx, resolve) => {
    const req = tx.objectStore("config").get(key);
    req.onsuccess = () => {
      const rec = req.result as ConfigRecord<T> | undefined;
      resolve(rec ? rec.value : null);
    };
    req.onerror = () => resolve(null);
    tx.onabort = () => resolve(null);
  });
}

export async function idbSetConfig<T>(key: string, value: T): Promise<void> {
  return runTx<void>("config", "readwrite", undefined, (tx, resolve) => {
    tx.objectStore("config").put({ key, value, updatedAt: Date.now() } satisfies ConfigRecord<T>);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export async function idbDeleteConfig(key: string): Promise<void> {
  return runTx<void>("config", "readwrite", undefined, (tx, resolve) => {
    tx.objectStore("config").delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export async function idbAddHistory<T>(
  game: string,
  data: T,
  maxEntries = 100,
): Promise<number | null> {
  return runTx<number | null>("history", "readwrite", null, (tx, resolve) => {
    const store = tx.objectStore("history");
    const addReq = store.add({ game, playedAt: Date.now(), data } satisfies HistoryRecord);

    let insertedId: number | null = null;
    addReq.onsuccess = () => {
      insertedId = typeof addReq.result === "number" ? addReq.result : null;
      const idxReq = store.index("byGame").getAllKeys(game);
      idxReq.onsuccess = () => {
        const keys = idxReq.result as number[];
        if (keys.length > maxEntries) {
          const toDelete = keys.slice(0, keys.length - maxEntries);
          for (const key of toDelete) {
            store.delete(key);
          }
        }
      };
    };

    tx.oncomplete = () => resolve(insertedId);
    tx.onerror = () => resolve(null);
    tx.onabort = () => resolve(null);
  });
}

export async function idbListHistory<T>(
  game: string,
  limit = 100,
): Promise<Array<{ id: number; playedAt: number; data: T }>> {
  return runTx<Array<{ id: number; playedAt: number; data: T }>>(
    "history",
    "readonly",
    [],
    (tx, resolve) => {
      const req = tx.objectStore("history").index("byGame").getAll(game);
      req.onsuccess = () => {
        const records = (req.result as Array<HistoryRecord & { id: number }>)
          .sort((a, b) => b.playedAt - a.playedAt)
          .slice(0, limit)
          .map((r) => ({ id: r.id, playedAt: r.playedAt, data: r.data as T }));
        resolve(records);
      };
      req.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    },
  );
}

export async function idbDeleteHistoryEntry(id: number): Promise<void> {
  await runTx<void>("history", "readwrite", undefined, (tx, resolve) => {
    tx.objectStore("history").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export async function idbClearHistory(game: string): Promise<void> {
  return runTx<void>("history", "readwrite", undefined, (tx, resolve) => {
    const store = tx.objectStore("history");
    const req = store.index("byGame").getAllKeys(game);
    req.onsuccess = () => {
      for (const key of req.result) {
        store.delete(key);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}
