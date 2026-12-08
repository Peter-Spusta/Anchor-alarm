import type { Coordinates, DistanceUnit, WatchLogEntry } from '../types/anchor';

const EARTH_RADIUS_METERS = 6371008.8;
const METERS_TO_FEET = 3.280839895;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Computes great-circle Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Computes initial true bearing (0-360 deg) from point `from` to point `to`.
 */
export function computeBearingDegrees(from: Coordinates, to: Coordinates): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

/**
 * Computes a destination coordinate offset by `distanceMeters` along `bearingDegrees` (true).
 */
export function offsetCoordinate(
  origin: Coordinates,
  distanceMeters: number,
  bearingDegrees: number
): Coordinates {
  if (distanceMeters === 0) return { ...origin };

  const angularDist = distanceMeters / EARTH_RADIUS_METERS;
  const brng = toRad(bearingDegrees);
  const lat1 = toRad(origin.lat);
  const lng1 = toRad(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDist) +
      Math.cos(lat1) * Math.sin(angularDist) * Math.cos(brng)
  );

  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angularDist) * Math.cos(lat1),
      Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: toDeg(lat2),
    lng: ((toDeg(lng2) + 540) % 360) - 180,
  };
}

/**
 * Returns 16-point compass cardinal label for a true bearing.
 */
export function bearingToCardinal(deg: number): string {
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const idx = Math.round(((deg % 360) / 22.5)) % 16;
  return dirs[idx];
}

export function metersToDisplay(meters: number, unit: DistanceUnit): number {
  return unit === 'ft' ? meters * METERS_TO_FEET : meters;
}

export function displayToMeters(value: number, unit: DistanceUnit): number {
  return unit === 'ft' ? value / METERS_TO_FEET : value;
}

export function formatDistance(
  meters: number,
  unit: DistanceUnit,
  decimals = 1
): { value: string; unitLabel: string } {
  const val = metersToDisplay(meters, unit);
  return {
    value: val >= 100 && decimals > 0 ? val.toFixed(0) : val.toFixed(decimals),
    unitLabel: unit,
  };
}

export function formatSpeedKnots(speedMs: number | null): string {
  if (speedMs === null || Number.isNaN(speedMs) || speedMs < 0.05) {
    return '0.0 kn';
  }
  const knots = speedMs * 1.943844;
  return `${knots.toFixed(1)} kn`;
}

/**
 * Formats decimal degrees to nautical Degrees Decimal Minutes (DDM), e.g. 37°48.42'N
 */
export function formatNauticalCoord(
  value: number,
  axis: 'lat' | 'lng'
): string {
  const hemi =
    axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const min = (abs - deg) * 60;
  const degPad = axis === 'lng' ? String(deg).padStart(3, '0') : String(deg).padStart(2, '0');
  const minStr = min.toFixed(3).padStart(6, '0');
  return `${degPad}°${minStr}'${hemi}`;
}

export function formatElapsedDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function exportLogsToCsv(logs: WatchLogEntry[], unit: DistanceUnit): void {
  const header = ['Timestamp (ISO)', 'Local Time', 'Event', 'Details', `Distance (${unit})`, 'Latitude', 'Longitude'];
  const rows = logs.map((entry) => {
    const dist =
      entry.distanceMeters !== null
        ? metersToDisplay(entry.distanceMeters, unit).toFixed(1)
        : '';
    return [
      new Date(entry.timestamp).toISOString(),
      formatClockTime(entry.timestamp),
      entry.type.toUpperCase(),
      `"${entry.message.replace(/"/g, '""')}"`,
      dist,
      entry.coords ? entry.coords.lat.toFixed(6) : '',
      entry.coords ? entry.coords.lng.toFixed(6) : '',
    ].join(',');
  });

  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kedge-anchor-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
