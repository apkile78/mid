export function createPlayerState() {
  return {
    x: 0,
    z: 0,
    health: 100,
    stamina: 100,
    walkSpeed: 4.2,
    runMultiplier: 1.65,
    staminaDrain: 19,
    staminaRecovery: 11
  };
}

export function updatePlayer(state, controls, deltaSeconds) {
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
    state.x += moveX * speed * deltaSeconds;
    state.z += moveZ * speed * deltaSeconds;
  }

  if (running) {
    state.stamina = Math.max(0, state.stamina - state.staminaDrain * deltaSeconds);
  } else {
    state.stamina = Math.min(100, state.stamina + state.staminaRecovery * deltaSeconds);
  }
}
