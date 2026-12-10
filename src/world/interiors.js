import { createSeededRandom } from "./world-generator.js";

const ROOM_TYPES = ["office", "living room", "bedroom", "kitchen", "storage room"];
const FURNITURE = {
  desk: { width: 1.5, depth: 0.72, height: 0.78, container: true, label: "Desk" },
  filingCabinet: { width: 0.62, depth: 0.58, height: 1.25, container: true, label: "Filing cabinet" },
  bookshelf: { width: 1.2, depth: 0.32, height: 1.7, container: true, label: "Bookshelf" },
  bedsideTable: { width: 0.58, depth: 0.48, height: 0.58, container: true, label: "Bedside table" },
  kitchenCabinet: { width: 1.1, depth: 0.55, height: 0.95, container: true, label: "Kitchen cabinet" },
  locker: { width: 0.72, depth: 0.62, height: 1.8, container: true, label: "Locker" },
  bed: { width: 1.1, depth: 1.9, height: 0.38, container: false, label: "Bed" },
  table: { width: 1.25, depth: 0.8, height: 0.76, container: false, label: "Table" }
};
const LOOT = [
  { id: "food", label: "Packaged food" },
  { id: "water", label: "Bottled water" },
  { id: "medical", label: "Basic medical supplies" },
  { id: "tools", label: "Household tools" },
  { id: "clothing", label: "Clothing" },
  { id: "batteries", label: "Batteries" }
];

function choose(random, values) {
  return values[Math.floor(random() * values.length)];
}

function makeLoot(random, roomType) {
  const count = random() < 0.28 ? 0 : 1 + Math.floor(random() * 2);
  const items = [];
  for (let index = 0; index < count; index += 1) {
    let item = choose(random, LOOT);
    if (roomType === "kitchen" && random() < 0.65) item = LOOT[0];
    if (roomType === "bedroom" && random() < 0.5) item = LOOT[4];
    if (roomType === "office" && random() < 0.55) item = LOOT[5];
    items.push({ ...item, count: 1 + Math.floor(random() * 2) });
  }
  return items;
}

export function generateBuildingInterior(seed, building) {
  if (!building || typeof building.id !== "string") {
    throw new TypeError("MID: a generated building is required for an interior.");
  }
  const random = createSeededRandom(`${seed}:interior:${building.id}`);
  const roomType = building.kind === "civic"
    ? (random() < 0.7 ? "office" : "storage room")
    : choose(random, ROOM_TYPES.slice(1));
  const width = Math.max(4, building.width - 0.8);
  const depth = Math.max(4, building.depth - 0.8);
  const candidates = roomType === "office"
    ? ["desk", "filingCabinet", "bookshelf", "table"]
    : roomType === "kitchen"
      ? ["kitchenCabinet", "table", "bookshelf"]
      : roomType === "bedroom"
        ? ["bed", "bedsideTable", "bookshelf"]
        : roomType === "storage room"
          ? ["locker", "bookshelf", "table"]
          : ["bedsideTable", "bookshelf", "table"];
  const searchableCandidates = candidates.filter(type => FURNITURE[type].container);
  const slots = [
    [-width * 0.28, -depth * 0.28],
    [width * 0.28, -depth * 0.28],
    [-width * 0.28, depth * 0.25],
    [width * 0.28, depth * 0.25]
  ];
  const furnitureCount = 2 + Math.floor(random() * 3);
  const furniture = [];
  for (let index = 0; index < furnitureCount; index += 1) {
    const type = index === 0 ? choose(random, searchableCandidates) : choose(random, candidates);
    const definition = FURNITURE[type];
    const [x, z] = slots[index];
    furniture.push({
      id: `${building.id}-furniture-${index}`,
      type,
      label: definition.label,
      x,
      z,
      width: definition.width,
      depth: definition.depth,
      height: definition.height,
      searchable: definition.container,
      loot: definition.container ? makeLoot(random, roomType) : []
    });
  }
  return {
    id: `${building.id}-interior`,
    roomType,
    width,
    depth,
    floorCount: Math.max(1, Math.min(4, Math.floor((building.height + 2) / 4))),
    furniture
  };
}
