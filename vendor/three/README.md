# Vendored Three.js

MID vendors the official Three.js r187 browser distribution so the renderer does not depend on a runtime CDN.

- Upstream project: https://github.com/mrdoob/three.js
- Pinned release: r187
- Release tag: https://github.com/mrdoob/three.js/tree/r187
- License: MIT (see LICENSE)

The browser build files are kept unchanged from the upstream release. MID imports the ES module build from `build/three.module.js`; its local `three.core.js` dependency is included beside it. The TSL and WebGPU builds are also included for future engine work.

If MID needs to patch Three.js, record the reason and the affected upstream file in a separate commit. Keep changes to the vendored library distinct from MID's own engine code so future upstream updates can be compared and merged deliberately.
