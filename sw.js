const CACHE_NAME = "mid-shell-r6";
const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./src/main.js",
  "./src/engine/renderer.js",
  "./src/engine/camera.js",
  "./src/world/world.js",
  "./src/world/coordinates.js",
  "./src/world/chunks.js",
  "./src/world/wrapping.js",
  "./src/world/planet.js",
  "./src/world/planetary-fields.js",
  "./src/entities/player-view.js",
  "./src/simulation/player.js",
  "./src/simulation/spatial/entity.js",
  "./src/simulation/spatial/collision.js",
  "./src/simulation/spatial/spatial-world.js",
  "./src/simulation/world-clock.js",
  "./src/input/keyboard.js",
  "./src/ui/chunk-map.js",
  "./src/ui/hud.js",
  "./vendor/three/build/three.module.js",
  "./vendor/three/build/three.core.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("mid-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      }).catch(() => {
        if (request.mode === "navigate") return caches.match("./index.html");
        throw new Error("MID: resource is not available offline.");
      });
    })
  );
});
