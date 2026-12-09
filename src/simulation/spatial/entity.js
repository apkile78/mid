import { createVector3 } from "../../world/coordinates.js";

function positiveExtent(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function createSpatialEntity({
  id,
  position = {},
  rotation = {},
  halfExtents = {},
  collisionEnabled = true,
  isStatic = false,
  tags = []
} = {}) {
  if (typeof id !== "string" || id.length === 0) {
    throw new TypeError("Spatial entities require a non-empty string id.");
  }

  return {
    id,
    position: createVector3(position.x ?? 0, position.y ?? 0, position.z ?? 0),
    rotation: createVector3(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0),
    halfExtents: {
      x: positiveExtent(halfExtents.x, 0.5),
      y: positiveExtent(halfExtents.y, 0.5),
      z: positiveExtent(halfExtents.z, 0.5)
    },
    collision: {
      enabled: Boolean(collisionEnabled),
      static: Boolean(isStatic)
    },
    tags: [...tags]
  };
}
