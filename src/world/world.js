import { createSeededRandom, createWorldGenerator, DEFAULT_WORLD_SEED } from "./world-generator.js";
import { createIndexedDbChunkStore } from "./chunk-store.js";
import { createChunkStreamer } from "./chunk-streamer.js";
import { generateSettlementChunk } from "./settlements.js";
import { generateBuildingInterior } from "./interiors.js";
import { moveOnPlanet, projectToTangentPlane } from "./planet-navigation.js";

const STREAM_RADIUS = 2;
const TERRAIN_RESOLUTION = 8;
const INTERACTION_RANGE = 2.35;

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

function addBox(THREE, parent, material, width, height, depth, x, y, z, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addFurniture(THREE, parent, item, materials, searched) {
  const group = new THREE.Group();
  group.name = item.id;
  group.position.set(item.x, 0.12, item.z);
  const material = searched ? materials.searchedFurniture : item.searchable ? materials.containerFurniture : materials.furniture;
  const topHeight = item.type === "bed" ? 0.18 : Math.min(0.14, item.height * 0.16);
  if (item.type === "bed") {
    addBox(THREE, group, materials.furniture, item.width, 0.22, item.depth, 0, 0.11, 0, "bed-frame");
    addBox(THREE, group, materials.bedding, item.width * 0.94, 0.12, item.depth * 0.88, 0, 0.28, 0, "mattress");
  } else if (item.type === "bookshelf") {
    addBox(THREE, group, material, item.width, item.height, item.depth, 0, item.height / 2, 0, "bookcase");
    for (let shelf = 1; shelf <= 3; shelf += 1) {
      addBox(THREE, group, materials.furniture, item.width * 0.94, 0.045, item.depth + 0.02, 0, shelf * item.height / 4, 0, `shelf-${shelf}`);
    }
  } else if (item.type === "filingCabinet" || item.type === "locker") {
    addBox(THREE, group, material, item.width, item.height, item.depth, 0, item.height / 2, 0, item.type);
    const drawerCount = item.type === "locker" ? 1 : 3;
    for (let drawer = 0; drawer < drawerCount; drawer += 1) {
      const y = item.type === "locker" ? item.height * 0.55 : item.height * (0.25 + drawer * 0.22);
      addBox(THREE, group, materials.metal, item.width * 0.35, 0.035, 0.025, 0, y, item.depth / 2 + 0.014, `handle-${drawer}`);
    }
  } else {
    addBox(THREE, group, material, item.width, topHeight, item.depth, 0, item.height - topHeight / 2, 0, `${item.type}-top`);
    const legHeight = Math.max(0.12, item.height - topHeight);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      addBox(THREE, group, materials.furniture, 0.09, legHeight, 0.09,
        x * (item.width / 2 - 0.07), legHeight / 2, z * (item.depth / 2 - 0.07), "leg");
    }
    if (item.type === "desk" || item.type === "kitchenCabinet" || item.type === "bedsideTable") {
      addBox(THREE, group, material, item.width * 0.78, item.height * 0.32, item.depth * 0.72,
        0, item.height * 0.48, -item.depth * 0.08, "drawer-unit");
    }
  }
  parent.add(group);
}

