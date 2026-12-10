const TAU = Math.PI * 2;
const DEFAULT_RADIUS_METRES = 6_371_000;
const STATE_VERSION = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (length < 1e-12) return { x: 1, y: 0, z: 0 };
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

function randomUnitVector(random) {
  const y = random() * 2 - 1;
  const angle = random() * TAU;
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  return { x: radius * Math.cos(angle), y, z: radius * Math.sin(angle) };
}

function makePlate(random, id) {
  const center = randomUnitVector(random);
  const rawDirection = randomUnitVector(random);
  const projection = dot(rawDirection, center);
  const velocity = normalize({
    x: rawDirection.x - center.x * projection,
    y: rawDirection.y - center.y * projection,
    z: rawDirection.z - center.z * projection
  });
  const speed = 0.25 + random() * 0.75;

  return {
    id,
    center,
    velocity: {
      x: velocity.x * speed,
      y: velocity.y * speed,
      z: velocity.z * speed
    },
    crust: random() < 0.39 ? "continental" : "oceanic"
  };
}

function makeWaveSet(random, frequencies, amplitude) {
  return frequencies.flatMap((frequency) => {
    const count = 5;
    return Array.from({ length: count }, () => ({
      direction: randomUnitVector(random),
      frequency,
      phase: random() * TAU,
      amplitude: amplitude / count
    }));
  });
}

function sphericalNoise(point, waves) {
  let value = 0;
  for (const wave of waves) {
    value += Math.sin(dot(point, wave.direction) * wave.frequency + wave.phase) * wave.amplitude;
  }
  return value;
}

function angularDistanceFromDot(dotProduct) {
  return Math.acos(clamp(dotProduct, -1, 1));
}

function validateState(state) {
  if (!state || state.version !== STATE_VERSION) {
    throw new TypeError("MID: unsupported or missing planetary generation state.");
  }
  if (!Number.isFinite(state.radiusMeters) || state.radiusMeters <= 0) {
    throw new TypeError("MID: planetary radius must be a positive finite number.");
  }
  if (!Array.isArray(state.plates) || state.plates.length < 4) {
    throw new TypeError("MID: planetary state must contain at least four tectonic plates.");
  }
  if (!Array.isArray(state.continentalWaves) || !Array.isArray(state.terrainWaves)) {
    throw new TypeError("MID: planetary state is missing its terrain fields.");
  }
}

export function latLonToUnitVector(latitudeDegrees, longitudeDegrees) {
  if (!Number.isFinite(latitudeDegrees) || latitudeDegrees < -90 || latitudeDegrees > 90) {
    throw new RangeError("MID: latitude must be between -90 and 90 degrees.");
  }
  if (!Number.isFinite(longitudeDegrees)) {
    throw new TypeError("MID: longitude must be a finite number.");
  }

  const latitude = latitudeDegrees * Math.PI / 180;
  const longitude = longitudeDegrees * Math.PI / 180;
  const latitudeRadius = Math.cos(latitude);

  return {
    x: latitudeRadius * Math.cos(longitude),
    y: Math.sin(latitude),
    z: latitudeRadius * Math.sin(longitude)
  };
}

export function unitVectorToLatLon(vector) {
  if (!vector || ![vector.x, vector.y, vector.z].every(Number.isFinite)) {
    throw new TypeError("MID: a finite 3D direction is required.");
  }

  const direction = normalize(vector);
  return {
    latitude: Math.asin(clamp(direction.y, -1, 1)) * 180 / Math.PI,
    longitude: Math.atan2(direction.z, direction.x) * 180 / Math.PI
  };
}

