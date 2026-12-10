import * as THREE from "../vendor/three/build/three.module.js";
import { createRenderer } from "./engine/renderer.js";
import { createCamera } from "./engine/camera.js";
import { createWorld, WORLD_BOUNDS } from "./world/world.js";
import { createPlayerView } from "./entities/player-view.js";
import { createPlayerState, updatePlayer } from "./simulation/player.js";
import { createSpatialEntity } from "./simulation/spatial/entity.js";
import { createSpatialWorld } from "./simulation/spatial/spatial-world.js";
import { createWorldClock, advanceWorldClock, formatWorldClock } from "./simulation/world-clock.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { createChunkMap } from "./ui/chunk-map.js";
import { updateHud } from "./ui/hud.js";

const viewport = document.querySelector("#world-viewport");
const startupMessage = document.querySelector("#startup-message");

function showStartupMessage(message, isError = false) {
  startupMessage.textContent = message;
  startupMessage.classList.toggle("error", isError);
}

function registerOfflineSupport() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.hostname !== "localhost") return;

  navigator.serviceWorker.register("./sw.js")
    .then(() => showStartupMessage("Offline support enabled; cache fills during installation."))
    .catch((error) => {
      console.warn("MID: service worker registration failed.", error);
      showStartupMessage("Offline caching unavailable in this browser.");
    });
}

function startGame() {
  const renderer = createRenderer(THREE, viewport);
  const generatedWorld = createWorld(THREE);
  const scene = generatedWorld.scene;
  const cameraRig = createCamera(THREE, viewport.clientWidth / viewport.clientHeight);
  const playerState = createPlayerState();
  const spatialWorld = createSpatialWorld();
  const playerView = createPlayerView(THREE);
  const clock = createWorldClock();
  const input = createKeyboardInput();

  spatialWorld.addEntity(playerState.entity);
  generatedWorld.landmarkPositions.forEach((landmark, index) => {
    spatialWorld.addEntity(createSpatialEntity({
      id: `landmark-tree-${index}`,
      position: { x: landmark.x, y: landmark.y + 1.5, z: landmark.z },
      halfExtents: { x: 0.9, y: 1.5, z: 0.9 },
      isStatic: true,
      tags: ["obstacle", "vegetation"]
    }));
  });

  const chunkMap = createChunkMap({
    canvas: document.querySelector("#chunk-map-canvas"),
    panel: document.querySelector("#chunk-map-panel"),
    toggleButton: document.querySelector("#chunk-map-toggle"),
    closeButton: document.querySelector("#chunk-map-close"),
    centerButton: document.querySelector("#chunk-map-center"),
    currentChunkLabel: document.querySelector("#current-chunk-label"),
    selectedChunkLabel: document.querySelector("#selected-chunk-label"),
    getPlayerPosition: () => playerState.entity.position,
    landmarkPositions: generatedWorld.landmarkPositions,
    worldBounds: WORLD_BOUNDS
  });

  scene.add(playerView);
  document.querySelector("#field-note").textContent =
    `Procedurally generated terrain · ${generatedWorld.startLocation.latitude.toFixed(1)}° latitude, ${generatedWorld.startLocation.longitude.toFixed(1)}° longitude.`;
  showStartupMessage("");

  let previousTime = performance.now();
  let hudAccumulator = 0;
  let mapAccumulator = 0;
  let animationFrame = 0;

  function resize() {
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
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
    updatePlayer(playerState, controls, deltaSeconds, spatialWorld);

    const position = playerState.entity.position;
    const groundSample = generatedWorld.worldGenerator.sampleLocalSurface(
      generatedWorld.startLocation.latitude,
      generatedWorld.startLocation.longitude,
      position.x,
      -position.z
    );
    position.y = groundSample.elevationMeters - generatedWorld.startLocation.elevationMeters;

    advanceWorldClock(clock, deltaSeconds);
    playerView.position.set(position.x, position.y, position.z);
    cameraRig.follow(position.x, position.z, position.y);
    renderer.render(scene, cameraRig.camera);

    mapAccumulator += deltaSeconds;
    if (mapAccumulator >= 0.1) {
      chunkMap.update();
      mapAccumulator = 0;
    }

    hudAccumulator += deltaSeconds;
    if (hudAccumulator >= 0.1) {
      updateHud(playerState, formatWorldClock(clock));
      hudAccumulator = 0;
    }

    animationFrame = requestAnimationFrame(frame);
  }

  animationFrame = requestAnimationFrame(frame);

  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(animationFrame);
    resizeObserver.disconnect();
    chunkMap.dispose();
    input.dispose();
    renderer.dispose();
  }, { once: true });
}

try {
  startGame();
  registerOfflineSupport();
} catch (error) {
  console.error("MID failed to initialize.", error);
  showStartupMessage("3D initialization failed. Try a browser with WebGL support.", true);
}
