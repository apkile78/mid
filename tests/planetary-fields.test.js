import test from "node:test";
import assert from "node:assert/strict";
import { createPlanetaryFields } from "../src/world/planetary-fields.js";

function makeTestPlanet() {
  return {
    radiusMeters: 6_371_000,
    sampleSurface(latitude, longitude) {
      const normalizedLongitude = ((longitude + 180) % 360 + 360) % 360 - 180;
      const isLand = Math.abs(latitude) < 65 && normalizedLongitude > -100 && normalizedLongitude < 100;
      const centralBasin = Math.abs(latitude) < 12 && Math.abs(normalizedLongitude) < 18;
      let elevationMeters = isLand ? 500 + Math.abs(latitude) * 12 : -3_800;
      if (centralBasin) elevationMeters = -100;
      return { isLand, elevationMeters, plateId: isLand ? 1 : 2 };
    }
  };
}

test("planetary fields cover the whole globe at the requested resolution", () => {
  const fields = createPlanetaryFields({
    planet: makeTestPlanet(),
    latitudeStep: 10,
    longitudeStep: 10
  });
  assert.equal(fields.rows, 18);
  assert.equal(fields.columns, 36);
  assert.equal(fields.cells.length, 648);
  assert.equal(fields.getCell(0, 0).isLand, true);
  assert.equal(fields.getCell(0, 180).isLand, false);
});

test("global field lookup wraps longitude and clamps polar samples", () => {
  const fields = createPlanetaryFields({
    planet: makeTestPlanet(),
    latitudeStep: 10,
    longitudeStep: 10
  });
  assert.deepEqual(fields.getCell(20, -180), fields.getCell(20, 180));
  assert.equal(fields.getCell(90, 0).row, 17);
  assert.equal(fields.getCell(-90, 0).row, 0);
  assert.throws(() => fields.getCell(91, 0), RangeError);
  assert.throws(() => fields.getCell(0, Number.NaN), TypeError);
});

test("climate values are finite and biomes are classified", () => {
  const fields = createPlanetaryFields({
    planet: makeTestPlanet(),
    latitudeStep: 10,
    longitudeStep: 10
  });
  for (const cell of fields.cells) {
    assert.ok(Number.isFinite(cell.temperatureCelsius));
    assert.ok(Number.isFinite(cell.annualRainfallMillimetres));
    assert.ok(cell.annualRainfallMillimetres >= 20);
    assert.ok(typeof cell.biome === "string");
    if (!cell.isLand) assert.equal(cell.biome, "ocean");
  }
});

test("drainage connects land cells toward ocean outlets", () => {
  const fields = createPlanetaryFields({
    planet: makeTestPlanet(),
    latitudeStep: 10,
    longitudeStep: 10,
    riverThresholdKm2: 1
  });
  const land = fields.cells.filter((cell) => cell.isLand);
  assert.ok(land.length > 0);
  assert.ok(land.every((cell) => Number.isFinite(cell.filledElevationMeters)));
  assert.ok(land.every((cell) => cell.drainageAreaKm2 > 0));
  assert.ok(land.some((cell) => cell.isRiver));
  assert.ok(fields.cells.some((cell) => cell.isLake));
});

test("resolution and river threshold are validated", () => {
  assert.throws(() => createPlanetaryFields({ planet: makeTestPlanet(), latitudeStep: 7 }), RangeError);
  assert.throws(() => createPlanetaryFields({ planet: makeTestPlanet(), longitudeStep: 7 }), RangeError);
  assert.throws(() => createPlanetaryFields({ planet: makeTestPlanet(), riverThresholdKm2: 0 }), RangeError);
  assert.throws(() => createPlanetaryFields({ planet: {}, latitudeStep: 10, longitudeStep: 10 }), TypeError);
});
