function boundsFor(entity) {
  const { position, halfExtents } = entity;
  return {
    minX: position.x - halfExtents.x,
    maxX: position.x + halfExtents.x,
    minY: position.y - halfExtents.y,
    maxY: position.y + halfExtents.y,
    minZ: position.z - halfExtents.z,
    maxZ: position.z + halfExtents.z
  };
}

function overlapsOnOtherAxes(a, b, axis) {
  if (axis !== "x" && !(a.maxX > b.minX && a.minX < b.maxX)) return false;
  if (axis !== "y" && !(a.maxY > b.minY && a.minY < b.maxY)) return false;
  if (axis !== "z" && !(a.maxZ > b.minZ && a.minZ < b.maxZ)) return false;
  return true;
}

function moveAxis(entity, colliders, axis, amount) {
  if (amount === 0) return false;

  const position = entity.position;
  const extent = entity.halfExtents[axis];
  const start = position[axis];
  const target = start + amount;
  const minKey = `min${axis.toUpperCase()}`;
  const maxKey = `max${axis.toUpperCase()}`;
  let resolved = target;
  let collided = false;

  for (const collider of colliders) {
    if (!collider.collision?.enabled || collider.id === entity.id) continue;
    const movingBounds = boundsFor(entity);
    const obstacleBounds = boundsFor(collider);
    const shift = target - start;

    movingBounds[minKey] += shift;
    movingBounds[maxKey] += shift;

    if (!overlapsOnOtherAxes(movingBounds, obstacleBounds, axis)) continue;

    if (amount > 0 && start + extent <= obstacleBounds[minKey] &&
        target + extent > obstacleBounds[minKey]) {
      resolved = Math.min(resolved, obstacleBounds[minKey] - extent);
      collided = true;
    } else if (amount < 0 && start - extent >= obstacleBounds[maxKey] &&
        target - extent < obstacleBounds[maxKey]) {
      resolved = Math.max(resolved, obstacleBounds[maxKey] + extent);
      collided = true;
    }
  }

  position[axis] = resolved;
  return collided;
}

// Axis-separated AABB movement is deterministic and independent of rendering.
// Rotated collision shapes and continuous physics can be added behind this API later.
export function moveEntityWithCollisions(entity, displacement, colliders = []) {
  const collisions = {
    x: moveAxis(entity, colliders, "x", displacement.x ?? 0),
    z: moveAxis(entity, colliders, "z", displacement.z ?? 0),
    y: moveAxis(entity, colliders, "y", displacement.y ?? 0)
  };

  return { position: entity.position, collisions };
}

export function aabbIntersects(a, b) {
  const first = boundsFor(a);
  const second = boundsFor(b);
  return first.minX < second.maxX && first.maxX > second.minX &&
    first.minY < second.maxY && first.maxY > second.minY &&
    first.minZ < second.maxZ && first.maxZ > second.minZ;
}
