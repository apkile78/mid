# MID

MID is a long-term survival simulation project. The current repository contains a browser-playable 3D prototype with a procedural planetary surface foundation.

## Technology

- JavaScript ES modules
- Three.js r187, vendored locally under `vendor/three/`
- No runtime CDN dependencies
- Static hosting through GitHub Pages

## Run

Open the published GitHub Pages site in a modern browser with WebGL support. The first visit needs an internet connection so the browser can download the game and install its service worker cache. After the cache has been populated, the application shell and vendored Three.js files can load offline, subject to the browser retaining the site's storage.

Opening `index.html` directly through `file://` is not a supported run mode because browsers restrict ES module loading and service workers in that context.

## Development architecture

- `src/engine/`: rendering and camera setup
- `src/world/`: planetary geography, deterministic world generation, chunk addressing, and world presentation
- `src/entities/`: visual representations of entities
- `src/simulation/`: game state and simulation rules, independent of Three.js
- `src/simulation/spatial/`: entity transforms, spatial-world registry, and collision queries
- `src/input/`: player input
- `src/ui/`: interface and map presentation
- `vendor/three/`: pinned upstream Three.js browser distribution

### Spatial foundation

World coordinates are independent of the camera and renderer. X/Z represent the local ground plane; Y represents elevation. The current world chunk standard is 64 × 64 metres. Chunk helpers correctly map negative coordinates and can still accept an explicit alternate chunk size for tests or future tools.

Simulation entities have stable IDs, 3D positions, rotations, collision extents, and tags. The initial collision implementation uses axis-separated 3D AABBs for deterministic movement against static obstacles. It is a deliberately small foundation, not a complete physics engine: rotated collision shapes, slopes, dynamic-body response, and continuous collision detection are not implemented yet.

### Procedural planetary world generation

`src/world/planet.js` provides the spherical planetary surface sampler. `src/world/world-generator.js` builds on it with:

- A deterministic world seed and reproducible generation state.
- Earth-scale spherical dimensions (6,371 km mean radius).
- Procedural continental/oceanic crust, broad elevation and tectonic boundary features.
- Continuous, seeded local terrain relief.
- Geographic 64-metre chunk addressing. Longitude cell counts adapt by latitude so chunks remain approximately square on the planet rather than treating every longitude degree as the same ground distance.
- On-demand chunk mesh data, including local vertex positions, elevations, land masks and plate identifiers.
- Local tangent-plane terrain patches for the current top-down playable presentation.
- A deterministic land search for the prototype starting location.

The game only generates the small local terrain patch it currently displays. It does not allocate a planet-wide grid or pre-generate every chunk. The same seed and exported generation state reproduce the same terrain without external datasets, downloads, or runtime network access.

This is a practical procedural approximation, not a scientific Earth model. It does not reproduce Earth's actual continents or cities, and it does not yet implement full spherical player movement, automatic chunk streaming, climate, rivers, roads, settlements, building generation, or persistent chunk saves. The current player moves on a local top-down terrain patch, with terrain height sampled beneath the player.

### Chunk map

Press **M** or use the map button to open the top-down chunk map. Each square represents one 64 × 64 metre local chunk. The map currently inspects the prototype terrain patch; it is not yet a global planetary navigation map.

Three.js displays the world; it should not own authoritative simulation state.

## Offline note

The service worker caches the application shell and local engine files after a successful online visit. This is browser offline support, not yet a standalone desktop package. A future desktop build can use the same local assets and simulation code.

## Pull requests

Use feature branches and pull requests for changes. Keep each PR focused and include testing notes and known limitations.
