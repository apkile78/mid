import { latLonToUnitVector, unitVectorToLatLon } from "./planet.js";
const DEG = Math.PI / 180;
function validatePosition(position) {
  if (!position || !Number.isFinite(position.latitude) || position.latitude < -90 || position.latitude > 90 || !Number.isFinite(position.longitude)) throw new TypeError("MID: a valid planetary latitude and longitude are required.");
}
function basis(latitudeDegrees, longitudeDegrees) {
  const latitude = latitudeDegrees * DEG, longitude = longitudeDegrees * DEG;
  return { east: { x: -Math.sin(longitude), y: 0, z: Math.cos(longitude) }, north: { x: -Math.sin(latitude) * Math.cos(longitude), y: Math.cos(latitude), z: -Math.sin(latitude) * Math.sin(longitude) } };
}
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function wrapLongitude(longitude) { return ((longitude + 180) % 360 + 360) % 360 - 180; }
export function moveOnPlanet(position, eastMeters, northMeters, radiusMeters = 6_371_000) {
  validatePosition(position);
  if (![eastMeters, northMeters, radiusMeters].every(Number.isFinite) || radiusMeters <= 0) throw new TypeError("MID: planetary movement requires finite offsets and a positive radius.");
  const distance = Math.hypot(eastMeters, northMeters);
  if (distance === 0) return { latitude: position.latitude, longitude: wrapLongitude(position.longitude) };
  const origin = latLonToUnitVector(position.latitude, position.longitude), frame = basis(position.latitude, position.longitude);
  const direction = { x: (frame.east.x * eastMeters + frame.north.x * northMeters) / distance, y: (frame.east.y * eastMeters + frame.north.y * northMeters) / distance, z: (frame.east.z * eastMeters + frame.north.z * northMeters) / distance };
  const angle = distance / radiusMeters, cosine = Math.cos(angle), sine = Math.sin(angle);
  const destination = { x: origin.x * cosine + direction.x * sine, y: origin.y * cosine + direction.y * sine, z: origin.z * cosine + direction.z * sine };
  const result = unitVectorToLatLon(destination);
  return { latitude: result.latitude, longitude: wrapLongitude(result.longitude) };
}
export function projectToTangentPlane(origin, point, radiusMeters = 6_371_000) {
  validatePosition(origin); validatePosition(point);
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) throw new RangeError("MID: tangent-plane projection requires a positive radius.");
  const from = latLonToUnitVector(origin.latitude, origin.longitude), to = latLonToUnitVector(point.latitude, point.longitude);
  const cosine = Math.max(-1, Math.min(1, dot(from, to))), angle = Math.acos(cosine);
  if (angle < 1e-12) return { x: 0, z: 0 };
  const sine = Math.sin(angle);
  if (Math.abs(sine) < 1e-10) throw new RangeError("MID: tangent-plane projection is undefined near the antipode.");
  const scale = radiusMeters * angle / sine, frame = basis(origin.latitude, origin.longitude);
  return { x: dot(to, frame.east) * scale, z: -dot(to, frame.north) * scale };
}
