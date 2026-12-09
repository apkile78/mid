import { moveEntityWithCollisions, aabbIntersects } from "./collision.js";

export function createSpatialWorld() {
  const entities = new Map();

  function addEntity(entity) {
    if (entities.has(entity.id)) {
      throw new Error(`Spatial entity id already exists: ${entity.id}`);
    }
    entities.set(entity.id, entity);
    return entity;
  }

  function removeEntity(id) {
    return entities.delete(id);
  }

  function getEntity(id) {
    return entities.get(id) ?? null;
  }

  function getEntities() {
    return [...entities.values()];
  }

  function getColliders(excludedId = null) {
    return [...entities.values()].filter((entity) =>
      entity.id !== excludedId && entity.collision?.enabled
    );
  }

  function queryAabb(area, excludedId = area.id ?? null) {
    return [...entities.values()].filter((entity) =>
      entity.id !== excludedId &&
      entity.collision?.enabled &&
      aabbIntersects(area, entity)
    );
  }

  function move(entity, displacement) {
    if (!entities.has(entity.id)) addEntity(entity);
    if (!entity.collision?.enabled) {
      entity.position.x += displacement.x ?? 0;
      entity.position.y += displacement.y ?? 0;
      entity.position.z += displacement.z ?? 0;
      return { position: entity.position, collisions: { x: false, y: false, z: false } };
    }
    return moveEntityWithCollisions(entity, displacement, getColliders(entity.id));
  }

  return { addEntity, removeEntity, getEntity, getEntities, getColliders, queryAabb, move };
}
