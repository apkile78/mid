# MID

MID is a long-term survival simulation project. The current repository contains the first browser-playable 3D foundation.

## Technology

- JavaScript ES modules
- Three.js r187, vendored locally under `vendor/three/`
- No runtime CDN dependencies
- Static hosting through GitHub Pages

## Run

Open the published GitHub Pages site in a modern browser with WebGL support. The first visit needs an internet connection so the browser can download the game and install its service worker cache. After the cache has been populated, the application shell and vendored Three.js files can load offline, subject to the browser retaining its site data.

Opening `index.html` directly through `file://` is not a supported run mode because browsers restrict ES module loading and service workers in that context.

## Development

The game is intentionally separated into layers:

- `src/engine/`: rendering and camera setup
- `src/world/`: world presentation
- `src/entities/`: visual representations of entities
- `src/simulation/`: game state and simulation rules, independent of Three.js
- `src/input/`: player input
- `src/ui/`: interface updates
- `vendor/three/`: pinned upstream Three.js browser distribution

Keep simulation rules independent of rendering wherever practical. Three.js displays the world; it should not own the authoritative state of the simulation.

## Offline note

The service worker caches the application shell and local engine files after a successful online visit. This is browser offline support, not yet a standalone desktop package. A future desktop build can use the same local assets and simulation code.

## Pull requests

Use feature branches and pull requests for changes. Keep each PR focused and include testing notes and known limitations.
