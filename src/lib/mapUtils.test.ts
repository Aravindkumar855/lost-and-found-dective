import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBoundsLiteral,
  computeMapCenter,
  DEFAULT_MAP_CENTER,
  extractCityFromAddress,
  formatApproxZoneCoords,
  isMapsQuotaError,
  isValidCoordinate,
  maskApproxZoneCoordinate,
  roundApproxCoordinate,
} from './mapUtils';

test('isValidCoordinate accepts real coordinates and rejects zero/invalid placeholders', () => {
  assert.equal(isValidCoordinate(47.6556, -122.3078), true);
  assert.equal(isValidCoordinate(28.6139, 77.209), true);
  assert.equal(isValidCoordinate(0, 0), false);
  assert.equal(isValidCoordinate(95, 10), false);
  assert.equal(isValidCoordinate(Number.NaN, -122.3), false);
});

test('computeMapCenter calculates centroid and falls back cleanly when no valid points exist', () => {
  const center = computeMapCenter([
    { lat: 47.6, lng: -122.3 },
    { lat: 47.7, lng: -122.2 },
    { lat: 0, lng: 0 },
  ]);
  assert.equal(center.lat, 47.65);
  assert.equal(center.lng, -122.25);

  const fallback = computeMapCenter([{ lat: 0, lng: 0 }]);
  assert.deepEqual(fallback, DEFAULT_MAP_CENTER);
});

test('computeBoundsLiteral returns padded north/south/east/west bounds', () => {
  const bounds = computeBoundsLiteral([
    { lat: 47.6, lng: -122.35 },
    { lat: 47.7, lng: -122.2 },
  ]);
  assert.ok(bounds);
  assert.ok(bounds.north > 47.7);
  assert.ok(bounds.south < 47.6);
  assert.ok(bounds.east > -122.2);
  assert.ok(bounds.west < -122.35);
  assert.equal(computeBoundsLiteral([]), null);
});

test('extractCityFromAddress prefers locality component and falls back to formattedAddress', () => {
  const cityFromComponents = extractCityFromAddress(
    [
      { longText: 'Downtown', types: ['neighborhood'] },
      { longText: 'Seattle', types: ['locality', 'political'] },
      { longText: 'Washington', types: ['administrative_area_level_1'] },
    ],
    '123 Pine St, Seattle, WA 98101, USA'
  );
  assert.equal(cityFromComponents, 'Seattle');

  const cityFromFormatted = extractCityFromAddress(
    [],
    'Connaught Place, New Delhi, Delhi 110001, India'
  );
  assert.equal(cityFromFormatted, 'New Delhi');
});

test('isMapsQuotaError detects quota signals without false positives on empty results', () => {
  assert.equal(isMapsQuotaError(new Error('RESOURCE_EXHAUSTED: quota exceeded')), true);
  assert.equal(isMapsQuotaError({ status: 429 }), true);
  assert.equal(isMapsQuotaError('OVER_QUERY_LIMIT'), true);
  assert.equal(isMapsQuotaError(new Error('ZERO_RESULTS')), false);
  assert.equal(isMapsQuotaError(new Error('Network offline')), false);
});

test('roundApproxCoordinate rounds cleanly to 4 decimal places', () => {
  assert.equal(roundApproxCoordinate(47.6556789), 47.6557);
  assert.equal(roundApproxCoordinate(-122.307842), -122.3078);
});

test('maskApproxZoneCoordinate and formatApproxZoneCoords mask coordinates to ~2 decimal places (~1.1 km)', () => {
  assert.equal(maskApproxZoneCoordinate(47.6556789), 47.66);
  assert.equal(maskApproxZoneCoordinate(-122.307842), -122.31);
  assert.equal(formatApproxZoneCoords(47.6556789, -122.307842), '47.66, -122.31 (~1.1 km zone)');
  assert.equal(formatApproxZoneCoords(0, 0), 'Approximate neighborhood zone');
});
