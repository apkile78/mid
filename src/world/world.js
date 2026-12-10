import { createSeededRandom, createWorldGenerator, DEFAULT_WORLD_SEED } from "./world-generator.js";
import { createIndexedDbChunkStore } from "./chunk-store.js";
import { createChunkStreamer } from "./chunk-streamer.js";
import { generateSettlementChunk } from "./settlements.js";
import { moveOnPlanet, projectToTangentPlane } from "./planet-navigation.js";

const STREAM_RADIUS = 2;
const TERRAIN_RESOLUTION = 8;

function terrainColor(elevation, isLand) {
  if (!isLand) {
    const depth = Math.min(1, Math.max(0, -elevation / 6000));
    return [0.035 + depth * 0.025, 0.12 + depth * 0.035, 0.18 + depth * 0.045];
  }
  if (elevation > 3200) return [0.57, 0.58, 0.54];
  if (elevation > 1800) return [0.39, 0.40, 0.34];
  if (elevation > 700) return [0.34, 0.37, 0.25];
  return [0.27, 0.39, 0.24];
}

function createChunkGroup(THREE, generator, chunk, materials) {
  const group = new THREE.Group();
  group.name = `planet-chunk-${chunk.key}`;
  group.userData.chunkKey = chunk.key;
  const data = chunk.data;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  const colors = new Float32Array(data.vertexCount * 3);
  for (let index = 0; index < data.vertexCount; index += 1) {
    const color = terrainColor(data.elevations[index], data.landMask[index] === 1);
    colors.set(color, index * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(geometry, materials.terrain);
  terrain.receiveShadow = true;
  terrain.name = "generated-terrain";
  group.add(terrain);

  const waterPositions = new Float32Array(data.positions.length);
  for (let index = 0; index < data.vertexCount; index += 1) {
    waterPositions[index * 3] = data.positions[index * 3];
    waterPositions[index * 3 + 1] = -data.centerElevationMeters;
    waterPositions[index * 3 + 2] = data.positions[index * 3 + 2];
  }
  const waterIndices = [];
  for (let index = 0; index < data.indices.length; index += 3) {
    const a = data.indices[index], b = data.indices[index + 1], c = data.indices[index + 2];
    if (data.landMask[a] === 0 || data.landMask[b] === 0 || data.landMask[c] === 0) {
      waterIndices.push(a, b, c);
    }
  }
  if (waterIndices.length) {
    const waterGeometry = new THREE.BufferGeometry();
    waterGeometry.setAttribute("position", new THREE.BufferAttribute(waterPositions, 3));
    waterGeometry.setIndex(waterIndices);
    waterGeometry.computeVertexNormals();
    const water = new THREE.Mesh(waterGeometry, materials.water);
    water.name = "generated-ocean-surface";
    group.add(water);
  }

  const bounds = data.bounds;
  const chunkCenter = { latitude: bounds.centerLatitude, longitude: bounds.centerLongitude };
  const settlementData = generateSettlementChunk(generator, chunk.address, generator.seed);
  const objectStates = chunk.state.objects ?? {};

  for (const road of settlementData.roads) {
    if (objectStates[road.id]?.destroyed) continue;
    const roadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(road.length, 0.08, road.width),
      materials.road
    );
    roadMesh.position.set(road.x, 0.045, road.z);
    roadMesh.rotation.y = road.rotation;
    roadMesh.receiveShadow = true;
    roadMesh.name = road.id;
    group.add(roadMesh);
  }

  for (const building of settlementData.buildings) {
    if (objectStates[building.id]?.destroyed) continue;
    const buildingMesh = new THREE.Mesh(
      new THREE.BoxGeometry(building.width, building.height, building.depth),
      building.kind === "civic" ? materials.civicBuilding : materials.building
    );
    buildingMesh.position.set(building.x, building.height / 2, building.z);
    buildingMesh.castShadow = true;
    buildingMesh.receiveShadow = true;
    buildingMesh.name = building.id;
    group.add(buildingMesh);
  }

  const random = createSeededRandom(`${generator.seed}:vegetation:${chunk.key}`);
  const treeMaterial = materials.tree;
  const trunkMaterial = materials.trunk;
  for (let index = 0; index < 10; index += 1) {
    const x = (random() - 0.5) * generator.chunkSize;
    const z = (random() - 0.5) * generator.chunkSize;
    const location = moveOnPlanet(chunkCenter, x, -z, generator.radiusMeters);
    const surface = generator.sampleSurface(location.latitude, location.longitude);
    if (!surface.isLand || surface.elevationMeters > 3600 || random() < 0.22) continue;
    const treeId = `tree-${chunk.key}-${index}`;
    if (objectStates[treeId]?.destroyed) continue;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 6), trunkMaterial);
    trunk.position.y = 0.55;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 7), treeMaterial);
    crown.position.y = 2.05;
    tree.add(trunk, crown);
    tree.position.set(x, surface.elevationMeters - data.centerElevationMeters, z);
    tree.name = treeId;
    tree.traverse(object => { if (object.isMesh) object.castShadow = true; });
    group.add(tree);
  }

  group.userData.settlement = settlementData.settlement;
  group.userData.generatedObjectIds = [
    ...settlementData.roads.map(item => item.id),
    ...settlementData.buildings.map(item => item.id)
  ];
  return { group, center: chunkCenter, centerElevationMeters: data.centerElevationMeters, settlement: settlementData.settlement };
}

