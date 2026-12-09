import { createSpatialEntity } from "./spatial/entity.js";

export function createPlayerState() {
  return {
    entity: createSpatialEntity({
      id: "player",
      position: { x: 0, y: 0, z: 0 },
      halfExtents: { x: 0.34, y: 0.9, z: 0.34 },
      tags: ["actor", "player"]
    }),
    health: 100,
    stamina: 100,
    walkSpeed: 4.2,
    runMultiplier: 1.65,
    staminaDrain: 19,
    staminaRecovery: 11
  };
}

export function updatePlayer(state, controls, deltaSeconds, spatialWorld) {
  let moveX = controls.x;
  let moveZ = controls.z;
  const length = Math.hypot(moveX, moveZ);
  const moving = length > 0;

  if (moving) {
    moveX /= length;
    moveZ /= length;
  }

  const running = moving && controls.run && state.stamina > 0;
  const speed = state.walkSpeed * (running ? state.runMultiplier : 1);

  if (moving) {
    spatialWorld.move(state.entity, {
      x: moveX * speed * deltaSeconds,
      y: 0,
      z: moveZ * speed * deltaSeconds
    });
  }

  if (running) {
    state.stamina = Math.max(0, state.stamina - state.staminaDrain * deltaSeconds);
  } else {
    state.stamina = Math.min(100, state.stamina + state.staminaRecovery * deltaSeconds);
  }
}
