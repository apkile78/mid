// Chunk addressing uses world units and works correctly for negative coordinates.
export const CHUNK_SIZE = 32;

export function worldToChunkCoordinate(value, chunkSize = CHUNK_SIZE) {
  if (!Number.isFinite(value) || !Number.isFinite(chunkSize) || chunkSize <= 0) {
    throw new TypeError("World coordinate and positive chunk size must be finite numbers.");
  }
  return Math.floor(value / chunkSize);
}

export function worldToChunk(position, chunkSize = CHUNK_SIZE) {
  return {
    x: worldToChunkCoordinate(position.x, chunkSize),
    z: worldToChunkCoordinate(position.z, chunkSize)
  };
}

export function chunkKey(chunkX, chunkZ) {
  return `${chunkX},${chunkZ}`;
}

export function getChunkBounds(chunkX, chunkZ, chunkSize = CHUNK_SIZE) {
  const minX = chunkX * chunkSize;
  const minZ = chunkZ * chunkSize;
  return {
    minX,
    minZ,
    maxX: minX + chunkSize,
    maxZ: minZ + chunkSize
  };
}

export function worldToChunkLocal(position, chunkSize = CHUNK_SIZE) {
  const chunk = worldToChunk(position, chunkSize);
  return {
    chunk,
    local: {
      x: position.x - chunk.x * chunkSize,
      z: position.z - chunk.z * chunkSize
    }
  };
}
