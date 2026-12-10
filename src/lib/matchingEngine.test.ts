import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCategorySimilarity,
  computeLocationProximityScore,
  computeMatchScore,
  computeTimeProximityScore,
  detectPotentialDuplicates,
  evaluateFallbackVerification,
  findMatchesForReport,
  generateFallbackVerificationQuestions,
  haversineKm,
  sanitizePublicReport,
  validateItemReportInput,
} from './matchingEngine';
import { createDemoDataset } from './demoSeed';

test('validateItemReportInput accepts valid input and rejects missing required fields', () => {
  const valid = validateItemReportInput({
    itemName: 'Black Laptop Bag',
    category: 'Bags and wallets',
    description: 'Matte black nylon backpack left near Central Library reading room.',
    eventDate: '2026-12-07',
    location: 'Central University Library',
    city: 'Seattle',
    imageUrls: ['https://example.com/a.jpg'],
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const invalid = validateItemReportInput({
    itemName: 'A',
    category: 'InvalidCategory',
    description: 'Short',
    eventDate: 'not-a-date',
    location: '',
    city: '',
    imageUrls: ['1', '2', '3', '4', '5', '6'],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.itemName);
  assert.ok(invalid.errors.category);
  assert.ok(invalid.errors.description);
  assert.ok(invalid.errors.eventDate);
  assert.ok(invalid.errors.location);
  assert.ok(invalid.errors.city);
  assert.ok(invalid.errors.imageUrls);
});

test('category matching returns 1.0 for identical, 0.4 for related, and low for unrelated', () => {
  assert.equal(computeCategorySimilarity('Electronics', 'Electronics'), 1.0);
  assert.equal(computeCategorySimilarity('Electronics', 'Accessories'), 0.4);
  assert.equal(computeCategorySimilarity('Jewelry', 'Documents and IDs'), 0.05);
});

test('haversineKm and location proximity accurately distinguish nearby vs distant zones', () => {
  const sameCampus = haversineKm(47.6555, -122.3078, 47.6557, -122.3075);
  assert.ok(sameCampus < 0.1);

  const crossCity = haversineKm(47.7022, -122.3274, 47.5812, -122.1955);
  assert.ok(crossCity > 14);

  const nearScore = computeLocationProximityScore(
    { location: 'Central Library', city: 'Seattle', approxLat: 47.6555, approxLng: -122.3078 },
    { location: 'Central Library Wing', city: 'Seattle', approxLat: 47.6557, approxLng: -122.3075 }
  );
  const farScore = computeLocationProximityScore(
    { location: 'Northgate Transit Hub', city: 'Seattle', approxLat: 47.7022, approxLng: -122.3274 },
    { location: 'Southside Marina Park', city: 'Bellevue', approxLat: 47.5812, approxLng: -122.1955 }
  );
  assert.ok(nearScore.score > 0.8);
  assert.ok(farScore.score < 0.35);
});

test('date proximity scores same-day events high and distant or reversed dates low', () => {
  const sameDay = computeTimeProximityScore('2026-12-07', '2026-12-07');
  assert.equal(sameDay.score, 1.0);
  assert.equal(sameDay.daysApart, 0);

  const tenDays = computeTimeProximityScore('2026-11-28', '2026-12-08');
  assert.ok(tenDays.score < 0.4);
  assert.equal(tenDays.daysApart, 10);

  const foundWayBeforeLost = computeTimeProximityScore('2026-12-10', '2026-12-01');
  assert.equal(foundWayBeforeLost.score, 0.1);
});

test('Demo Scenarios 1, 2, and 3 produce expected confidence ordering and mismatch reasoning', () => {
  const demo = createDemoDataset();
  const s1 = computeMatchScore(demo.lostItems[0], demo.foundItems[0]);
  const s2 = computeMatchScore(demo.lostItems[1], demo.foundItems[1]);
  const s3 = computeMatchScore(demo.lostItems[2], demo.foundItems[2]);

  assert.ok(s1.confidenceScore >= 75, `Scenario 1 expected >= 75, got ${s1.confidenceScore}`);
  assert.equal(s1.confidenceTier, 'high');

  assert.ok(s2.confidenceScore >= 65, `Scenario 2 expected >= 65, got ${s2.confidenceScore}`);

  assert.ok(
    s3.confidenceScore < s1.confidenceScore && s3.confidenceScore < 65,
    `Scenario 3 mismatch score (${s3.confidenceScore}) should be lower than Scenario 1 (${s1.confidenceScore})`
  );
  assert.match(s3.explanation.toLowerCase(), /distance mismatch|date gap/);
});

test('findMatchesForReport discovers opposite-type candidates sorted by confidence', () => {
  const demo = createDemoDataset();
  const discovered = findMatchesForReport(demo.lostItems[0], demo.foundItems, 25);
  assert.ok(discovered.length >= 1);
  assert.equal(discovered[0].foundReportId, 'found_demo_1');
});

test('duplicate detector flags overlapping same-type reports for admin review', () => {
  const demo = createDemoDataset();
  const dupReport = demo.lostItems.find((r) => r.reportId === 'lost_demo_4_dup')!;
  const originals = demo.lostItems.filter((r) => r.reportId !== 'lost_demo_4_dup');

  const detected = detectPotentialDuplicates(dupReport, originals, 70);
  assert.ok(detected.length >= 1);
  assert.equal(detected[0].existingReportId, 'lost_demo_1');
});

test('ownership verification generates questions and distinguishes verified vs rejected claims', () => {
  const demo = createDemoDataset();
  const foundBottle = demo.foundItems[1];
  const questions = generateFallbackVerificationQuestions(foundBottle, demo.lostItems[1]);
  assert.ok(questions.length >= 3);

  const verifiedRes = evaluateFallbackVerification(
    questions,
    [
      'White geometric three-peak mountain sticker near the base of the blue Hydro Flask bottle',
      'Small round dent underneath the bottom edge and initials M.L. inside the lid rim',
      'Left on the Science Quad courtyard stone bench around 2:15 PM',
    ],
    foundBottle.privateIdentifyingDetails,
    foundBottle
  );
  assert.equal(verifiedRes.verdict, 'verified');
  assert.ok(verifiedRes.score >= 72);

  const rejectedRes = evaluateFallbackVerification(
    questions,
    ['idk', 'none', 'no'],
    foundBottle.privateIdentifyingDetails,
    foundBottle
  );
  assert.equal(rejectedRes.verdict, 'rejected');
});

test('sanitizePublicReport strips withheld verification secrets and storage notes', () => {
  const demo = createDemoDataset();
  const pub = sanitizePublicReport(demo.foundItems[0]);
  assert.equal('privateIdentifyingDetails' in pub, false);
  assert.equal('safeStorageNotes' in pub, false);
  assert.equal(pub.reportId, 'found_demo_1');
});
