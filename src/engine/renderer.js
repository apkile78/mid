export function createRenderer(THREE, container) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance"
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x28372c, 1);

  container.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-label", "MID 3D world");

  return renderer;
}
