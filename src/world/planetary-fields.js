const EARTH_RADIUS_METRES = 6_371_000;
const METRES_PER_KILOMETRE = 1_000;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function indexOf(row, column, columns) {
  return row * columns + column;
}

function wrappedColumn(column, columns) {
  return (column + columns) % columns;
}

function cellAreaSquareMetres(latitudeDegrees, latitudeStep, longitudeStep, radiusMeters) {
  const north = (latitudeDegrees + latitudeStep / 2) * Math.PI / 180;
  const south = (latitudeDegrees - latitudeStep / 2) * Math.PI / 180;
  const longitudeWidth = longitudeStep * Math.PI / 180;
  return radiusMeters * radiusMeters * longitudeWidth * (Math.sin(north) - Math.sin(south));
}

class MinHeap {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  push(item) {
    const items = this.items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (items[parent].height <= item.height) break;
      items[index] = items[parent];
      index = parent;
    }
    items[index] = item;
  }

  pop() {
    const items = this.items;
    if (items.length === 0) return null;
    const root = items[0];
    const tail = items.pop();
    if (items.length > 0) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        if (left >= items.length) break;
        let child = left;
        if (right < items.length && items[right].height < items[left].height) child = right;
        if (items[child].height >= tail.height) break;
        items[index] = items[child];
        index = child;
      }
      items[index] = tail;
    }
    return root;
  }
}

function getNeighbours(row, column, rows, columns) {
  const neighbours = [];
  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
      if (rowOffset === 0 && columnOffset === 0) continue;
      const nextRow = row + rowOffset;
      if (nextRow < 0 || nextRow >= rows) continue;
      const nextColumn = wrappedColumn(column + columnOffset, columns);
      const index = indexOf(nextRow, nextColumn, columns);
      if (!neighbours.includes(index)) neighbours.push(index);
    }
  }
  return neighbours;
}

function latitudeRainfallBase(latitude) {
  const absolute = Math.abs(latitude);
  const tropical = 1_700 * Math.exp(-Math.pow(absolute / 14, 2));
  const subtropical = 360 * Math.exp(-Math.pow((absolute - 27) / 10, 2));
  const temperate = 900 * Math.exp(-Math.pow((absolute - 48) / 17, 2));
  const polar = 260 * smoothstep(62, 88, absolute);
  return Math.max(80, tropical + subtropical + temperate + polar);
}

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function classifyBiome({ temperatureCelsius, rainfallMillimetres, isLand, isLake, riverAreaKm2 }) {
  if (!isLand) return "ocean";
  if (isLake) return "lake";
  if (temperatureCelsius <= -5) return "ice";
  if (temperatureCelsius < 5 && rainfallMillimetres < 650) return "tundra";
  if (rainfallMillimetres < 250) return "desert";
  if (rainfallMillimetres < 500) return temperatureCelsius > 18 ? "dry-shrubland" : "steppe";
  if (temperatureCelsius > 22 && rainfallMillimetres > 1_800) return "tropical-rainforest";
  if (temperatureCelsius > 20 && rainfallMillimetres > 700) return "savanna";
  if (temperatureCelsius < 5 && rainfallMillimetres > 450) return "boreal-forest";
  if (temperatureCelsius >= 5 && temperatureCelsius < 22 && rainfallMillimetres > 1_500) return "temperate-rainforest";
  if (temperatureCelsius >= 5 && temperatureCelsius < 22 && rainfallMillimetres > 650) return "temperate-forest";
  if (riverAreaKm2 > 50_000 && rainfallMillimetres > 900) return "wetland";
  return "grassland";
}

function validateResolution(latitudeStep, longitudeStep) {
  if (!Number.isFinite(latitudeStep) || latitudeStep <= 0 || 180 / latitudeStep % 1 !== 0) {
    throw new RangeError("MID: latitude step must divide 180 degrees evenly.");
  }
  if (!Number.isFinite(longitudeStep) || longitudeStep <= 0 || 360 / longitudeStep % 1 !== 0) {
    throw new RangeError("MID: longitude step must divide 360 degrees evenly.");
  }
}