function createBuildingInterior(THREE, building, interior, objectStates, materials) {
  const structure = new THREE.Group();
  structure.name = building.id;
  structure.position.set(building.x, 0, building.z);
  const wallHeight = 2.55, wallThickness = 0.2;
  addBox(THREE, structure, materials.floor, building.width, 0.14, building.depth, 0, 0.07, 0, "interior-floor");
  addBox(THREE, structure, materials.wall, building.width, wallHeight, wallThickness,
    0, wallHeight / 2, -building.depth / 2 + wallThickness / 2, "north-wall");
  addBox(THREE, structure, materials.wall, wallThickness, wallHeight, building.depth,
    -building.width / 2 + wallThickness / 2, wallHeight / 2, 0, "west-wall");
  addBox(THREE, structure, materials.wall, wallThickness, wallHeight, building.depth,
    building.width / 2 - wallThickness / 2, wallHeight / 2, 0, "east-wall");
  const doorwayWidth = Math.min(1.25, building.width * 0.28);
  const sideWidth = (building.width - doorwayWidth) / 2;
  addBox(THREE, structure, materials.wall, sideWidth, wallHeight, wallThickness,
    -(doorwayWidth + sideWidth) / 2, wallHeight / 2, building.depth / 2 - wallThickness / 2, "south-wall-left");
  addBox(THREE, structure, materials.wall, sideWidth, wallHeight, wallThickness,
    (doorwayWidth + sideWidth) / 2, wallHeight / 2, building.depth / 2 - wallThickness / 2, "south-wall-right");
  addBox(THREE, structure, materials.wall, doorwayWidth, 0.28, wallThickness,
    0, wallHeight - 0.14, building.depth / 2 - wallThickness / 2, "doorway-header");

  const interactables = [];
  for (const item of interior.furniture) {
    const state = objectStates[item.id];
    addFurniture(THREE, structure, item, materials, state?.searched === true);
    if (item.searchable) interactables.push({
      ...item,
      x: building.x + item.x,
      z: building.z + item.z,
      roomType: interior.roomType
    });
  }
  structure.userData.interactables = interactables;
  structure.userData.interior = { roomType: interior.roomType, floorCount: interior.floorCount };
  return structure;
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

  const interactables = [];
  const generatedObjectIds = [
    ...settlementData.roads.map(item => item.id),
    ...settlementData.buildings.map(item => item.id)
  ];
  for (const building of settlementData.buildings) {
    if (objectStates[building.id]?.destroyed) continue;
    const interior = generateBuildingInterior(generator.seed, building);
    const structure = createBuildingInterior(THREE, building, interior, objectStates, materials);
    group.add(structure);
    interactables.push(...structure.userData.interactables);
    generatedObjectIds.push(...interior.furniture.map(item => item.id));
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
  group.userData.interactables = interactables;
  group.userData.generatedObjectIds = generatedObjectIds;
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
    floor: new THREE.MeshStandardMaterial({ color: 0x817a68, roughness: 1 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xaaa18d, roughness: 1 }),
    furniture: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }),
    containerFurniture: new THREE.MeshStandardMaterial({ color: 0x786044, roughness: 1 }),
    searchedFurniture: new THREE.MeshStandardMaterial({ color: 0x41483f, roughness: 1 }),
    bedding: new THREE.MeshStandardMaterial({ color: 0x8c9180, roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x707a79, roughness: 0.7, metalness: 0.35 }),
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

  function getNearbyInteractables(maxDistance = INTERACTION_RANGE) {
    const nearby = [];
    for (const [chunkKey, rendered] of renderedChunks) {
      const chunk = streamer.getChunk(chunkKey);
      for (const item of rendered.group.userData.interactables ?? []) {
        if (chunk?.state.objects?.[item.id]?.searched) continue;
        const x = rendered.group.position.x + item.x;
        const z = rendered.group.position.z + item.z;
        const distance = Math.hypot(x, z);
        if (distance <= maxDistance) nearby.push({ ...item, chunkKey, distance });
      }
    }
    return nearby.sort((a, b) => a.distance - b.distance);
  }

  async function searchContainer(chunkKey, objectId) {
    const chunk = streamer.getChunk(chunkKey);
    const rendered = renderedChunks.get(chunkKey);
    if (!chunk || !rendered) throw new RangeError("MID: the furniture is no longer in a loaded chunk.");
    const item = (rendered.group.userData.interactables ?? []).find(entry => entry.id === objectId);
    if (!item) throw new RangeError("MID: searchable furniture was not found.");
    if (chunk.state.objects?.[objectId]?.searched) return { alreadySearched: true, items: [] };
    const items = item.loot.map(loot => ({ ...loot }));
    await setObjectState(chunkKey, objectId, { searched: true, items });
    return { alreadySearched: false, items };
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
    getNearbyInteractables,
    searchContainer,
    getChunkSummaries,
    get loadedChunkCount() { return streamer.loadedCount; },
    get centerChunkKey() { return streamer.centerKey; },
    flush: () => streamer.flush(),
    dispose
  };
}
