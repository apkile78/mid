import test from "node:test";
import assert from "node:assert/strict";
import { moveOnPlanet, projectToTangentPlane } from "../src/world/planet-navigation.js";
import { createWorldGenerator } from "../src/world/world-generator.js";
import { createMemoryChunkStore } from "../src/world/chunk-store.js";
import { createChunkStreamer } from "../src/world/chunk-streamer.js";
import { generateSettlementChunk } from "../src/world/settlements.js";
import { createPlayerState, updatePlanetaryPlayer } from "../src/simulation/player.js";

test("planet movement measures distance and wraps across the date line", () => {
  const start = { latitude: 0, longitude: 179.999 };
  const moved = moveOnPlanet(start, 500, 0);
  assert.ok(moved.longitude < -179.99);
  const projected = projectToTangentPlane(start, moved);
  assert.ok(Math.abs(projected.x - 500) < 0.1);
  assert.ok(Math.abs(projected.z) < 0.1);
});

test("planet movement remains valid when crossing a pole", () => {
  const moved = moveOnPlanet({ latitude: 89.999, longitude: 30 }, 0, 500);
  assert.ok(moved.latitude < 90 && moved.latitude > 89.99);
  assert.ok(Number.isFinite(moved.longitude));
  assert.ok(moved.longitude >= -180 && moved.longitude < 180);
});

test("tangent projection is stable for nearby positions and rejects the antipode", () => {
  const origin = { latitude: 34, longitude: -118 };
  const nearby = moveOnPlanet(origin, 125, 80);
  const projected = projectToTangentPlane(origin, nearby);
  assert.ok(Math.abs(projected.x - 125) < 0.01);
  assert.ok(Math.abs(projected.z + 80) < 0.01);
  assert.throws(() => projectToTangentPlane({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 180 }), RangeError);
});

test("planetary player controls move geographically and preserve stamina rules", () => {
  const state = createPlayerState({ latitude: 0, longitude: 0 });
  updatePlanetaryPlayer(state, { x: 1, z: 0, run: false }, 1);
  assert.ok(state.geo.longitude > 0);
  const before = state.stamina;
  updatePlanetaryPlayer(state, { x: 0, z: -1, run: true }, 1);
  assert.ok(state.geo.latitude > 0);
  assert.ok(state.stamina < before);
  assert.deepEqual(state.entity.position, { x: 0, y: 0, z: 0 });
});

test("chunk streamer bounds memory and restores modified chunks after unloading", async () => {
  const generator = createWorldGenerator({ seed: "streaming-test" });
  const store = createMemoryChunkStore();
  const streamer = createChunkStreamer({ generator, store, viewRadius: 1 });
  const start = { latitude: 12, longitude: 25 };
  const first = await streamer.update(start);
  assert.equal(first.loadedCount, 9);
  const savedKey = first.centerKey;
  await streamer.setObjectState(savedKey, "test-building", { destroyed: true, custom: 7 });

  const distant = moveOnPlanet(start, 1200, 0, generator.radiusMeters);
  const second = await streamer.update(distant);
  assert.equal(second.loadedCount, 9);
  assert.equal(streamer.getChunk(savedKey), null);

  await streamer.update(start);
  assert.equal(streamer.loadedCount, 9);
  assert.deepEqual(streamer.getChunk(savedKey).state.objects["test-building"], { destroyed: true, custom: 7 });
  await streamer.dispose();
});

test("streamer validates radius and planetary positions", async () => {
  const generator = createWorldGenerator({ seed: "stream-validation" });
  const store = createMemoryChunkStore();
  assert.throws(() => createChunkStreamer({ generator, store, viewRadius: 0 }), RangeError);
  const streamer = createChunkStreamer({ generator, store, viewRadius: 1 });
  await assert.rejects(() => streamer.update({ latitude: 100, longitude: 0 }), /valid planetary latitude and longitude/);
});

test("procedural settlement output is deterministic for a geographic chunk", () => {
  const generator = createWorldGenerator({ seed: "settlement-test" });
  let found = null;
  for (let latitude = -55; latitude <= 55 && !found; latitude += 5) {
    for (let longitude = -175; longitude < 180 && !found; longitude += 5) {
      const address = generator.getChunkAddress(latitude, longitude);
      const generated = generateSettlementChunk(generator, address);
      if (generated.settlement) found = { address, generated };
    }
  }
  assert.ok(found, "expected the deterministic test planet to contain at least one settlement");
  const repeated = generateSettlementChunk(generator, found.address);
  assert.deepEqual(repeated, found.generated);
  assert.ok(["village", "town", "city"].includes(repeated.settlement.type));
  const centerAddress = generator.getChunkAddress(repeated.settlement.center.latitude, repeated.settlement.center.longitude);
  const centerChunk = generateSettlementChunk(generator, centerAddress);
  assert.ok(centerChunk.buildings.length > 0, "settlement centre should contain generated buildings");
  assert.ok(centerChunk.buildings.every(building => building.width > 0 && building.height > 0 && building.depth > 0));
});