export function createPlanetGenerator({
  state = null,
  random = Math.random,
  plateCount = 22,
  radiusMeters = DEFAULT_RADIUS_METRES
} = {}) {
  let generationState = state;

  if (generationState) {
    validateState(generationState);
  } else {
    if (typeof random !== "function") {
      throw new TypeError("MID: random must be a function.");
    }
    if (!Number.isInteger(plateCount) || plateCount < 4 || plateCount > 128) {
      throw new RangeError("MID: plate count must be an integer from 4 to 128.");
    }
    if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) {
      throw new RangeError("MID: planetary radius must be a positive finite number.");
    }

    generationState = {
      version: STATE_VERSION,
      radiusMeters,
      plates: Array.from({ length: plateCount }, (_, index) => makePlate(random, index)),
      continentalWaves: makeWaveSet(random, [2.5, 4.5, 7], 0.2),
      terrainWaves: makeWaveSet(random, [9, 17, 31, 53], 1)
    };
  }

  const plates = generationState.plates;
  const continentalWaves = generationState.continentalWaves;
  const terrainWaves = generationState.terrainWaves;

  function sampleSurface(latitudeDegrees, longitudeDegrees) {
    const point = latLonToUnitVector(latitudeDegrees, longitudeDegrees);
    let nearest = null;
    let second = null;

    for (const plate of plates) {
      const alignment = dot(point, plate.center);
      if (!nearest || alignment > nearest.alignment) {
        second = nearest;
        nearest = { plate, alignment };
      } else if (!second || alignment > second.alignment) {
        second = { plate, alignment };
      }
    }

    const nearestDistance = angularDistanceFromDot(nearest.alignment);
    const secondDistance = angularDistanceFromDot(second.alignment);
    const boundaryGap = Math.max(0, secondDistance - nearestDistance);
    const boundaryStrength = 1 - smoothstep(0, 0.045, boundaryGap);
    const continentalNoise = sphericalNoise(point, continentalWaves);
    const terrainNoise = sphericalNoise(point, terrainWaves);

    const nearestContinental = nearest.plate.crust === "continental";
    const secondContinental = second.plate.crust === "continental";
    let continentalness = nearestContinental ? 1 : -1;

    if (nearestContinental !== secondContinental) {
      const nearestValue = nearestContinental ? 1 : -1;
      const neighbourValue = secondContinental ? 1 : -1;
      const nearestWeight = 0.5 + 0.5 * smoothstep(0, 0.035, boundaryGap);
      continentalness = neighbourValue + (nearestValue - neighbourValue) * nearestWeight;
    }
    continentalness += continentalNoise;

    const boundaryDirection = normalize({
      x: second.plate.center.x - point.x * dot(second.plate.center, point),
      y: second.plate.center.y - point.y * dot(second.plate.center, point),
      z: second.plate.center.z - point.z * dot(second.plate.center, point)
    });
    const relativeVelocity = {
      x: second.plate.velocity.x - nearest.plate.velocity.x,
      y: second.plate.velocity.y - nearest.plate.velocity.y,
      z: second.plate.velocity.z - nearest.plate.velocity.z
    };
    const convergence = clamp(-dot(relativeVelocity, boundaryDirection), -1, 1);
    const isLand = continentalness > 0;
    let boundaryMotion = "transform";
    if (convergence > 0.18) boundaryMotion = "convergent";
    else if (convergence < -0.18) boundaryMotion = "divergent";

    let elevationMeters;
    if (isLand) {
      elevationMeters = 350 + continentalness * 500 + terrainNoise * 950;
    } else {
      elevationMeters = -3_800 + terrainNoise * 650;
    }

    if (boundaryMotion === "convergent") {
      const convergenceStrength = Math.max(0, convergence) * boundaryStrength;
      if (nearestContinental && secondContinental) {
        elevationMeters += 3_200 * convergenceStrength;
      } else if (nearestContinental || secondContinental) {
        elevationMeters += 1_700 * convergenceStrength;
      } else {
        elevationMeters -= 650 * convergenceStrength;
      }
    } else if (boundaryMotion === "divergent") {
      const divergenceStrength = Math.max(0, -convergence) * boundaryStrength;
      elevationMeters += (isLand ? -650 : 1_100) * divergenceStrength;
    }

    elevationMeters = Math.round(elevationMeters);
    const surfaceRadiusMeters = generationState.radiusMeters + elevationMeters;

    return {
      latitude: latitudeDegrees,
      longitude: ((longitudeDegrees + 180) % 360 + 360) % 360 - 180,
      isLand,
      crustType: nearest.plate.crust,
      elevationMeters,
      surfaceRadiusMeters,
      surfacePosition: {
        x: point.x * surfaceRadiusMeters,
        y: point.y * surfaceRadiusMeters,
        z: point.z * surfaceRadiusMeters
      },
      plateId: nearest.plate.id,
      neighbouringPlateId: second.plate.id,
      boundaryStrength,
      boundaryMotion
    };
  }

  return Object.freeze({
    radiusMeters: generationState.radiusMeters,
    plateCount: plates.length,
    sampleSurface,
    exportState() {
      return JSON.parse(JSON.stringify(generationState));
    }
  });
}
