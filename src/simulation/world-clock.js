export function createWorldClock() {
  return {
    day: 1,
    minutes: 8 * 60,
    gameMinutesPerRealSecond: 4
  };
}

export function advanceWorldClock(clock, deltaSeconds) {
  clock.minutes += deltaSeconds * clock.gameMinutesPerRealSecond;

  while (clock.minutes >= 24 * 60) {
    clock.minutes -= 24 * 60;
    clock.day += 1;
  }
}

export function formatWorldClock(clock) {
  const totalMinutes = Math.floor(clock.minutes);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return {
    time: String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0"),
    day: clock.day
  };
}
