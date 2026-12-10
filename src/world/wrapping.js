// Wrap X/Z positions through a rectangular world without changing elevation.
export function wrapCoordinate(value, min, max) {
  if (![value, min, max].every(Number.isFinite) || max <= min) {
    throw new TypeError("MID: wrapping requires a finite value and increasing finite bounds.");
  }
  const size = max - min;
  return min + (((value - min) % size) + size) % size;
}

export function wrapPosition(position, bounds) {
  if (!position || !bounds) {
    throw new TypeError("MID: a position and world bounds are required.");
  }
  return {
    ...position,
    x: wrapCoordinate(position.x, bounds.minX, bounds.maxX),
    z: wrapCoordinate(position.z, bounds.minZ, bounds.maxZ)
  };
}
