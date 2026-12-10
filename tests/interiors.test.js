import test from "node:test";
import assert from "node:assert/strict";
import { generateBuildingInterior } from "../src/world/interiors.js";

const building = {
  id: "test-building",
  width: 8,
  depth: 7,
  height: 9,
  kind: "civic"
};

test("building interiors are deterministic for a world seed and building ID", () => {
  const first = generateBuildingInterior("world-a", building);
  const second = generateBuildingInterior("world-a", building);
  assert.deepEqual(first, second);
});

test("generated interiors have a bounded floor plan and at least one searchable fixture", () => {
  const interior = generateBuildingInterior("world-a", building);
  assert.ok(interior.width > 0 && interior.width <= building.width);
  assert.ok(interior.depth > 0 && interior.depth <= building.depth);
  assert.ok(interior.floorCount >= 1 && interior.floorCount <= 4);
  assert.ok(interior.furniture.length >= 2 && interior.furniture.length <= 4);
  assert.ok(interior.furniture.some(item => item.searchable));
});

test("furniture stays within the building footprint and loot records are valid", () => {
  const interior = generateBuildingInterior("world-a", building);
  for (const item of interior.furniture) {
    assert.ok(Math.abs(item.x) + item.width / 2 <= interior.width / 2 + 1e-9);
    assert.ok(Math.abs(item.z) + item.depth / 2 <= interior.depth / 2 + 1e-9);
    assert.ok(item.height > 0);
    if (item.searchable) {
      assert.ok(Array.isArray(item.loot));
      for (const loot of item.loot) {
        assert.ok(loot.id);
        assert.ok(loot.count >= 1);
      }
    } else {
      assert.deepEqual(item.loot, []);
    }
  }
});

test("invalid building input is rejected", () => {
  assert.throws(() => generateBuildingInterior("world-a", null), /generated building is required/);
});
