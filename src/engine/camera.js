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

  const offset = { x: 0, y: 28, z: 18 };
  const target = { x: 0, y: 0, z: 0 };

  function applyTarget() {
    camera.position.set(
      target.x + offset.x,
      target.y + offset.y,
      target.z + offset.z
    );
    camera.lookAt(target.x, target.y, target.z);
  }

  function follow(x, z, y = 0) {
    setTarget(x, y, z);
  }

  function setTarget(x, y, z) {
    target.x = x;
    target.y = y;
    target.z = z;
    applyTarget();
  }

  function setOffset(x, y, z) {
    offset.x = x;
    offset.y = y;
    offset.z = z;
    applyTarget();
  }

  function setCameraPosition(x, y, z) {
    camera.position.set(x, y, z);
    camera.lookAt(target.x, target.y, target.z);
  }

  function resize(nextAspect) {
    camera.left = -viewHeight * nextAspect / 2;
    camera.right = viewHeight * nextAspect / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
  }

  applyTarget();
  return { camera, follow, setTarget, setOffset, setCameraPosition, resize };
}
