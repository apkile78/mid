function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
export function createMemoryChunkStore(initialEntries = []) {
  const records = new Map(initialEntries.map(([key, value]) => [key, clone(value)]));
  return { async load(key) { return clone(records.get(key) ?? null); }, async save(key, value) { records.set(key, clone(value)); }, async remove(key) { records.delete(key); }, async close() {} };
}
export function createIndexedDbChunkStore({ databaseName = "mid-world-save", storeName = "chunks" } = {}) {
  if (typeof indexedDB === "undefined") return createMemoryChunkStore();
  let databasePromise;
  function database() {
    if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: "key" }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("MID: could not open world save storage."));
      request.onblocked = () => reject(new Error("MID: world save storage upgrade is blocked."));
    });
    return databasePromise;
  }
  async function transact(mode, operation) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      let result = null;
      request.onsuccess = () => { result = request.result ?? null; };
      request.onerror = () => reject(request.error ?? new Error("MID: world save request failed."));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? new Error("MID: world save transaction failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("MID: world save transaction aborted."));
    });
  }
  return {
    async load(key) { const record = await transact("readonly", store => store.get(key)); return record?.value ?? null; },
    async save(key, value) { await transact("readwrite", store => store.put({ key, value: clone(value) })); },
    async remove(key) { await transact("readwrite", store => store.delete(key)); },
    async close() { if (databasePromise) (await databasePromise).close(); databasePromise = null; }
  };
}
