import test from "node:test";
import assert from "node:assert/strict";
import {
  CHUNK_SIZE,
  worldToChunkCoordinate,
  worldToChunk,
  worldToChunkLocal,
  chunkKey,
  getChunkBounds
} from "../src/world/chunks.js";
import { createSpatialEntity } from "../src/simulation/spatial/entity.js";
import { moveEntityWithCollisions, aabbIntersects } from "../src/simulation/spatial/collision.js";
import { createSpatialWorld } from "../src/simulation/spatial/spatial-world.js";

test("the world chunk standard is 64 metres", () => {
  assert.equal(CHUNK_SIZE, 64);
});

test("chunk addressing handles positive and negative world coordinates", () => {
  assert.equal(worldToChunkCoordinate(0), 0);
  assert.equal(worldToChunkCoordinate(63.99), 0);
  assert.equal(worldToChunkCoordinate(64), 1);
  assert.equal(worldToChunkCoordinate(-0.01), -1);
  assert.equal(worldToChunkCoordinate(-64), -1);
  assert.equal(worldToChunkCoordinate(-64.01), -2);
  assert.deepEqual(worldToChunk({ x: -1, z: 129 }), { x: -1, z: 2 });
  assert.deepEqual(worldToChunkLocal({ x: -1, z: 129 }), {
    chunk: { x: -1, z: 2 },
    local: { x: 63, z: 1 }
  });
  assert.deepEqual(getChunkBounds(-1, 2), {
    minX: -64, minZ: 128, maxX: 0, maxZ: 192
  });
  assert.equal(chunkKey(-1, 2), "-1,2");
});

test("chunk addressing can use an explicit alternate size", () => {
  assert.equal(worldToChunkCoordinate(99.99, 100), 0);
  assert.equal(worldToChunkCoordinate(100, 100), 1);
});

test("entities keep independent 3D position, rotation, and collision extents", () => {
  const entity = createSpatialEntity({
    id: "test-entity",
    position: { x: 2, y: 3, z: 4 },
    rotation: { y: 1 },
    halfExtents: { x: 1, y: 2, z: 3 }
  });
  assert.deepEqual(entity.position, { x: 2, y: 3, z: 4 });
  assert.deepEqual(entity.rotation, { x: 0, y: 1, z: 0 });
  assert.deepEqual(entity.halfExtents, { x: 1, y: 2, z: 3 });
});

test("AABB movement stops at an obstacle on the X axis", () => {
  const mover = createSpatialEntity({ id: "mover", halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
  const wall = createSpatialEntity({
    id: "wall", position: { x: 2, y: 0, z: 0 },
    halfExtents: { x: 0.5, y: 1, z: 1 }, isStatic: true
  });
  const result = moveEntityWithCollisions(mover, { x: 2, y: 0, z: 0 }, [wall]);
  assert.equal(result.position.x, 1);
  assert.equal(result.collisions.x, true);
});

test("AABB movement resolves Z and Y independently", () => {
  const moverZ = createSpatialEntity({ id: "mover-z", halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
  const wallZ = createSpatialEntity({
    id: "wall-z", position: { x: 0, y: 0, z: 2 },
    halfExtents: { x: 1, y: 1, z: 0.5 }, isStatic: true
  });
  const zResult = moveEntityWithCollisions(moverZ, { x: 0, y: 0, z: 2 }, [wallZ]);
  assert.equal(zResult.position.z, 1);
  assert.equal(zResult.collisions.z, true);

  const moverY = createSpatialEntity({ id: "mover-y", halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
  const wallY = createSpatialEntity({
    id: "wall-y", position: { x: 0, y: 2, z: 0 },
    halfExtents: { x: 1, y: 0.5, z: 1 }, isStatic: true
  });
  const yResult = moveEntityWithCollisions(moverY, { x: 0, y: 2, z: 0 }, [wallY]);
  assert.equal(yResult.position.y, 1);
  assert.equal(yResult.collisions.y, true);
});

test("entities do not collide when separated on a non-moving axis", () => {
  const mover = createSpatialEntity({ id: "mover", halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
  const overhead = createSpatialEntity({
    id: "overhead", position: { x: 2, y: 4, z: 0 },
    halfExtents: { x: 0.5, y: 0.5, z: 0.5 }, isStatic: true
  });
  const result = moveEntityWithCollisions(mover, { x: 3, y: 0, z: 0 }, [overhead]);
  assert.equal(result.position.x, 3);
  assert.equal(result.collisions.x, false);
});

test("spatial world registers, queries, moves, and removes entities", () => {
  const world = createSpatialWorld();
  const actor = createSpatialEntity({ id: "actor" });
  const obstacle = createSpatialEntity({
    id: "obstacle", position: { x: 2, y: 0, z: 0 },
    halfExtents: { x: 0.5, y: 1, z: 1 }, isStatic: true
  });
  world.addEntity(actor);
  world.addEntity(obstacle);
  assert.equal(world.getEntity("actor"), actor);
  assert.equal(world.queryAabb(actor).length, 0);
  const moved = world.move(actor, { x: 2, y: 0, z: 0 });
  assert.equal(moved.position.x, 1);
  assert.equal(moved.collisions.x, true);
  assert.equal(world.removeEntity("obstacle"), true);
  assert.equal(world.getColliders("actor").length, 0);
  assert.equal(aabbIntersects(actor, obstacle), false);
});