function buildDrainage(cells, rows, columns, riverThresholdKm2) {
  const count = cells.length;
  const filledHeight = new Float64Array(count);
  const parent = new Int32Array(count);
  const visited = new Uint8Array(count);
  const order = [];
  const heap = new MinHeap();
  parent.fill(-1);

  for (let index = 0; index < count; index += 1) {
    if (!cells[index].isLand) {
      visited[index] = 1;
      filledHeight[index] = cells[index].elevationMeters;
      heap.push({ index, height: filledHeight[index] });
    }
  }

  if (heap.size === 0) {
    throw new Error("MID: drainage generation requires at least one ocean cell.");
  }

  while (heap.size > 0) {
    const current = heap.pop();
    order.push(current.index);
    const row = Math.floor(current.index / columns);
    const column = current.index % columns;

    for (const neighbour of getNeighbours(row, column, rows, columns)) {
      if (visited[neighbour]) continue;
      visited[neighbour] = 1;
      parent[neighbour] = current.index;
      filledHeight[neighbour] = Math.max(cells[neighbour].elevationMeters, current.height + 0.01);
      heap.push({ index: neighbour, height: filledHeight[neighbour] });
    }
  }

  const drainageArea = new Float64Array(count);
  const runoff = new Float64Array(count);
  for (let index = 0; index < count; index += 1) {
    drainageArea[index] = cells[index].areaSquareMetres;
    runoff[index] = cells[index].rainfallMillimetres * cells[index].areaSquareMetres / 1_000;
  }

  for (let orderIndex = order.length - 1; orderIndex >= 0; orderIndex -= 1) {
    const index = order[orderIndex];
    const downstream = parent[index];
    if (downstream >= 0) {
      drainageArea[downstream] += drainageArea[index];
      runoff[downstream] += runoff[index];
    }
  }

  for (let index = 0; index < count; index += 1) {
    const isDepressionLake = cells[index].isLand
      && filledHeight[index] - cells[index].elevationMeters > 10
      && parent[index] >= 0;
    cells[index].filledElevationMeters = filledHeight[index];
    cells[index].drainageAreaKm2 = drainageArea[index] / 1_000_000;
    cells[index].annualRunoffCubicMetres = runoff[index];
    cells[index].isLake = isDepressionLake;
    cells[index].isRiver = cells[index].isLand
      && !isDepressionLake
      && drainageArea[index] / 1_000_000 >= riverThresholdKm2;
  }
}

function buildClimate(cells, rows, columns, latitudeStep) {
  const oceanDistance = new Float64Array(cells.length);
  oceanDistance.fill(Infinity);
  const queue = new Int32Array(cells.length);
  let head = 0;
  let tail = 0;

  for (let index = 0; index < cells.length; index += 1) {
    if (!cells[index].isLand) {
      oceanDistance[index] = 0;
      queue[tail++] = index;
    }
  }

  while (head < tail) {
    const index = queue[head++];
    const row = Math.floor(index / columns);
    const column = index % columns;
    const latitude = cells[index].latitude;
    for (const neighbour of getNeighbours(row, column, rows, columns)) {
      if (oceanDistance[neighbour] !== Infinity) continue;
      const neighbourLatitude = cells[neighbour].latitude;
      const meanLatitude = (latitude + neighbourLatitude) * 0.5 * Math.PI / 180;
      const rowDistance = latitudeStep * Math.PI / 180 * EARTH_RADIUS_METRES;
      const columnDistance = Math.max(1, Math.cos(meanLatitude))
        * cells[index].longitudeStep * Math.PI / 180 * EARTH_RADIUS_METRES;
      const distance = Math.hypot(rowDistance, columnDistance) / METRES_PER_KILOMETRE;
      oceanDistance[neighbour] = oceanDistance[index] + distance;
      queue[tail++] = neighbour;
    }
  }

  for (let index = 0; index < cells.length; index += 1) {
    const cell = cells[index];
    const latitude = Math.abs(cell.latitude);
    const latitudeTemperature = 29 - 0.58 * latitude;
    const elevationCooling = Math.max(0, cell.elevationMeters) * 0.0065;
    const temperatureCelsius = latitudeTemperature - elevationCooling;
    const baseRainfall = latitudeRainfallBase(cell.latitude);
    const oceanMoisture = 0.25 + 0.75 * Math.exp(-oceanDistance[index] / 2_200);
    const orographicFactor = 1 + clamp(cell.elevationMeters / 4_000, 0, 1) * 0.28;
    const rainfallMillimetres = Math.round(clamp(baseRainfall * oceanMoisture * orographicFactor, 20, 5_000));

    cell.temperatureCelsius = Math.round(temperatureCelsius * 10) / 10;
    cell.annualRainfallMillimetres = rainfallMillimetres;
    cell.distanceToOceanKm = Math.round(oceanDistance[index]);
    cell.seasonalTemperatureRangeCelsius = Math.round((2 + 18 * Math.sin(latitude * Math.PI / 180)) * 10) / 10;
  }
}

