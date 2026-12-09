export function createCamera(THREE, aspect) {
  const viewHeight = 18;
  const camera = new THREE.OrthographicCamera(
    -viewHeight * aspect / 2,
    viewHeight * aspect / 2,
    viewHeight / 2,
    -viewHeight / 2,
    0.1,
    500
  );

  function follow(x, z) {
    camera.position.set(x, 28, z + 18);
    camera.lookAt(x, 0, z);
  }

  function resize(nextAspect) {
    camera.left = -viewHeight * nextAspect / 2;
    camera.right = viewHeight * nextAspect / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
  }

  follow(0, 0);
  return { camera, follow, resize };
}
