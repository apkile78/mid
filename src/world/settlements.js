import { createSeededRandom } from "./world-generator.js";
import { projectToTangentPlane } from "./planet-navigation.js";
const LATITUDE_CELL = 0.025, LONGITUDE_CELL = 0.025;
const NAME_START = ["Ash", "Bell", "Cedar", "Dun", "Fair", "Grey", "Kings", "Mill", "Oak", "Pine", "Raven", "Stone", "West", "Willow"];
const NAME_END = ["bridge", "bury", "dale", "field", "ford", "haven", "hurst", "mere", "stead", "ton", "vale", "wick"];
function makeName(random) { return NAME_START[Math.floor(random() * NAME_START.length)] + NAME_END[Math.floor(random() * NAME_END.length)]; }
export function generateSettlementChunk(generator, address, seed = generator.seed) {
  const bounds = generator.getChunkBounds(address), chunkCenter = { latitude: bounds.centerLatitude, longitude: bounds.centerLongitude };
  const surface = generator.sampleSurface(chunkCenter.latitude, chunkCenter.longitude);
  if (!surface.isLand || surface.elevationMeters > 2600) return { settlement: null, roads: [], buildings: [] };
  const regionLat = Math.floor(chunkCenter.latitude / LATITUDE_CELL), regionLon = Math.floor(chunkCenter.longitude / LONGITUDE_CELL);
  const regionSeed = `${seed}:settlement:${regionLat}:${regionLon}`, random = createSeededRandom(regionSeed);
  if (random() > 0.16) return { settlement: null, roads: [], buildings: [] };
  const roll = random(), type = roll > 0.965 ? "city" : roll > 0.78 ? "town" : "village";
  const radiusMeters = type === "city" ? 620 + random() * 180 : type === "town" ? 260 + random() * 150 : 100 + random() * 90;
  const center = { latitude: regionLat * LATITUDE_CELL + (random() - 0.5) * LATITUDE_CELL, longitude: regionLon * LONGITUDE_CELL + (random() - 0.5) * LONGITUDE_CELL };
  if (center.latitude < -82 || center.latitude > 82) return { settlement: null, roads: [], buildings: [] };
  const centerSurface = generator.sampleSurface(center.latitude, center.longitude);
  if (!centerSurface.isLand || centerSurface.elevationMeters > 3000) return { settlement: null, roads: [], buildings: [] };
  const chunkFromCenter = projectToTangentPlane(center, chunkCenter, generator.radiusMeters);
  const withinFootprint = Math.hypot(chunkFromCenter.x, chunkFromCenter.z) <= radiusMeters + 48;
  const settlement = { id: `settlement-${regionLat}-${regionLon}`, name: makeName(random), type, center, radiusMeters };
  const roads = [], angle = random() * Math.PI, roadHalfLength = generator.chunkSize * 0.78;
  const roadWidth = type === "city" ? 5 : type === "town" ? 4 : 3;
  if (withinFootprint && Math.hypot(chunkFromCenter.x, chunkFromCenter.z) < radiusMeters + roadHalfLength) {
    roads.push({ id: `${settlement.id}-road-a`, x: 0, z: 0, width: roadWidth, length: roadHalfLength * 2, rotation: angle });
    roads.push({ id: `${settlement.id}-road-b`, x: 0, z: 0, width: roadWidth * 0.72, length: roadHalfLength * 2, rotation: angle + Math.PI / 2 });
  }
  const buildings = [], spacing = type === "city" ? 11 : type === "town" ? 15 : 19;
  const startX = Math.floor((address.row * 31 + address.column * 17) % spacing), startZ = Math.floor((address.row * 13 + address.column * 29) % spacing);
  if (withinFootprint) for (let z = -generator.chunkSize / 2 + startZ; z < generator.chunkSize / 2; z += spacing) for (let x = -generator.chunkSize / 2 + startX; x < generator.chunkSize / 2; x += spacing) {
    if (Math.hypot(chunkFromCenter.x + x, chunkFromCenter.z + z) > radiusMeters) continue;
    const buildingRandom = createSeededRandom(`${regionSeed}:building:${address.row}:${address.column}:${x}:${z}`);
    if (buildingRandom() < 0.16) continue;
    buildings.push({
      id: `${settlement.id}-building-${address.row}-${address.column}-${x}-${z}`,
      x, z, width: 5 + buildingRandom() * 5, depth: 5 + buildingRandom() * 5,
      height: type === "city" ? 7 + buildingRandom() * 18 : type === "town" ? 4 + buildingRandom() * 7 : 3 + buildingRandom() * 4,
      kind: buildingRandom() > 0.82 ? "civic" : "residential"
    });
  }
  return { settlement, roads, buildings };
}
