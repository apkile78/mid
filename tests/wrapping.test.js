import test from "node:test";
import assert from "node:assert/strict";
import { wrapCoordinate, wrapPosition } from "../src/world/wrapping.js";
import { WORLD_BOUNDS } from "../src/world/world.js";
import { createPlayerState, updatePlayer } from "../src/simulation/player.js";
import { createSpatialWorld } from "../src/simulation/spatial/spatial-world.js";

test("world bounds form a 256 metre square aligned to 64 metre chunks", () => {
  assert.deepEqual(WORLD_BOUNDS, {
    minX: -128, minZ: -128, maxX: 128, maxZ: 128
  });
  assert.equal(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX, 256);
  assert.equal(WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ, 256);
});

test("coordinate wrapping maps each upper edge to its opposite lower edge", () => {
  assert.equal(wrapCoordinate(128, -128, 128), -128);
  assert.equal(wrapCoordinate(-128, -128, 128), -128);
  assert.equal(wrapCoordinate(128.25, -128, 128), -127.75);
  assert.equal(wrapCoordinate(-128.25, -128, 128), 127.75);
});

test("coordinate wrapping handles large positive and negative travel", () => {
  assert.equal(wrapCoordinate(640, -128, 128), -128);
  assert.equal(wrapCoordinate(-640, -128, 128), -128);
});

test("position wrapping changes only horizontal world coordinates", () => {
  assert.deepEqual(
    wrapPosition({ x: 129, y: 7, z: -130 }, WORLD_BOUNDS),
    { x: -127, y: 7, z: 126 }
  );
});

test("wrapping rejects invalid coordinates and bounds", () => {
  assert.throws(() => wrapCoordinate(Number.NaN, -128, 128), TypeError);
  assert.throws(() => wrapCoordinate(0, 10, 10), TypeError);
  assert.throws(() => wrapPosition(null, WORLD_BOUNDS), TypeError);
});

test("player wraps across east and south edges while preserving stamina state", () => {
  const player = createPlayerState();
  const world = createSpatialWorld();
  world.addEntity(player.entity);
  player.entity.position.x = 127.9;
  player.entity.position.z = 127.9;
  player.stamina = 73;

  updatePlayer(player, { x: 1, z: 1, run: false }, 1, world, WORLD_BOUNDS);

  assert.ok(player.entity.position.x >= WORLD_BOUNDS.minX);
  assert.ok(player.entity.position.x < WORLD_BOUNDS.maxX);
  assert.ok(player.entity.position.z >= WORLD_BOUNDS.minZ);
  assert.ok(player.entity.position.z < WORLD_BOUNDS.maxZ);
  assert.ok(player.entity.position.x < 0);
  assert.ok(player.entity.position.z < 0);
  assert.equal(player.stamina, 84);
});

test("player wraps across west and north edges without changing elevation", () => {
  const player = createPlayerState();
  const world = createSpatialWorld();
  world.addEntity(player.entity);
  player.entity.position.x = -127.9;
  player.entity.position.z = -127.9;
  player.entity.position.y = 4;

  updatePlayer(player, { x: -1, z: -1, run: false }, 1, world, WORLD_BOUNDS);

  assert.ok(player.entity.position.x > 0);
  assert.ok(player.entity.position.z > 0);
  assert.equal(player.entity.position.y, 4);
});