export function createPlanetaryFields({
  planet,
  latitudeStep = 2,
  longitudeStep = 2,
  riverThresholdKm2 = 50_000
} = {}) {
  if (!planet || typeof planet.sampleSurface !== "function") {
    throw new TypeError("MID: a planet surface sampler is required.");
  }
  validateResolution(latitudeStep, longitudeStep);
  if (!Number.isFinite(riverThresholdKm2) || riverThresholdKm2 <= 0) {
    throw new RangeError("MID: river threshold must be a positive area in square kilometres.");
  }

  const rows = 180 / latitudeStep;
  const columns = 360 / longitudeStep;
  const cells = new Array(rows * columns);
  const radiusMeters = Number.isFinite(planet.radiusMeters) ? planet.radiusMeters : EARTH_RADIUS_METRES;

  for (let row = 0; row < rows; row += 1) {
    const latitude = -90 + latitudeStep * (row + 0.5);
    for (let column = 0; column < columns; column += 1) {
      const longitude = -180 + longitudeStep * (column + 0.5);
      const surface = planet.sampleSurface(latitude, longitude);
      const isLand = Boolean(surface.isLand);
      cells[indexOf(row, column, columns)] = {
        row,
        column,
        latitude,
        longitude,
        latitudeStep,
        longitudeStep,
        isLand,
        elevationMeters: surface.elevationMeters,
        areaSquareMetres: cellAreaSquareMetres(latitude, latitudeStep, longitudeStep, radiusMeters),
        plateId: surface.plateId ?? null,
        isLake: false,
        isRiver: false
      };
    }
  }

  buildClimate(cells, rows, columns, latitudeStep);
  buildDrainage(cells, rows, columns, riverThresholdKm2);

  for (const cell of cells) {
    cell.biome = classifyBiome({
      temperatureCelsius: cell.temperatureCelsius,
      rainfallMillimetres: cell.annualRainfallMillimetres,
      isLand: cell.isLand,
      isLake: cell.isLake,
      riverAreaKm2: cell.drainageAreaKm2
    });
    delete cell.areaSquareMetres;
    delete cell.latitudeStep;
    delete cell.longitudeStep;
  }

  function getCell(latitudeDegrees, longitudeDegrees) {
    if (!Number.isFinite(latitudeDegrees) || latitudeDegrees < -90 || latitudeDegrees > 90) {
      throw new RangeError("MID: latitude must be between -90 and 90 degrees.");
    }
    if (!Number.isFinite(longitudeDegrees)) {
      throw new TypeError("MID: longitude must be finite.");
    }
    const normalizedLongitude = ((longitudeDegrees + 180) % 360 + 360) % 360;
    const row = clamp(Math.floor((latitudeDegrees + 90) / latitudeStep), 0, rows - 1);
    const column = Math.floor(normalizedLongitude / longitudeStep) % columns;
    return cells[indexOf(row, column, columns)];
  }

  return Object.freeze({
    rows,
    columns,
    latitudeStep,
    longitudeStep,
    riverThresholdKm2,
    cells,
    getCell
  });
}
