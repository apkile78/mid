export function createPlayerView(THREE) {
  const player = new THREE.Group();

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xc8cbb6,
    roughness: 0.82
  });
  const packMaterial = new THREE.MeshStandardMaterial({
    color: 0x6c7654,
    roughness: 1
  });

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.72, 4, 8),
    bodyMaterial
  );
  body.position.y = 0.72;
  body.castShadow = true;
  player.add(body);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.48, 0.2),
    packMaterial
  );
  pack.position.set(0, 0.78, -0.29);
  player.add(pack);

  return player;
}