export function createWorld(THREE, { seed = DEFAULT_WORLD_SEED, store = createIndexedDbChunkStore(), viewRadius = STREAM_RADIUS } = {}) {
  const worldGenerator = createWorldGenerator({ seed });
  const startLocation = worldGenerator.findLandLocation();
  if (!startLocation) throw new Error("MID: the generated planet did not contain a suitable starting land location.");

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x28372c);
  scene.fog = new THREE.Fog(0x28372c, 100, 420);
  scene.add(new THREE.HemisphereLight(0xc7d7c3, 0x35402f, 2.0));
  const sun = new THREE.DirectionalLight(0xffedcf, 2.1);
  sun.position.set(-18, 32, 12);
  sun.castShadow = true;
  scene.add(sun);

  const materials = {
    terrain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
    water: new THREE.MeshStandardMaterial({ color: 0x174a60, roughness: 0.38, metalness: 0.05, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide }),
    road: new THREE.MeshStandardMaterial({ color: 0x55534b, roughness: 1 }),
    building: new THREE.MeshStandardMaterial({ color: 0x8a806d, roughness: 1 }),
    civicBuilding: new THREE.MeshStandardMaterial({ color: 0x9a8b70, roughness: 1 }),
    tree: new THREE.MeshStandardMaterial({ color: 0x344c35, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x514332, roughness: 1 })
  };
  const renderedChunks = new Map();
  let currentOrigin = { latitude: startLocation.latitude, longitude: startLocation.longitude };
  let currentElevation = startLocation.elevationMeters;

  const streamer = createChunkStreamer({
    generator: worldGenerator,
    store,
    viewRadius,
    onLoad(chunk) {
      const rendered = createChunkGroup(THREE, worldGenerator, chunk, materials);
      renderedChunks.set(chunk.key, rendered);
      scene.add(rendered.group);
    },
    onUnload(chunk) {
      const rendered = renderedChunks.get(chunk.key);
      if (rendered) {
        scene.remove(rendered.group);
        rendered.group.traverse(object => {
          if (object.geometry) object.geometry.dispose();
        });
        renderedChunks.delete(chunk.key);
      }
    }
  });

  function rebase(position = currentOrigin) {
    currentOrigin = { latitude: position.latitude, longitude: position.longitude };
    const surface = worldGenerator.sampleSurface(position.latitude, position.longitude);
    currentElevation = surface.isLand ? surface.elevationMeters : 0;
    for (const rendered of renderedChunks.values()) {
      const offset = projectToTangentPlane(currentOrigin, rendered.center, worldGenerator.radiusMeters);
      rendered.group.position.set(offset.x, rendered.centerElevationMeters - currentElevation, offset.z);
    }
  }

  async function updateStreaming(position) {
    const result = await streamer.update(position);
    rebase(position);
    return result;
  }

  async function setObjectState(chunkKey, objectId, value) {
    await streamer.setObjectState(chunkKey, objectId, value);
    const chunk = streamer.getChunk(chunkKey);
    const rendered = renderedChunks.get(chunkKey);
    if (chunk && rendered) {
      scene.remove(rendered.group);
      rendered.group.traverse(object => { if (object.geometry) object.geometry.dispose(); });
      renderedChunks.delete(chunkKey);
      const replacement = createChunkGroup(THREE, worldGenerator, chunk, materials);
      renderedChunks.set(chunkKey, replacement);
      scene.add(replacement.group);
      rebase(currentOrigin);
    }
  }

  function getChunkSummaries() {
    return streamer.getChunks().map(chunk => ({
      key: chunk.key,
      address: chunk.address,
      settlement: renderedChunks.get(chunk.key)?.settlement ?? null
    }));
  }

  async function dispose() {
    await streamer.dispose();
    for (const rendered of renderedChunks.values()) {
      scene.remove(rendered.group);
      rendered.group.traverse(object => { if (object.geometry) object.geometry.dispose(); });
    }
    renderedChunks.clear();
    Object.values(materials).forEach(material => material.dispose());
  }

  return {
    scene,
    worldGenerator,
    startLocation,
    updateStreaming,
    rebase,
    setObjectState,
    getChunkSummaries,
    get loadedChunkCount() { return streamer.loadedCount; },
    get centerChunkKey() { return streamer.centerKey; },
    flush: () => streamer.flush(),
    dispose
  };
}
