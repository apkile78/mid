# MID

MID is a long-term survival simulation project. The browser prototype has an Earth-scale procedural planet, spherical player movement, streamed settlements, local persistence, and the first scavenging interactions.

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
- `interiors.js`: deterministic ground-floor room themes, furniture layouts and searchable container contents for generated buildings.
- `world.js`: renders streamed terrain, roads, roofless building interiors and furniture. Searching a container marks it searched and persists that state in its chunk.
- `main.js`: connects the E-key search interaction to a small inventory display.

The world is generated locally from a seed. No real-world geographic datasets or online map services are used. The result is a fictional Earth-scale planet rather than a copy of Earth's actual continents or cities.

## Persistence
The world controller exposes `setObjectState(chunkKey, objectId, value)` and `flush()`. Furniture search state and its generated contents are stored per chunk and restored when the chunk is streamed back in. Save data is local to the browser profile and is not synchronized between devices. Clearing site data can erase it.

## Current gameplay milestone
The first playable scavenging step adds room interiors, desks, cabinets, shelves, beds and other furniture, plus searchable containers with deterministic supplies. Walk close to searchable furniture and press **E**. A searched container stays searched when its chunk is unloaded and revisited.

## Current boundaries
This is an early gameplay slice, not the complete survival game. Interiors currently use a simple ground-floor layout; upper-floor traversal, room partitions, doors, windows, furniture collision, needs such as hunger/thirst, zombies, combat, vehicles and full city-scale population simulation are not implemented yet. The settlement generator remains a broad procedural heuristic, and the renderer is still placeholder geometry rather than finished art. There has been no live-browser playtest.

## Development
Use focused pull requests. Automated tests run with GitHub Actions. Three.js should remain a rendering dependency; authoritative world and simulation state belongs in plain JavaScript modules.
