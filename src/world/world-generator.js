import { createPlanetGenerator, latLonToUnitVector } from "./planet.js";

export const EARTH_RADIUS_METERS = 6_371_000;
export const DEFAULT_WORLD_SEED = "mid-world-default-v1";
const TAU = Math.PI * 2;
const STATE_VERSION = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wrapRadians(value) {
  return ((value + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

function seedHash(seed) {
  const text = String(seed);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function createSeededRandom(seed) {
  let state = seedHash(seed);
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

function latticeNoise(x, y, z, seed) {
  let hash = seed >>> 0;
  hash = Math.imul(hash ^ Math.imul(x | 0, 0x9E3779B1), 0x85EBCA6B);
  hash = Math.imul(hash ^ Math.imul(y | 0, 0xC2B2AE35), 0x27D4EB2F);
  hash = Math.imul(hash ^ Math.imul(z | 0, 0x165667B1), 0x9E3779B1);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0x7FFFFFFF - 1;
}

function fade(value) {
  return value * value * (3 - 2 * value);
}

function mix(a, b, amount) {
  return a + (b - a) * amount;
}

function valueNoise3(x, y, z, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const tz = fade(z - z0);

  const c000 = latticeNoise(x0, y0, z0, seed);
  const c100 = latticeNoise(x0 + 1, y0, z0, seed);
  const c010 = latticeNoise(x0, y0 + 1, z0, seed);
  const c110 = latticeNoise(x0 + 1, y0 + 1, z0, seed);
  const c001 = latticeNoise(x0, y0, z0 + 1, seed);
  const c101 = latticeNoise(x0 + 1, y0, z0 + 1, seed);
  const c011 = latticeNoise(x0, y0 + 1, z0 + 1, seed);
  const c111 = latticeNoise(x0 + 1, y0 + 1, z0 + 1, seed);

  const lower = mix(
    mix(c000, c100, tx),
    mix(c010, c110, tx),
    ty
  );
  const upper = mix(
    mix(c001, c101, tx),
    mix(c011, c111, tx),
    ty
  );
  return mix(lower, upper, tz);
}

function terrainRelief(position, seed) {
  const octaves = [
    [1024, 15],
    [256, 8],
    [64, 3.5],
    [16, 1.2]
  ];
  let relief = 0;
  for (let index = 0; index < octaves.length; index += 1) {
    const [scale, amplitude] = octaves[index];
    relief += valueNoise3(
      position.x / scale,
      position.y / scale,
      position.z / scale,
      (seed + Math.imul(index + 1, 0x45D9F3B)) >>> 0
    ) * amplitude;
  }
  return relief;
}

function validateLatitude(latitude) {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError("MID: latitude must be between -90 and 90 degrees.");
  }
}

function validateLongitude(longitude) {
  if (!Number.isFinite(longitude)) {
    throw new TypeError("MID: longitude must be a finite number.");
  }
}

function validateResolution(resolution) {
  if (!Number.isInteger(resolution) || resolution < 1 || resolution > 128) {
    throw new RangeError("MID: chunk resolution must be an integer from 1 to 128.");
  }
}

function makeGridIndices(resolution, reverseWinding = false) {
  const indices = new Uint16Array(resolution * resolution * 6);
  let offset = 0;
  const stride = resolution + 1;

  for (let row = 0; row < resolution; row += 1) {
    for (let column = 0; column < resolution; column += 1) {
      const a = row * stride + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;

      if (reverseWinding) {
        indices[offset++] = a;
        indices[offset++] = c;
        indices[offset++] = b;
        indices[offset++] = b;
        indices[offset++] = c;
        indices[offset++] = d;
      } else {
        indices[offset++] = a;
        indices[offset++] = b;
        indices[offset++] = c;
        indices[offset++] = b;
        indices[offset++] = d;
        indices[offset++] = c;
      }
    }
  }
  return indices;
}

export function createWorldGenerator({
  seed = DEFAULT_WORLD_SEED,
  state = null,
  chunkSize = 64,
  plateCount = 22
} = {}) {
  if (!Number.isInteger(chunkSize) || chunkSize < 16 || chunkSize > 1024) {
    throw new RangeError("MID: chunk size must be an integer from 16 to 1024 metres.");
  }

  let worldSeed = String(seed);
  let activeChunkSize = chunkSize;
  let planet;

  if (state) {
    if (state.version !== STATE_VERSION || !state.planetState) {
      throw new TypeError("MID: unsupported or incomplete world-generation state.");
    }
    worldSeed = String(state.seed);
    activeChunkSize = state.chunkSize;
    if (!Number.isInteger(activeChunkSize) || activeChunkSize < 16 || activeChunkSize > 1024) {
      throw new TypeError("MID: saved world state has an invalid chunk size.");
    }
    planet = createPlanetGenerator({ state: state.planetState });
  } else {
    planet = createPlanetGenerator({
      random: createSeededRandom(worldSeed),
      plateCount,
      radiusMeters: EARTH_RADIUS_METERS
    });
  }

  const numericSeed = seedHash(worldSeed);
  const radiusMeters = planet.radiusMeters;
  const latitudeRows = Math.ceil(Math.PI * radiusMeters / activeChunkSize);
  const latitudeStepRadians = Math.PI / latitudeRows;

  function sampleSurface(latitudeDegrees, longitudeDegrees) {
    validateLatitude(latitudeDegrees);
    validateLongitude(longitudeDegrees);

    const base = planet.sampleSurface(latitudeDegrees, longitudeDegrees);
    const relief = terrainRelief(base.surfacePosition, numericSeed);
    const elevationMeters = base.isLand
      ? Math.max(1, Math.round(base.elevationMeters + relief))
      : Math.min(-1, Math.round(base.elevationMeters + relief));
    const surfaceRadiusMeters = radiusMeters + elevationMeters;
    const direction = latLonToUnitVector(latitudeDegrees, longitudeDegrees);

    return {
      ...base,
      longitude: ((longitudeDegrees + 180) % 360 + 360) % 360 - 180,
      elevationMeters,
      surfaceRadiusMeters,
      localReliefMeters: relief,
      surfacePosition: {
        x: direction.x * surfaceRadiusMeters,
        y: direction.y * surfaceRadiusMeters,
        z: direction.z * surfaceRadiusMeters
      }
    };
  }

  function longitudeCellCount(row) {
    if (!Number.isInteger(row) || row < 0 || row >= latitudeRows) {
      throw new RangeError("MID: latitude chunk row is outside the planet.");
    }
    const centerLatitude = -Math.PI / 2 + (row + 0.5) * latitudeStepRadians;
    return Math.max(1, Math.round(TAU * radiusMeters * Math.max(0, Math.cos(centerLatitude)) / activeChunkSize));
  }

  function getChunkAddress(latitudeDegrees, longitudeDegrees) {
    validateLatitude(latitudeDegrees);
    validateLongitude(longitudeDegrees);

    const latitudeRadians = latitudeDegrees * Math.PI / 180;
    const row = clamp(
      Math.floor((latitudeRadians + Math.PI / 2) / latitudeStepRadians),
      0,
      latitudeRows - 1
    );
    const columns = longitudeCellCount(row);
    const longitudeRadians = wrapRadians(longitudeDegrees * Math.PI / 180);
    const column = Math.min(
      columns - 1,
      Math.floor(((longitudeRadians + Math.PI) / TAU) * columns)
    );

    return { row, column };
  }

  function getChunkBounds(rowOrAddress, columnValue) {
    const row = typeof rowOrAddress === "object" ? rowOrAddress.row : rowOrAddress;
    const requestedColumn = typeof rowOrAddress === "object" ? rowOrAddress.column : columnValue;
    if (!Number.isInteger(row) || row < 0 || row >= latitudeRows || !Number.isInteger(requestedColumn)) {
      throw new RangeError("MID: a valid planetary chunk row and column are required.");
    }

    const columns = longitudeCellCount(row);
    const column = ((requestedColumn % columns) + columns) % columns;
    const latitudeMinRadians = -Math.PI / 2 + row * latitudeStepRadians;
    const latitudeMaxRadians = Math.min(Math.PI / 2, latitudeMinRadians + latitudeStepRadians);
    const latitudeCenterRadians = (latitudeMinRadians + latitudeMaxRadians) / 2;
    const longitudeMinRadians = -Math.PI + (column / columns) * TAU;
    const longitudeMaxRadians = -Math.PI + ((column + 1) / columns) * TAU;

    return {
      row,
      column,
      longitudeCells: columns,
      latitudeMin: latitudeMinRadians * 180 / Math.PI,
      latitudeMax: latitudeMaxRadians * 180 / Math.PI,
      longitudeMin: longitudeMinRadians * 180 / Math.PI,
      longitudeMax: longitudeMaxRadians * 180 / Math.PI,
      centerLatitude: latitudeCenterRadians * 180 / Math.PI,
      centerLongitude: ((longitudeMinRadians + longitudeMaxRadians) / 2) * 180 / Math.PI,
      widthMeters: TAU * radiusMeters * Math.max(0, Math.cos(latitudeCenterRadians)) / columns,
      depthMeters: radiusMeters * (latitudeMaxRadians - latitudeMinRadians)
    };
  }

  function generateChunk(addressOrLatitude, longitudeOrOptions, maybeOptions = {}) {
    let address;
    let options;
    if (typeof addressOrLatitude === "object") {
      address = addressOrLatitude;
      options = longitudeOrOptions || {};
    } else {
      address = getChunkAddress(addressOrLatitude, longitudeOrOptions);
      options = maybeOptions;
    }

    const resolution = options.resolution ?? 8;
    validateResolution(resolution);
    const bounds = getChunkBounds(address);
    const center = sampleSurface(bounds.centerLatitude, bounds.centerLongitude);
    const vertexCount = (resolution + 1) * (resolution + 1);
    const positions = new Float32Array(vertexCount * 3);
    const elevations = new Float32Array(vertexCount);
    const landMask = new Uint8Array(vertexCount);
    const plateIds = new Uint8Array(vertexCount);
    const latitudeSpan = bounds.latitudeMax - bounds.latitudeMin;
    const longitudeSpan = bounds.longitudeMax - bounds.longitudeMin;
    let vertex = 0;

    for (let row = 0; row <= resolution; row += 1) {
      const latitude = bounds.latitudeMin + latitudeSpan * row / resolution;
      for (let column = 0; column <= resolution; column += 1) {
        const longitude = bounds.longitudeMin + longitudeSpan * column / resolution;
        const sample = sampleSurface(latitude, longitude);
        const localX = wrapRadians((longitude - bounds.centerLongitude) * Math.PI / 180) *
          radiusMeters * Math.cos(bounds.centerLatitude * Math.PI / 180);
        const localZ = -(latitude - bounds.centerLatitude) * Math.PI / 180 * radiusMeters;

        positions[vertex * 3] = localX;
        positions[vertex * 3 + 1] = sample.elevationMeters - center.elevationMeters;
        positions[vertex * 3 + 2] = localZ;
        elevations[vertex] = sample.elevationMeters;
        landMask[vertex] = sample.isLand ? 1 : 0;
        plateIds[vertex] = sample.plateId;
        vertex += 1;
      }
    }

    return {
      key: `${bounds.row}:${bounds.column}`,
      address: { row: bounds.row, column: bounds.column },
      bounds,
      resolution,
      positions,
      elevations,
      landMask,
      plateIds,
      indices: makeGridIndices(resolution),
      centerElevationMeters: center.elevationMeters,
      vertexCount
    };
  }

  function sampleLocalSurface(originLatitude, originLongitude, eastMeters, northMeters) {
    validateLatitude(originLatitude);
    validateLongitude(originLongitude);
    if (![eastMeters, northMeters].every(Number.isFinite)) {
      throw new TypeError("MID: local surface offsets must be finite numbers.");
    }

    const originLatitudeRadians = originLatitude * Math.PI / 180;
    const latitude = clamp(
      originLatitudeRadians + northMeters / radiusMeters,
      -Math.PI / 2,
      Math.PI / 2
    );
    const longitude = originLongitude * Math.PI / 180 +
      eastMeters / (radiusMeters * Math.max(1e-6, Math.cos(originLatitudeRadians)));

    return sampleSurface(latitude * 180 / Math.PI, longitude * 180 / Math.PI);
  }

  function generateLocalPatch({
    latitude,
    longitude,
    widthMeters = 256,
    depthMeters = widthMeters,
    resolution = 96
  }) {
    validateLatitude(latitude);
    validateLongitude(longitude);
    validateResolution(resolution);
    if (![widthMeters, depthMeters].every(value => Number.isFinite(value) && value > 0)) {
      throw new RangeError("MID: local patch dimensions must be positive finite numbers.");
    }

    const center = sampleSurface(latitude, longitude);
    const vertexCount = (resolution + 1) * (resolution + 1);
    const positions = new Float32Array(vertexCount * 3);
    const elevations = new Float32Array(vertexCount);
    const landMask = new Uint8Array(vertexCount);
    let vertex = 0;

    for (let row = 0; row <= resolution; row += 1) {
      const z = -depthMeters / 2 + depthMeters * row / resolution;
      for (let column = 0; column <= resolution; column += 1) {
        const x = -widthMeters / 2 + widthMeters * column / resolution;
        const sample = sampleLocalSurface(latitude, longitude, x, -z);

        positions[vertex * 3] = x;
        positions[vertex * 3 + 1] = sample.elevationMeters - center.elevationMeters;
        positions[vertex * 3 + 2] = z;
        elevations[vertex] = sample.elevationMeters;
        landMask[vertex] = sample.isLand ? 1 : 0;
        vertex += 1;
      }
    }

    return {
      positions,
      elevations,
      landMask,
      indices: makeGridIndices(resolution, true),
      resolution,
      vertexCount,
      widthMeters,
      depthMeters,
      centerElevationMeters: center.elevationMeters,
      centerIsLand: center.isLand
    };
  }

  function findLandLocation({ maxLatitude = 70, latitudeStep = 5, longitudeStep = 5 } = {}) {
    if (![maxLatitude, latitudeStep, longitudeStep].every(Number.isFinite) ||
        maxLatitude < 0 || maxLatitude > 90 || latitudeStep <= 0 || longitudeStep <= 0) {
      throw new RangeError("MID: invalid land-search bounds.");
    }

    for (let latitudeMagnitude = 0; latitudeMagnitude <= maxLatitude; latitudeMagnitude += latitudeStep) {
      const latitudes = latitudeMagnitude === 0
        ? [0]
        : [latitudeMagnitude, -latitudeMagnitude];
      for (const candidateLatitude of latitudes) {
        for (let longitude = -180; longitude < 180; longitude += longitudeStep) {
          const sample = sampleSurface(candidateLatitude, longitude);
          if (sample.isLand) {
            return {
              latitude: candidateLatitude,
              longitude,
              elevationMeters: sample.elevationMeters
            };
          }
        }
      }
    }
    return null;
  }

  return Object.freeze({
    seed: worldSeed,
    radiusMeters,
    chunkSize: activeChunkSize,
    latitudeRows,
    sampleSurface,
    sampleLocalSurface,
    getChunkAddress,
    getChunkBounds,
    generateChunk,
    generateLocalPatch,
    findLandLocation,
    exportState() {
      return {
        version: STATE_VERSION,
        seed: worldSeed,
        chunkSize: activeChunkSize,
        planetState: planet.exportState()
      };
    }
  });
}
