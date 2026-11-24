import type { HistoryEntry } from "./historyState";

export interface HistoryStore {
  load(): Promise<HistoryEntry[]>;
  save(entries: HistoryEntry[]): Promise<void>;
  clear(): Promise<void>;
}

const DATABASE_NAME = "zen-json-formatter";
const STORE_NAME = "history";
const ENTRIES_KEY = "entries";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// The whole history (at most MAX_HISTORY_ENTRIES) is one record, so every change is a single put.
export function createIndexedDbHistoryStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): HistoryStore {
  let database: Promise<IDBDatabase> | undefined;

  function open(): Promise<IDBDatabase> {
    if (!factory) return Promise.reject(new Error("IndexedDB is unavailable"));
    database ??= new Promise((resolve, reject) => {
      const request = factory.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return database;
  }

  async function run<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const transaction = (await open()).transaction(STORE_NAME, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      const fail = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
      transaction.onerror = fail;
      transaction.onabort = fail;
    });
    const request = action(transaction.objectStore(STORE_NAME));
    transaction.commit?.();
    const [result] = await Promise.all([requestResult(request), done]);
    return result;
  }

  return {
    async load() {
      const value: unknown = await run("readonly", (store) => store.get(ENTRIES_KEY));
      return Array.isArray(value) ? (value as HistoryEntry[]) : [];
    },
    async save(entries) {
      await run("readwrite", (store) => store.put(entries, ENTRIES_KEY));
    },
    async clear() {
      await run("readwrite", (store) => store.clear());
    },
  };
}
