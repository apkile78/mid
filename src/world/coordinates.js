// MID world-space coordinates are independent of Three.js and screen space.
// X/Z describe the ground plane; Y is elevation.
export function createVector3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function addVector3(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subtractVector3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVector3(vector, scale) {
  return { x: vector.x * scale, y: vector.y * scale, z: vector.z * scale };
}

export function distanceSquared3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}
