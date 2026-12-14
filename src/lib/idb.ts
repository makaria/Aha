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

export async function isIdbAvailable(): Promise<boolean> {
  const db = await openDb();
  return db !== null;
}

export async function idbGetConfig<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction("config", "readonly");
      const req = tx.objectStore("config").get(key);
      req.onsuccess = () => {
        const rec = req.result as ConfigRecord<T> | undefined;
        resolve(rec ? rec.value : null);
      };
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSetConfig<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction("config", "readwrite");
      tx.objectStore("config").put({ key, value, updatedAt: Date.now() } satisfies ConfigRecord<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbAddHistory<T>(
  game: string,
  data: T,
  maxEntries = 100,
): Promise<number | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction("history", "readwrite");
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
    } catch {
      resolve(null);
    }
  });
}

export async function idbListHistory<T>(
  game: string,
  limit = 50,
): Promise<Array<{ id: number; playedAt: number; data: T }>> {
  const db = await openDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction("history", "readonly");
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
    } catch {
      resolve([]);
    }
  });
}

export async function idbClearHistory(game: string): Promise<void> {
  const db = await openDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction("history", "readwrite");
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
    } catch {
      resolve();
    }
  });
}
