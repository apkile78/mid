import test from "node:test";
import assert from "node:assert/strict";
import {
  createPlanetGenerator,
  latLonToUnitVector,
  unitVectorToLatLon
} from "../src/world/planet.js";

function createRepeatableRandom(initialValue = 123456789) {
  let value = initialValue >>> 0;
  return () => {
    value = (1664525 * value + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

test("latitude and longitude convert to unit directions and back", () => {
  for (const [latitude, longitude] of [[0, 0], [45, 90], [-37.5, -122.4], [90, 0], [-90, 180]]) {
    const direction = latLonToUnitVector(latitude, longitude);
    const roundTrip = unitVectorToLatLon(direction);
    assert.ok(Math.abs(roundTrip.latitude - latitude) < 1e-9);
    if (Math.abs(latitude) !== 90) {
      const longitudeDifference = ((roundTrip.longitude - longitude + 540) % 360) - 180;
      assert.ok(Math.abs(longitudeDifference) < 1e-9);
    }
    assert.ok(Math.abs(Math.hypot(direction.x, direction.y, direction.z) - 1) < 1e-12);
  }
});

test("spherical coordinate conversion rejects invalid inputs", () => {
  assert.throws(() => latLonToUnitVector(91, 0), RangeError);
  assert.throws(() => latLonToUnitVector(0, Number.NaN), TypeError);
  assert.throws(() => unitVectorToLatLon({ x: 0, y: Infinity, z: 0 }), TypeError);
});

test("planet generator creates finite Earth-scale surface samples", () => {
  const planet = createPlanetGenerator({ random: createRepeatableRandom() });
  assert.equal(planet.radiusMeters, 6_371_000);
  assert.equal(planet.plateCount, 22);

  for (const [latitude, longitude] of [[0, 0], [51.5, -0.1], [-33.9, 151.2], [89.9, 179.9], [-89.9, -179.9]]) {
    const sample = planet.sampleSurface(latitude, longitude);
    assert.ok(Number.isFinite(sample.elevationMeters));
    assert.ok(sample.surfaceRadiusMeters > 0);
    assert.ok(sample.isLand === true || sample.isLand === false);
    assert.ok(sample.boundaryStrength >= 0 && sample.boundaryStrength <= 1);
    assert.ok(["convergent", "divergent", "transform"].includes(sample.boundaryMotion));
    assert.ok(Math.abs(Math.hypot(
      sample.surfacePosition.x,
      sample.surfacePosition.y,
      sample.surfacePosition.z
    ) - sample.surfaceRadiusMeters) < 1e-6);
  }
});

test("planet samples remain continuous across the longitude seam", () => {
  const planet = createPlanetGenerator({ random: createRepeatableRandom(42) });
  const west = planet.sampleSurface(18, 179.999);
  const east = planet.sampleSurface(18, -180.001);
  assert.equal(west.plateId, east.plateId);
  assert.ok(Math.abs(west.elevationMeters - east.elevationMeters) <= 1);
});

test("exported planetary state reproduces the same geography", () => {
  const original = createPlanetGenerator({ random: createRepeatableRandom(987) });
  const restored = createPlanetGenerator({ state: original.exportState() });

  for (const [latitude, longitude] of [[0, 0], [25, 130], [-62, -45], [89, 179]]) {
    assert.deepEqual(
      restored.sampleSurface(latitude, longitude),
      original.sampleSurface(latitude, longitude)
    );
  }
});

test("planet generator validates its configuration", () => {
  assert.throws(() => createPlanetGenerator({ plateCount: 3 }), RangeError);
  assert.throws(() => createPlanetGenerator({ plateCount: 129 }), RangeError);
  assert.throws(() => createPlanetGenerator({ radiusMeters: 0 }), RangeError);
  assert.throws(() => createPlanetGenerator({ random: 5 }), TypeError);
  assert.throws(() => createPlanetGenerator({ state: { version: 99 } }), TypeError);
});
