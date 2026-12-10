import { createSeededRandom, createWorldGenerator, DEFAULT_WORLD_SEED } from "./world-generator.js";

export const WORLD_BOUNDS = Object.freeze({
  minX: -128,
  minZ: -128,
  maxX: 128,
  maxZ: 128
});

const WORLD_PATCH_SIZE = 256;

function createTerrainMesh(THREE, patch) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(patch.positions, 3));

  const colors = new Float32Array(patch.vertexCount * 3);
  for (let index = 0; index < patch.vertexCount; index += 1) {
    const elevation = patch.elevations[index];
    const isLand = patch.landMask[index] === 1;
    let color;

    if (!isLand) {
      const depth = Math.min(1, Math.max(0, -elevation / 6000));
      color = [0.035 + depth * 0.025, 0.12 + depth * 0.035, 0.18 + depth * 0.045];
    } else if (elevation > 3200) {
      color = [0.57, 0.58, 0.54];
    } else if (elevation > 1800) {
      color = [0.39, 0.40, 0.34];
    } else if (elevation > 700) {
      color = [0.34, 0.37, 0.25];
    } else {
      color = [0.27, 0.39, 0.24];
    }

    colors[index * 3] = color[0];
    colors[index * 3 + 1] = color[1];
    colors[index * 3 + 2] = color[2];
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(patch.indices, 1));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0
  });
  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  terrain.name = "generated-terrain";
  return terrain;
}

function createLandmarks(THREE, scene, generator, startLocation) {
  const random = createSeededRandom(`${DEFAULT_WORLD_SEED}:local-vegetation`);
  const positions = [];
  const minimumSpacing = 7;
  const attempts = 900;

  for (let attempt = 0; attempt < attempts && positions.length < 34; attempt += 1) {
    const x = (random() * 2 - 1) * 116;
    const z = (random() * 2 - 1) * 116;
    if (Math.hypot(x, z) < 9) continue;
    if (positions.some(position => Math.hypot(position.x - x, position.z - z) < minimumSpacing)) continue;

    const sample = generator.sampleLocalSurface(startLocation.latitude, startLocation.longitude, x, -z);
    if (!sample.isLand || sample.elevationMeters - startLocation.elevationMeters < -2) continue;
    positions.push({
      x,
      y: sample.elevationMeters - startLocation.elevationMeters,
      z
    });
  }

  const landmarkMaterial = new THREE.MeshStandardMaterial({ color: 0x344c35, roughness: 1 });
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x514332, roughness: 1 });

  for (const position of positions) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.25, 6), trunkMaterial);
    trunk.position.y = 0.62;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.5, 7), landmarkMaterial);
    crown.position.y = 2.25;
    tree.add(trunk, crown);
    tree.position.set(position.x, position.y, position.z);
    tree.name = "generated-tree";
    tree.traverse(object => {
      if (object.isMesh) object.castShadow = true;
    });
    scene.add(tree);
  }

  return positions;
}

export function createWorld(THREE) {
  const worldGenerator = createWorldGenerator({ seed: DEFAULT_WORLD_SEED });
  const startLocation = worldGenerator.findLandLocation();
  if (!startLocation) {
    throw new Error("MID: the generated planet did not contain a suitable starting land location.");
  }

  const patch = worldGenerator.generateLocalPatch({
    latitude: startLocation.latitude,
    longitude: startLocation.longitude,
    widthMeters: WORLD_PATCH_SIZE,
    depthMeters: WORLD_PATCH_SIZE,
    resolution: 96
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x28372c);
  scene.fog = new THREE.Fog(0x28372c, 45, 150);

  const hemisphere = new THREE.HemisphereLight(0xc7d7c3, 0x35402f, 2.0);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xffedcf, 2.1);
  sun.position.set(-18, 32, 12);
  scene.add(sun);

  scene.add(createTerrainMesh(THREE, patch));
  const landmarkPositions = createLandmarks(THREE, scene, worldGenerator, startLocation);

  return {
    scene,
    worldGenerator,
    startLocation,
    landmarkPositions
  };
}
