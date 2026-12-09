export function updateHud(player, clock) {
  const healthValue = document.querySelector("#health-value");
  const staminaValue = document.querySelector("#stamina-value");
  const healthBar = document.querySelector("#health-bar");
  const staminaBar = document.querySelector("#stamina-bar");

  healthValue.textContent = Math.round(player.health);
  staminaValue.textContent = Math.round(player.stamina);
  healthBar.style.width = Math.max(0, Math.min(100, player.health)) + "%";
  staminaBar.style.width = Math.max(0, Math.min(100, player.stamina)) + "%";
  document.querySelector("#world-time").textContent = clock.time;
  document.querySelector("#world-day").textContent = "DAY " + clock.day;
}
