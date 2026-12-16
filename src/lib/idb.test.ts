import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { idbDeleteConfig, idbGetConfig, idbSetConfig, resetIdbCacheForTests } from "./idb";

describe("idb resilience on closed/evicted connections", () => {
  afterEach(() => {
    resetIdbCacheForTests();
    vi.unstubAllGlobals();
  });

  it("clears cached dbPromise and retries once when db.transaction throws InvalidStateError", async () => {
    let openCount = 0;
    const stored = new Map<string, unknown>();

    const makeFakeDb = (throwOnTx: boolean) =>
      ({
        objectStoreNames: { contains: () => true },
        onclose: null,
        onversionchange: null,
        close: () => {},
        transaction: () => {
          if (throwOnTx) {
            throw new DOMException("Connection is closing", "InvalidStateError");
          }
          const tx = {
            oncomplete: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onabort: null as (() => void) | null,
            objectStore: () => ({
              get: (key: string) => {
                const req = {
                  result: stored.has(key) ? { key, value: stored.get(key) } : undefined,
                  onsuccess: null as (() => void) | null,
                  onerror: null as (() => void) | null,
                };
                queueMicrotask(() => req.onsuccess?.());
                return req;
              },
              put: (rec: { key: string; value: unknown }) => {
                stored.set(rec.key, rec.value);
                queueMicrotask(() => tx.oncomplete?.());
              },
            }),
          };
          return tx;
        },
      }) as unknown as IDBDatabase;

    vi.stubGlobal("indexedDB", {
      open: () => {
        openCount += 1;
        const db = makeFakeDb(openCount === 1);
        const req = {
          result: db,
          onupgradeneeded: null as (() => void) | null,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onblocked: null as (() => void) | null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    });

    await idbSetConfig("test:key", { ok: true });
    expect(openCount).toBe(2);
    await expect(idbGetConfig<{ ok: boolean }>("test:key")).resolves.toEqual({ ok: true });
  });

  it("deletes a config record with idbDeleteConfig", async () => {
    const stored = new Map<string, unknown>([["test:key", { ok: true }]]);
    vi.stubGlobal("indexedDB", {
      open: () => {
        const tx = {
          oncomplete: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onabort: null as (() => void) | null,
          objectStore: () => ({
            get: (key: string) => {
              const req = {
                result: stored.has(key) ? { key, value: stored.get(key) } : undefined,
                onsuccess: null as (() => void) | null,
                onerror: null as (() => void) | null,
              };
              queueMicrotask(() => req.onsuccess?.());
              return req;
            },
            delete: (key: string) => {
              stored.delete(key);
              queueMicrotask(() => tx.oncomplete?.());
            },
          }),
        };
        const db = {
          objectStoreNames: { contains: () => true },
          onclose: null,
          onversionchange: null,
          close: () => {},
          transaction: () => tx,
        };
        const req = {
          result: db,
          onupgradeneeded: null as (() => void) | null,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onblocked: null as (() => void) | null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    });

    await idbDeleteConfig("test:key");
    expect(stored.has("test:key")).toBe(false);
  });
});
