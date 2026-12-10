# MID

MID is a long-term survival simulation project. The current repository contains the first browser-playable 3D foundation.

## Technology

- JavaScript ES modules
- Three.js r187, vendored locally under \`vendor/three/\`
- No runtime CDN dependencies
- Static hosting through GitHub Pages

## Run

Open the published GitHub Pages site in a modern browser with WebGL support. The first visit needs an internet connection so the browser can download the game and install its service worker cache. After the cache has been populated, the application shell and vendored Three.js files can load offline, subject to the browser retaining the site's storage.

Opening \`index.html\` directly through \`file://\` is not a supported run mode because browsers restrict ES module loading and service workers in that context.

## Development architecture

- \`src/engine/\`: rendering and camera setup
- \`src/world/\`: world coordinates, 64-metre chunk addressing, planetary geography, and world presentation
- \`src/entities/\`: visual representations of entities
- \`src/simulation/\`: game state and simulation rules, independent of Three.js
- \`src/simulation/spatial/\`: entity transforms, spatial-world registry, and collision queries
- \`src/input/\`: player input
- \`src/ui/\`: interface and map presentation
- \`vendor/three/\`: pinned upstream Three.js browser distribution

### Spatial foundation

World coordinates are independent of the camera and renderer. X/Z represent the ground plane; Y represents elevation. The current world chunk standard is 64 × 64 metres. Chunk helpers correctly map negative coordinates and can still accept an explicit alternate chunk size for tests or future tools.

Simulation entities have stable IDs, 3D positions, rotations, collision extents, and tags. The initial collision implementation uses axis-separated 3D AABBs for deterministic movement against static obstacles. It is a deliberately small foundation, not a complete physics engine: rotated collision shapes, slopes, dynamic-body response, and continuous collision detection are not implemented yet.

The camera accepts its own target, offset, and explicit position. The current prototype still follows the player, but camera placement is no longer embedded in player simulation.

### Chunk map

Press **M** or use the map button to open the top-down chunk map. Each square represents one 64 × 64 metre chunk; the map does not display individual one-metre simulation cells. Drag to pan, use the mouse wheel to zoom, select a chunk to inspect its coordinates and world-space bounds, or recenter on the player.

The dashed outline marks the current prototype ground plane, the small dots mark the existing tree landmarks, and the pale marker shows the player. The map is an inspection/navigation view over the current prototype area; it does not imply that chunk generation, streaming, exploration fog, or per-chunk persistence has been implemented.

### Planetary geography foundation

\`src/world/planet.js\` contains renderer-independent spherical coordinate helpers and an initial procedural planetary surface generator. It creates tectonic-style plate regions on a sphere, assigns continental or oceanic crust, and derives broad elevation and simplified boundary uplift from plate relationships plus continuous spherical noise fields.

The generator samples latitude/longitude on demand rather than allocating a planet-wide one-metre grid. Its exported generation state contains the generated plate and noise parameters, allowing the same geography to be restored without exposing a player-facing seed.

### Global climate, drainage, and biomes

\`src/world/planetary-fields.js\` builds a configurable coarse global field from the planetary surface sampler. It estimates temperature from latitude and elevation, rainfall from latitude climate belts and ocean distance, and classifies broad biome regions.

The same field derives drainage using a spherical-neighbour grid, ocean outlets, depression filling, drainage area, annual runoff estimates, rivers, and inland lake candidates. Longitude wraps across the date line, and cell areas account for latitude so high-latitude cells are not treated as equal-area rectangles.

This is a planetary overview layer, not final local weather or hydrology. At the default 2-degree resolution, each cell represents a broad region; it cannot resolve local watersheds, small rivers, hills, or microclimates. Local terrain refinement, physically richer erosion, seasonal weather, and a rendered globe remain future work.

Three.js displays the world; it should not own authoritative simulation state.

## Offline note

The service worker caches the application shell and local engine files after a successful online visit. This is browser offline support, not yet a standalone desktop package. A future desktop build can use the same local assets and simulation code.

## Pull requests

Use feature branches and pull requests for changes. Keep each PR focused and include testing notes and known limitations.
