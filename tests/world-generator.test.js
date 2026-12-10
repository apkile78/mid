import test from "node:test";
import assert from "node:assert/strict";
import {
  createSeededRandom,
  createWorldGenerator,
  DEFAULT_WORLD_SEED,
  EARTH_RADIUS_METERS
} from "../src/world/world-generator.js";

test("seeded random streams are repeatable and independent", () => {
  const first = createSeededRandom("repeatable-world");
  const second = createSeededRandom("repeatable-world");
  const different = createSeededRandom("different-world");

  const firstValues = Array.from({ length: 12 }, first);
  assert.deepEqual(firstValues, Array.from({ length: 12 }, second));
  assert.notDeepEqual(firstValues, Array.from({ length: 12 }, different));
  assert.ok(firstValues.every(value => value >= 0 && value < 1));
});

test("world generation is deterministic for a seed", () => {
  const first = createWorldGenerator({ seed: "world-a" });
  const second = createWorldGenerator({ seed: "world-a" });
  const different = createWorldGenerator({ seed: "world-b" });

  const sampleA = first.sampleSurface(23.4, -71.2);
  const sampleB = second.sampleSurface(23.4, -71.2);
  const sampleC = different.sampleSurface(23.4, -71.2);

  assert.deepEqual(sampleA, sampleB);
  assert.notDeepEqual(sampleA, sampleC);
});

test("world generator uses Earth-scale dimensions and 64 metre chunks", () => {
  const world = createWorldGenerator();
  assert.equal(world.seed, DEFAULT_WORLD_SEED);
  assert.equal(world.radiusMeters, EARTH_RADIUS_METERS);
  assert.equal(world.chunkSize, 64);
  assert.ok(world.latitudeRows > 300_000);
});

test("geographic chunk addresses wrap longitude and clamp the poles", () => {
  const world = createWorldGenerator({ seed: "chunk-address-test" });
  assert.deepEqual(
    world.getChunkAddress(12.5, 180),
    world.getChunkAddress(12.5, -180)
  );
  assert.equal(world.getChunkAddress(90, 0).row, world.latitudeRows - 1);
  assert.equal(world.getChunkAddress(-90, 0).row, 0);
  assert.throws(() => world.getChunkAddress(91, 0), RangeError);
  assert.throws(() => world.getChunkAddress(0, Number.NaN), TypeError);
});

test("generated chunks contain bounded terrain data and stable identifiers", () => {
  const world = createWorldGenerator({ seed: "chunk-data-test" });
  const address = world.getChunkAddress(37.7, -122.4);
  const first = world.generateChunk(address, { resolution: 8 });
  const second = world.generateChunk(address, { resolution: 8 });

  assert.equal(first.key, `${address.row}:${address.column}`);
  assert.equal(first.positions.length, 9 * 9 * 3);
  assert.equal(first.elevations.length, 9 * 9);
  assert.equal(first.landMask.length, 9 * 9);
  assert.equal(first.indices.length, 8 * 8 * 6);
  assert.deepEqual(first.positions, second.positions);
  assert.deepEqual(first.elevations, second.elevations);
  assert.ok(first.bounds.widthMeters > 0 && first.bounds.widthMeters <= 65);
  assert.ok(first.bounds.depthMeters > 0 && first.bounds.depthMeters <= 65);
  assert.ok(first.landMask.every(value => value === 0 || value === 1));
});

test("adjacent chunks share identical sampled terrain along their common edge", () => {
  const world = createWorldGenerator({ seed: "chunk-seam-test" });
  const address = world.getChunkAddress(18.2, 42.1);
  const west = world.generateChunk(address, { resolution: 6 });
  const east = world.generateChunk({ row: address.row, column: address.column + 1 }, { resolution: 6 });

  for (let row = 0; row <= 6; row += 1) {
    assert.equal(west.elevations[row * 7 + 6], east.elevations[row * 7]);
    assert.equal(west.landMask[row * 7 + 6], east.landMask[row * 7]);
  }
});

test("chunk generation accepts a geographic position directly", () => {
  const world = createWorldGenerator({ seed: "position-chunk-test" });
  const chunk = world.generateChunk(40.7, -74, { resolution: 4 });
  assert.equal(chunk.resolution, 4);
  assert.equal(chunk.positions.length, 5 * 5 * 3);
});

test("local terrain patches are centred, finite and repeatable", () => {
  const world = createWorldGenerator({ seed: "local-patch-test" });
  const options = { latitude: 35, longitude: 140, widthMeters: 128, depthMeters: 96, resolution: 12 };
  const first = world.generateLocalPatch(options);
  const second = world.generateLocalPatch(options);

  assert.equal(first.positions.length, 13 * 13 * 3);
  assert.equal(first.indices.length, 12 * 12 * 6);
  assert.deepEqual(first.positions, second.positions);
  assert.ok(first.positions.every(Number.isFinite));
  assert.ok(first.elevations.every(Number.isFinite));
  assert.ok(first.landMask.every(value => value === 0 || value === 1));
  assert.ok(Math.abs(first.positions[(6 * 13 + 6) * 3]) < 1e-6);
  assert.ok(Math.abs(first.positions[(6 * 13 + 6) * 3 + 1]) < 1e-6);
  assert.ok(Math.abs(first.positions[(6 * 13 + 6) * 3 + 2]) < 1e-6);
});

test("saved generation state reconstructs identical chunks", () => {
  const original = createWorldGenerator({ seed: "saved-world-state" });
  const state = original.exportState();
  const restored = createWorldGenerator({ state });
  const address = original.getChunkAddress(-28.4, 179.99);

  assert.deepEqual(
    restored.generateChunk(address, { resolution: 6 }),
    original.generateChunk(address, { resolution: 6 })
  );
});

test("land search returns a valid deterministic starting location", () => {
  const first = createWorldGenerator({ seed: "start-location-test" });
  const second = createWorldGenerator({ seed: "start-location-test" });
  const locationA = first.findLandLocation();
  const locationB = second.findLandLocation();

  assert.ok(locationA);
  assert.deepEqual(locationA, locationB);
  assert.ok(locationA.latitude >= -70 && locationA.latitude <= 70);
  const sample = first.sampleSurface(locationA.latitude, locationA.longitude);
  assert.ok(sample.isLand);
  assert.equal(sample.elevationMeters, locationA.elevationMeters);
});

test("world generator validates chunk and patch inputs", () => {
  const world = createWorldGenerator();
  assert.throws(() => createWorldGenerator({ chunkSize: 8 }), RangeError);
  assert.throws(() => world.generateChunk(0, 0, { resolution: 129 }), RangeError);
  assert.throws(() => world.generateLocalPatch({ latitude: 0, longitude: 0, widthMeters: 0 }), RangeError);
  assert.throws(() => createWorldGenerator({ state: { version: 99 } }), TypeError);
});
