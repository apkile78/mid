import { CHUNK_SIZE, getChunkBounds, worldToChunk } from "../world/chunks.js";

const MIN_VISIBLE_CHUNKS = 3;
const MAX_VISIBLE_CHUNKS = 21;

export function createChunkMap({
  canvas,
  panel,
  toggleButton,
  closeButton,
  centerButton,
  currentChunkLabel,
  selectedChunkLabel,
  getPlayerPosition,
  landmarkPositions,
  worldBounds
}) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("MID: 2D canvas is unavailable for the chunk map.");

  let isOpen = false;
  let followPlayer = true;
  let selectionPinned = false;
  let visibleChunks = 9;
  let center = { x: 0, z: 0 };
  let selectedChunk = { x: 0, z: 0 };
  let drag = null;
  let cssWidth = 0;
  let cssHeight = 0;
  let pixelRatio = 1;

  function currentChunk() {
    return worldToChunk(getPlayerPosition());
  }

  function formatChunk(chunk) {
    const bounds = getChunkBounds(chunk.x, chunk.z);
    return `(${chunk.x}, ${chunk.z}) · X ${bounds.minX}–${bounds.maxX} m · Z ${bounds.minZ}–${bounds.maxZ} m`;
  }

  function updateLabels() {
    const current = currentChunk();
    currentChunkLabel.textContent = `Current chunk: (${current.x}, ${current.z})`;
    if (!selectionPinned) selectedChunk = { ...current };
    selectedChunkLabel.textContent = `Selected chunk: ${formatChunk(selectedChunk)}`;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pixelRatio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
    cssWidth = rect.width;
    cssHeight = rect.height;
    canvas.width = Math.round(cssWidth * pixelRatio);
    canvas.height = Math.round(cssHeight * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    draw();
  }

  function draw() {
    if (!isOpen || !cssWidth || !cssHeight) return;

    context.clearRect(0, 0, cssWidth, cssHeight);
    context.fillStyle = "#111914";
    context.fillRect(0, 0, cssWidth, cssHeight);

    const cellSize = Math.min(cssWidth, cssHeight) / visibleChunks;
    const halfWidth = cssWidth / 2;
    const halfHeight = cssHeight / 2;
    const minChunkX = Math.floor(center.x - visibleChunks / 2) - 1;
    const maxChunkX = Math.ceil(center.x + visibleChunks / 2) + 1;
    const minChunkZ = Math.floor(center.z - visibleChunks / 2) - 1;
    const maxChunkZ = Math.ceil(center.z + visibleChunks / 2) + 1;

    for (let chunkZ = minChunkZ; chunkZ <= maxChunkZ; chunkZ += 1) {
      for (let chunkX = minChunkX; chunkX <= maxChunkX; chunkX += 1) {
        const bounds = getChunkBounds(chunkX, chunkZ);
        const insidePrototypeBounds =
          bounds.maxX > worldBounds.minX && bounds.minX < worldBounds.maxX &&
          bounds.maxZ > worldBounds.minZ && bounds.minZ < worldBounds.maxZ;
        const left = halfWidth + (chunkX - center.x) * cellSize;
        const top = halfHeight + (chunkZ - center.z) * cellSize;

        context.fillStyle = insidePrototypeBounds ? "#263c2c" : "#151e18";
        context.fillRect(left + 1, top + 1, cellSize - 2, cellSize - 2);
        context.strokeStyle = "#526454";
        context.lineWidth = 1;
        context.strokeRect(left, top, cellSize, cellSize);

        if (cellSize >= 36) {
          context.fillStyle = insidePrototypeBounds ? "#a9bba7" : "#667469";
          context.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(`${chunkX}, ${chunkZ}`, left + cellSize / 2, top + cellSize / 2);
        }
      }
    }

    // Outline the currently represented prototype terrain footprint.
    const boundsLeft = halfWidth + (worldBounds.minX / CHUNK_SIZE - center.x) * cellSize;
    const boundsRight = halfWidth + (worldBounds.maxX / CHUNK_SIZE - center.x) * cellSize;
    const boundsTop = halfHeight + (worldBounds.minZ / CHUNK_SIZE - center.z) * cellSize;
    const boundsBottom = halfHeight + (worldBounds.maxZ / CHUNK_SIZE - center.z) * cellSize;
    context.save();
    context.strokeStyle = "#91b28b";
    context.lineWidth = 2;
    context.setLineDash([5, 4]);
    context.strokeRect(boundsLeft, boundsTop, boundsRight - boundsLeft, boundsBottom - boundsTop);
    context.restore();

    // Landmark dots are positions in world space, grouped visually by their containing chunk.
    for (const landmark of landmarkPositions) {
      const x = halfWidth + (landmark.x / CHUNK_SIZE - center.x) * cellSize;
      const y = halfHeight + (landmark.z / CHUNK_SIZE - center.z) * cellSize;
      if (x < 0 || x > cssWidth || y < 0 || y > cssHeight) continue;
      context.beginPath();
      context.fillStyle = "#a9b77b";
      context.arc(x, y, Math.max(2.5, cellSize * 0.055), 0, Math.PI * 2);
      context.fill();
    }

    const player = getPlayerPosition();
    const playerX = halfWidth + (player.x / CHUNK_SIZE - center.x) * cellSize;
    const playerY = halfHeight + (player.z / CHUNK_SIZE - center.z) * cellSize;

    const selectedLeft = halfWidth + (selectedChunk.x - center.x) * cellSize;
    const selectedTop = halfHeight + (selectedChunk.z - center.z) * cellSize;
    context.strokeStyle = "#e3c77b";
    context.lineWidth = 2;
    context.strokeRect(selectedLeft + 2, selectedTop + 2, cellSize - 4, cellSize - 4);

    context.beginPath();
    context.fillStyle = "#f0e5c3";
    context.arc(playerX, playerY, 5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#18231a";
    context.lineWidth = 2;
    context.stroke();
  }

  function open() {
    isOpen = true;
    panel.hidden = false;
    toggleButton.setAttribute("aria-expanded", "true");
    toggleButton.textContent = "CLOSE MAP [M]";
    update();
    requestAnimationFrame(resizeCanvas);
  }

  function close() {
    isOpen = false;
    panel.hidden = true;
    toggleButton.setAttribute("aria-expanded", "false");
    toggleButton.textContent = "MAP [M]";
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  function update() {
    const player = getPlayerPosition();
    const current = worldToChunk(player);
    updateLabels();
    if (followPlayer) {
      center = { x: player.x / CHUNK_SIZE, z: player.z / CHUNK_SIZE };
    }
    if (!selectionPinned) selectedChunk = { ...current };
    draw();
  }

  function centerOnPlayer() {
    followPlayer = true;
    selectionPinned = false;
    update();
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (cssWidth / rect.width),
      y: (event.clientY - rect.top) * (cssHeight / rect.height)
    };
  }

  function chunkAt(point) {
    const cellSize = Math.min(cssWidth, cssHeight) / visibleChunks;
    return {
      x: Math.floor(center.x + (point.x - cssWidth / 2) / cellSize),
      z: Math.floor(center.z + (point.y - cssHeight / 2) / cellSize)
    };
  }

  function onPointerDown(event) {
    if (!isOpen) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
  }

  function onPointerMove(event) {
    if (!drag || !isOpen) return;
    const deltaX = event.clientX - drag.lastX;
    const deltaY = event.clientY - drag.lastY;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) drag.moved = true;
    if (drag.moved) {
      const cellSize = Math.min(cssWidth, cssHeight) / visibleChunks;
      center.x -= deltaX / cellSize;
      center.z -= deltaY / cellSize;
      followPlayer = false;
      selectionPinned = true;
      draw();
    }
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
  }

  function onPointerUp(event) {
    if (!drag) return;
    if (!drag.moved) {
      selectedChunk = chunkAt(canvasPoint(event));
      selectionPinned = true;
      followPlayer = false;
      updateLabels();
      draw();
    }
    drag = null;
  }

  function onPointerCancel() {
    drag = null;
  }

  function onWheel(event) {
    if (!isOpen) return;
    event.preventDefault();
    visibleChunks = Math.max(
      MIN_VISIBLE_CHUNKS,
      Math.min(MAX_VISIBLE_CHUNKS, visibleChunks + Math.sign(event.deltaY))
    );
    draw();
  }

  function onKeyDown(event) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
    if (event.key.toLowerCase() === "m") {
      event.preventDefault();
      toggle();
    } else if (event.key === "Escape" && isOpen) {
      close();
    }
  }

  toggleButton.addEventListener("click", toggle);
  closeButton.addEventListener("click", close);
  centerButton.addEventListener("click", centerOnPlayer);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvas);

  updateLabels();
  return {
    update,
    open,
    close,
    dispose() {
      resizeObserver.disconnect();
      toggleButton.removeEventListener("click", toggle);
      closeButton.removeEventListener("click", close);
      centerButton.removeEventListener("click", centerOnPlayer);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
    }
  };
}
