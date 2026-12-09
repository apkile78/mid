export const WORLD_LANDMARK_POSITIONS = [
  [-8, -7], [-12, 4], [10, -9], [14, 6], [-18, 13],
  [20, -15], [5, 17], [-24, -12], [26, 12], [-3, 24]
];

export function createWorld(THREE) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x28372c);
  scene.fog = new THREE.Fog(0x28372c, 45, 150);

  const hemisphere = new THREE.HemisphereLight(0xc7d7c3, 0x35402f, 2.0);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xffedcf, 2.1);
  sun.position.set(-18, 32, 12);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ color: 0x536347, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  scene.add(ground);

  const grid = new THREE.GridHelper(240, 120, 0x607252, 0x607252);
  grid.position.y = 0.005;
  grid.material.transparent = true;
  grid.material.opacity = 0.19;
  scene.add(grid);

  const landmarkMaterial = new THREE.MeshStandardMaterial({ color: 0x344c35, roughness: 1 });
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x514332, roughness: 1 });

  for (const [x, z] of WORLD_LANDMARK_POSITIONS) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.25, 6), trunkMaterial);
    trunk.position.y = 0.62;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.5, 7), landmarkMaterial);
    crown.position.y = 2.25;
    tree.add(trunk, crown);
    tree.position.set(x, 0, z);
    scene.add(tree);
  }

  return scene;
}
