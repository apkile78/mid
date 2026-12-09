
const player = {
    x: 0,
    y: 0,
    speed: 3,
    stamina: 100,
    health: 100
};

const keys = {};

let worldTime = 8 * 60;
let lastUpdate = performance.now();

const playerElement = document.getElementById("player");
const worldElement = document.getElementById("world");

window.addEventListener("keydown", event => {
    keys[event.key.toLowerCase()] = true;

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) {
        event.preventDefault();
    }
});

window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
});

function update(delta) {
    let dx = 0;
    let dy = 0;

    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;

    const moving = dx !== 0 || dy !== 0;
    const running = keys["shift"] && player.stamina > 0 && moving;

    let speed = player.speed;

    if (running) {
        speed *= 1.8;
        player.stamina = Math.max(0, player.stamina - 20 * delta);
    } else {
        player.stamina = Math.min(100, player.stamina + 10 * delta);
    }

    if (moving) {
        const length = Math.sqrt(dx * dx + dy * dy);
        dx /= length;
        dy /= length;

        player.x += dx * speed * delta * 60;
        player.y += dy * speed * delta * 60;

        worldTime += delta * 5;
    }

    playerElement.style.left =
        `calc(50% + ${player.x}px)`;

    playerElement.style.top =
        `calc(50% + ${player.y}px)`;

    document.getElementById("stamina").textContent =
        Math.floor(player.stamina);

    document.getElementById("health").textContent =
        player.health;
}

function updateClock() {
    const totalMinutes = Math.floor(worldTime);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;

    document.getElementById("time").textContent =
        String(hours).padStart(2, "0") + ":" +
        String(minutes).padStart(2, "0");

    document.getElementById("day").textContent =
        Math.floor(worldTime / 1440) + 1;
}

function gameLoop(now) {
    const delta = Math.min((now - lastUpdate) / 1000, 0.05);
    lastUpdate = now;

    update(delta);
    updateClock();

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
