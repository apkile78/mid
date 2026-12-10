const MOVEMENT_KEYS = new Set([
  "w", "a", "s", "d",
  "arrowup", "arrowleft", "arrowdown", "arrowright",
  "shift", "e"
]);

export function createKeyboardInput() {
  const pressed = new Set();

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (MOVEMENT_KEYS.has(key)) {
      pressed.add(key);
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    pressed.delete(event.key.toLowerCase());
  }

  function onBlur() {
    pressed.clear();
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  return {
    read() {
      return {
        x: Number(pressed.has("d") || pressed.has("arrowright")) -
           Number(pressed.has("a") || pressed.has("arrowleft")),
        z: Number(pressed.has("s") || pressed.has("arrowdown")) -
           Number(pressed.has("w") || pressed.has("arrowup")),
        run: pressed.has("shift"),
        interact: pressed.has("e")
      };
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      pressed.clear();
    }
  };
}
