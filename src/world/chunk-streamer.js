import { moveOnPlanet } from "./planet-navigation.js";
const EMPTY_STATE = () => ({ version: 1, objects: {}, data: {} });
export function createChunkStreamer({ generator, store, viewRadius = 2, onLoad = () => {}, onUnload = () => {} }) {
  if (!generator || typeof generator.getChunkAddress !== "function" || typeof generator.generateChunk !== "function") throw new TypeError("MID: a planetary world generator is required.");
  if (!store || typeof store.load !== "function" || typeof store.save !== "function") throw new TypeError("MID: a persistent chunk store is required.");
  if (!Number.isInteger(viewRadius) || viewRadius < 1 || viewRadius > 8) throw new RangeError("MID: chunk view radius must be from 1 to 8.");
  const active = new Map(), pending = new Map();
  let desiredKeys = new Set(), centerKey = null, disposed = false;
  const storageKey = key => `${generator.seed}:${key}`;
  function desiredChunks(position) {
    const result = new Map(), size = generator.chunkSize;
    for (let north = -viewRadius; north <= viewRadius; north += 1) for (let east = -viewRadius; east <= viewRadius; east += 1) {
      const samplePosition = moveOnPlanet(position, east * size, north * size, generator.radiusMeters);
      const address = generator.getChunkAddress(samplePosition.latitude, samplePosition.longitude);
      const key = `${address.row}:${address.column}`;
      if (!result.has(key)) result.set(key, address);
    }
    return result;
  }
  async function loadChunk(key, address) {
    if (active.has(key)) return active.get(key);
    if (pending.has(key)) return pending.get(key);
    const task = (async () => {
      const data = generator.generateChunk(address), saved = await store.load(storageKey(key));
      if (disposed || !desiredKeys.has(key)) return null;
      const chunk = { key, address, data, state: saved?.state ?? EMPTY_STATE(), dirty: false };
      active.set(key, chunk); onLoad(chunk); return chunk;
    })().finally(() => pending.delete(key));
    pending.set(key, task); return task;
  }
  async function saveChunk(chunk) {
    if (!chunk.dirty) return;
    await store.save(storageKey(chunk.key), { version: 1, state: chunk.state });
    chunk.dirty = false;
  }
  async function update(position) {
    if (disposed) throw new Error("MID: chunk streamer has been disposed.");
    if (!position || !Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)) throw new TypeError("MID: chunk streaming requires a valid planetary position.");
    const wanted = desiredChunks(position); desiredKeys = new Set(wanted.keys());
    const center = generator.getChunkAddress(position.latitude, position.longitude);
    centerKey = `${center.row}:${center.column}`;
    const unloads = [];
    for (const [key, chunk] of active) if (!desiredKeys.has(key)) {
      active.delete(key); onUnload(chunk); unloads.push(saveChunk(chunk));
    }
    await Promise.all(unloads);
    await Promise.all([...wanted].map(([key, address]) => loadChunk(key, address)));
    return { centerKey, loadedKeys: [...active.keys()], loadedCount: active.size };
  }
  function getChunk(key) { return active.get(key) ?? null; }
  async function updateChunkState(key, updater) {
    const chunk = active.get(key);
    if (!chunk) throw new RangeError(`MID: chunk ${key} is not currently loaded.`);
    if (typeof updater !== "function") throw new TypeError("MID: chunk state updater must be a function.");
    const next = updater(chunk.state); if (next !== undefined) chunk.state = next;
    chunk.dirty = true; await saveChunk(chunk); return chunk.state;
  }
  async function setObjectState(key, objectId, value) {
    if (typeof objectId !== "string" || !objectId) throw new TypeError("MID: object ID is required.");
    return updateChunkState(key, state => { state.objects ??= {}; state.objects[objectId] = value; });
  }
  async function flush() { await Promise.all([...active.values()].map(saveChunk)); }
  async function dispose() { if (disposed) return; await flush(); disposed = true; await store.close?.(); }
  return { update, getChunk, getChunks: () => [...active.values()], get centerKey() { return centerKey; }, get loadedCount() { return active.size; }, updateChunkState, setObjectState, flush, dispose };
}
