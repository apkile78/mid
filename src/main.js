import * as THREE from "../vendor/three/build/three.module.js";
import { createRenderer } from "./engine/renderer.js";
import { createCamera } from "./engine/camera.js";
import { createWorld } from "./world/world.js";
import { createPlayerView } from "./entities/player-view.js";
import { createPlayerState, updatePlanetaryPlayer } from "./simulation/player.js";
import { createWorldClock, advanceWorldClock, formatWorldClock } from "./simulation/world-clock.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { createChunkMap } from "./ui/chunk-map.js";
import { updateHud } from "./ui/hud.js";

const viewport = document.querySelector("#world-viewport");
const startupMessage = document.querySelector("#startup-message");
const interactionPrompt = document.querySelector("#interaction-prompt");
const interactionStatus = document.querySelector("#interaction-status");
const inventorySummary = document.querySelector("#inventory-summary");

function showStartupMessage(message, isError = false) {
  startupMessage.textContent = message;
  startupMessage.classList.toggle("error", isError);
}

function updateInventory(inventory) {
  if (!inventory.length) {
    inventorySummary.textContent = "Empty";
    return;
  }
  inventorySummary.textContent = inventory.map(item => `${item.label} ×${item.count}`).join(" · ");
}

function registerOfflineSupport() {
  if (!( "serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.hostname !== "localhost") return;
  navigator.serviceWorker.register("./sw.js")
    .then(() => showStartupMessage("Offline support enabled; world chunks are generated locally."))
    .catch(error => {
      console.warn("MID: service worker registration failed.", error);
      showStartupMessage("Offline caching unavailable in this browser.");
    });
}

async function startGame() {
  const renderer = createRenderer(THREE, viewport);
  const generatedWorld = createWorld(THREE);
  const scene = generatedWorld.scene;
  const cameraRig = createCamera(THREE, viewport.clientWidth / viewport.clientHeight);
  const playerState = createPlayerState(generatedWorld.startLocation);
  const playerView = createPlayerView(THREE);
  const clock = createWorldClock();
  const input = createKeyboardInput();

  await generatedWorld.updateStreaming(playerState.geo);
  scene.add(playerView);

  const chunkMap = createChunkMap({
    canvas: document.querySelector("#chunk-map-canvas"),
    panel: document.querySelector("#chunk-map-panel"),
    toggleButton: document.querySelector("#chunk-map-toggle"),
    closeButton: document.querySelector("#chunk-map-close"),
    centerButton: document.querySelector("#chunk-map-center"),
    currentChunkLabel: document.querySelector("#current-chunk-label"),
    selectedChunkLabel: document.querySelector("#selected-chunk-label"),
    getPlayerPosition: () => playerState.entity.position,
    landmarkPositions: [],
    worldBounds: { minX: -160, minZ: -160, maxX: 160, maxZ: 160 }
  });

  document.querySelector("#field-note").textContent =
    `Generated planet · ${playerState.geo.latitude.toFixed(2)}°, ${playerState.geo.longitude.toFixed(2)}° · ${generatedWorld.loadedChunkCount} chunks loaded.`;
  showStartupMessage("");

  let previousTime = performance.now();
  let hudAccumulator = 0;
  let worldAccumulator = 0;
  let mapAccumulator = 0;
  let interactionAccumulator = 0;
  let animationFrame = 0;
  let lastCenterKey = generatedWorld.centerChunkKey;
  let streamingTask = null;
  let interactionTask = null;
  let interactWasPressed = false;

  function resize() {
    const width = Math.max(1, viewport.clientWidth), height = Math.max(1, viewport.clientHeight);
    renderer.setSize(width, height);
    cameraRig.resize(width / height);
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(viewport);
  resize();

  function frame(now) {
    const deltaSeconds = Math.min((now - previousTime) / 1000, 0.05);
    previousTime = now;
    const controls = input.read();
    updatePlanetaryPlayer(playerState, controls, deltaSeconds, generatedWorld.worldGenerator.radiusMeters);
    advanceWorldClock(clock, deltaSeconds);

    if (controls.interact && !interactWasPressed && !interactionTask) {
      const target = generatedWorld.getNearbyInteractables()[0];
      if (target) {
        interactionTask = generatedWorld.searchContainer(target.chunkKey, target.id)
          .then(result => {
            if (result.alreadySearched) {
              interactionStatus.textContent = `${target.label} is empty.`;
              return;
            }
            for (const item of result.items) {
              const existing = playerState.inventory.find(entry => entry.id === item.id);
              if (existing) existing.count += item.count;
              else playerState.inventory.push({ ...item });
            }
            updateInventory(playerState.inventory);
            interactionStatus.textContent = result.items.length
              ? `Searched ${target.label}: ${result.items.map(item => `${item.label} ×${item.count}`).join(", ")}.`
              : `Searched ${target.label}: nothing useful inside.`;
          })
          .catch(error => {
            console.error("MID: furniture search failed.", error);
            interactionStatus.textContent = "Could not search that container.";
          })
          .finally(() => { interactionTask = null; });
      }
    }
    interactWasPressed = controls.interact;

    worldAccumulator += deltaSeconds;
    if (worldAccumulator >= 0.08) {
      worldAccumulator = 0;
      const address = generatedWorld.worldGenerator.getChunkAddress(playerState.geo.latitude, playerState.geo.longitude);
      const key = `${address.row}:${address.column}`;
      if (key !== lastCenterKey && !streamingTask) {
        lastCenterKey = key;
        streamingTask = generatedWorld.updateStreaming(playerState.geo)
          .catch(error => {
            console.error("MID: planetary chunk streaming failed.", error);
            showStartupMessage("World streaming failed. Your current location is preserved.", true);
          })
          .finally(() => { streamingTask = null; });
      } else {
        generatedWorld.rebase(playerState.geo);
      }
    }

    playerView.position.set(0, 0, 0);
    cameraRig.follow(0, 0, 0);
    renderer.render(scene, cameraRig.camera);

    interactionAccumulator += deltaSeconds;
    if (interactionAccumulator >= 0.15) {
      const nearby = generatedWorld.getNearbyInteractables()[0];
      interactionPrompt.hidden = !nearby;
      interactionPrompt.textContent = nearby ? `[E] Search ${nearby.label}` : "";
      interactionAccumulator = 0;
    }

    mapAccumulator += deltaSeconds;
    if (mapAccumulator >= 0.2) {
      chunkMap.update();
      mapAccumulator = 0;
    }
    hudAccumulator += deltaSeconds;
    if (hudAccumulator >= 0.1) {
      updateHud(playerState, formatWorldClock(clock));
      hudAccumulator = 0;
      const geo = playerState.geo;
      document.querySelector("#field-note").textContent =
        `Planetary position · ${geo.latitude.toFixed(2)}°, ${geo.longitude.toFixed(2)}° · ${generatedWorld.loadedChunkCount} nearby chunks loaded.`;
    }
    animationFrame = requestAnimationFrame(frame);
  }

  animationFrame = requestAnimationFrame(frame);
  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(animationFrame);
    resizeObserver.disconnect();
    chunkMap.dispose();
    input.dispose();
    generatedWorld.flush().catch(error => console.warn("MID: save flush failed.", error));
    generatedWorld.dispose().catch(error => console.warn("MID: world shutdown save failed.", error));
    renderer.dispose();
  }, { once: true });
}

startGame().then(registerOfflineSupport).catch(error => {
  console.error("MID failed to initialize.", error);
  showStartupMessage("3D initialization failed. Try a browser with WebGL support.", true);
});
