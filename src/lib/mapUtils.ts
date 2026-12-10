export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface BoundsLiteral {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SimpleAddressComponent {
  longText?: string | null;
  shortText?: string | null;
  types?: string[];
}

export const DEFAULT_MAP_CENTER: LatLngPoint = {
  lat: 47.6556,
  lng: -122.3078,
};

/** Validates real geographic coordinates and rejects (0, 0) placeholders or out-of-range values. */
export function isValidCoordinate(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

/** Computes the arithmetic center of valid coordinates, falling back cleanly when empty. */
export function computeMapCenter(
  points: LatLngPoint[],
  fallback: LatLngPoint = DEFAULT_MAP_CENTER
): LatLngPoint {
  const valid = points.filter((p) => isValidCoordinate(p.lat, p.lng));
  if (valid.length === 0) return fallback;
  const sum = valid.reduce(
    (acc, pt) => ({ lat: acc.lat + pt.lat, lng: acc.lng + pt.lng }),
    { lat: 0, lng: 0 }
  );
  return {
    lat: Number((sum.lat / valid.length).toFixed(6)),
    lng: Number((sum.lng / valid.length).toFixed(6)),
  };
}

/** Computes padded bounding box coordinates for fitting multiple map pins cleanly. */
export function computeBoundsLiteral(points: LatLngPoint[]): BoundsLiteral | null {
  const valid = points.filter((p) => isValidCoordinate(p.lat, p.lng));
  if (valid.length === 0) return null;

  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;

  for (const pt of valid) {
    if (pt.lat > north) north = pt.lat;
    if (pt.lat < south) south = pt.lat;
    if (pt.lng > east) east = pt.lng;
    if (pt.lng < west) west = pt.lng;
  }

  const latPad = Math.max(0.006, (north - south) * 0.14);
  const lngPad = Math.max(0.006, (east - west) * 0.14);

  return {
    north: Math.min(85, north + latPad),
    south: Math.max(-85, south - latPad),
    east: Math.min(180, east + lngPad),
    west: Math.max(-180, west - lngPad),
  };
}

/** Extracts the city/locality name from Google Places addressComponents or a formatted address string. */
export function extractCityFromAddress(
  components?: SimpleAddressComponent[] | null,
  formattedAddress?: string | null
): string {
  if (Array.isArray(components) && components.length > 0) {
    const preferredOrder = [
      'locality',
      'postal_town',
      'sublocality_level_1',
      'administrative_area_level_2',
      'administrative_area_level_1',
    ];
    for (const targetType of preferredOrder) {
      const match = components.find((c) => c.types?.includes(targetType));
      const text = match?.longText || match?.shortText;
      if (text && text.trim()) return text.trim();
    }
  }

  if (formattedAddress && formattedAddress.trim()) {
    const parts = formattedAddress
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 3) {
      return parts[parts.length - 3];
    }
    if (parts.length === 2) {
      return parts[0];
    }
    return parts[0] || '';
  }

  return '';
}

/** Detects genuine Google Maps Platform quota exhaustion errors without false positives on empty results. */
export function isMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
        ? JSON.stringify(err)
        : String(err);
  const normalized = raw.toUpperCase();
  return (
    normalized.includes('OVERQUOTAMAPERROR') ||
    normalized.includes('QUOTAEXCEEDEDERROR') ||
    normalized.includes('RESOURCE_EXHAUSTED') ||
    normalized.includes('OVER_QUERY_LIMIT') ||
    /\b429\b/.test(normalized)
  );
}

/** Rounds coordinates to 4 decimal places (~11m) for internal server-side matching precision. */
export function roundApproxCoordinate(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** Rounds publicly displayed coordinates to 2 decimal places (~1.1 km zone) for location privacy. */
export function maskApproxZoneCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Formats public approximate coordinates to ~2 decimal places (~1.1 km zone) without revealing exact pins. */
export function formatApproxZoneCoords(lat: number, lng: number): string {
  if (!isValidCoordinate(lat, lng)) {
    return 'Approximate neighborhood zone';
  }
  const maskedLat = maskApproxZoneCoordinate(lat).toFixed(2);
  const maskedLng = maskApproxZoneCoordinate(lng).toFixed(2);
  return `${maskedLat}, ${maskedLng} (~1.1 km zone)`;
}
