import * as THREE from "../vendor/three/build/three.module.js";
import { createRenderer } from "./engine/renderer.js";
import { createCamera } from "./engine/camera.js";
import { createWorld, WORLD_LANDMARK_POSITIONS } from "./world/world.js";
import { createPlayerView } from "./entities/player-view.js";
import { createPlayerState, updatePlayer } from "./simulation/player.js";
import { createSpatialEntity } from "./simulation/spatial/entity.js";
import { createSpatialWorld } from "./simulation/spatial/spatial-world.js";
import { createWorldClock, advanceWorldClock, formatWorldClock } from "./simulation/world-clock.js";
import { createKeyboardInput } from "./input/keyboard.js";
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
  const scene = createWorld(THREE);
  const cameraRig = createCamera(THREE, viewport.clientWidth / viewport.clientHeight);
  const playerState = createPlayerState();
  const spatialWorld = createSpatialWorld();
  const playerView = createPlayerView(THREE);
  const clock = createWorldClock();
  const input = createKeyboardInput();

  spatialWorld.addEntity(playerState.entity);
  WORLD_LANDMARK_POSITIONS.forEach(([x, z], index) => {
    spatialWorld.addEntity(createSpatialEntity({
      id: `landmark-tree-${index}`,
      position: { x, y: 1.5, z },
      halfExtents: { x: 0.9, y: 1.5, z: 0.9 },
      isStatic: true,
      tags: ["obstacle", "vegetation"]
    }));
  });

  scene.add(playerView);
  showStartupMessage("");

  let previousTime = performance.now();
  let hudAccumulator = 0;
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
    advanceWorldClock(clock, deltaSeconds);

    const position = playerState.entity.position;
    playerView.position.set(position.x, position.y, position.z);
    cameraRig.follow(position.x, position.z, position.y);
    renderer.render(scene, cameraRig.camera);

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
