import { createSpatialEntity } from "./spatial/entity.js";
import { moveOnPlanet } from "../world/planet-navigation.js";

export function createPlayerState(startLocation = { latitude: 0, longitude: 0 }) {
  return {
    entity: createSpatialEntity({
      id: "player",
      position: { x: 0, y: 0, z: 0 },
      halfExtents: { x: 0.34, y: 0.9, z: 0.34 },
      tags: ["actor", "player"]
    }),
    geo: { latitude: startLocation.latitude, longitude: startLocation.longitude },
    health: 100,
    stamina: 100,
    inventory: [],
    walkSpeed: 4.2,
    runMultiplier: 1.65,
    staminaDrain: 19,
    staminaRecovery: 11
  };
}

export function updatePlanetaryPlayer(state, controls, deltaSeconds, radiusMeters = 6_371_000) {
  const moveEast = controls.x ?? 0;
  const moveNorth = -(controls.z ?? 0);
  const length = Math.hypot(moveEast, moveNorth);
  const moving = length > 0;
  const running = moving && controls.run && state.stamina > 0;
  const speed = state.walkSpeed * (running ? state.runMultiplier : 1);
  if (moving) {
    state.geo = moveOnPlanet(
      state.geo,
      moveEast / length * speed * deltaSeconds,
      moveNorth / length * speed * deltaSeconds,
      radiusMeters
    );
  }
  if (running) state.stamina = Math.max(0, state.stamina - state.staminaDrain * deltaSeconds);
  else state.stamina = Math.min(100, state.stamina + state.staminaRecovery * deltaSeconds);
  return state.geo;
}

export function updatePlayer(state, controls, deltaSeconds, spatialWorld) {
  let moveX = controls.x, moveZ = controls.z;
  const length = Math.hypot(moveX, moveZ), moving = length > 0;
  if (moving) { moveX /= length; moveZ /= length; }
  const running = moving && controls.run && state.stamina > 0;
  const speed = state.walkSpeed * (running ? state.runMultiplier : 1);
  if (moving) spatialWorld.move(state.entity, { x: moveX * speed * deltaSeconds, y: 0, z: moveZ * speed * deltaSeconds });
  if (running) state.stamina = Math.max(0, state.stamina - state.staminaDrain * deltaSeconds);
  else state.stamina = Math.min(100, state.stamina + state.staminaRecovery * deltaSeconds);
}
