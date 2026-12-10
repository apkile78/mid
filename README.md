# MID

MID is a long-term survival simulation project. The browser prototype now has an Earth-scale procedural planet, spherical player movement, automatic local chunk streaming, generated settlements, and persistent chunk state.

## Technology
- JavaScript ES modules
- Three.js r187, vendored locally under `vendor/three/`
- No runtime CDN dependencies or geographic data downloads
- IndexedDB for local world changes; browser storage remains device/browser-local

## Run
Open the published GitHub Pages site in a modern browser with WebGL support. The first visit needs an internet connection to download the application and install its service-worker cache. After a successful cache install, application assets can be available offline, subject to browser storage retention. Opening `index.html` through `file://` is unsupported.

## World systems
- `src/world/planet.js` and `world-generator.js`: deterministic spherical Earth-scale procedural geography, terrain relief and geographic 64 m chunk addresses.
- `planet-navigation.js`: great-circle movement and local tangent-plane projection. Longitude wraps naturally and movement remains defined across the poles.
- `chunk-streamer.js`: loads a bounded 5 × 5 neighbourhood of 64 m chunks around the player, unloads chunks outside it, and restores saved state when a chunk is revisited.
- `chunk-store.js`: IndexedDB-backed chunk persistence, namespaced by world seed. The in-memory store is used only where IndexedDB is unavailable.
- `settlements.js`: deterministic procedural villages, towns and occasional cities, with local road segments and building footprints.
- `world.js`: renders streamed terrain, vegetation, roads and buildings; rebases nearby chunks into a local coordinate frame to avoid floating-point precision problems at planetary scale.

The world is generated locally from a seed. No real-world geographic datasets or online map services are used. The result is a fictional Earth-scale planet rather than a copy of Earth's actual continents or cities.

## Persistence API
The world controller exposes `setObjectState(chunkKey, objectId, value)` and `flush()`. Object state such as `{ destroyed: true }` is stored per chunk and restored when that chunk is streamed back in. Save data is local to the browser profile and is not synchronized between devices. Clearing site data can erase it.

## Current boundaries
This milestone connects spherical traversal, chunk streaming, settlement generation and persistent chunk state in one runtime path. It is still an early simulation foundation: the local renderer uses a tangent-plane view around the survivor; the settlement rules are intentionally broad procedural heuristics rather than a detailed population/culture simulation; there is no gameplay interaction for looting or demolishing generated structures yet; and there is no cloud or cross-device save system. Terrain and structures are currently lightweight representations, not finished art or a complete physics/collision model.

## Development
Use focused pull requests. Automated tests run with `npm test` in GitHub Actions. Three.js should remain a rendering dependency; authoritative world and simulation state belongs in plain JavaScript modules.
