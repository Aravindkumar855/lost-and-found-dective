import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssistantActions,
  buildFallbackRetracePlan,
  buildForensicDiff,
  buildPrintablePosterSvgString,
  buildQrMatrix,
  buildSmartTagSvgString,
  generateHandoffPin,
  generateSmartTagCode,
  searchCatalogForAssistant,
  verifyHandoffPinInput,
} from './detectiveExtras';
import type { ItemReport } from '../types/findit';

function makeReport(overrides: Partial<ItemReport>): ItemReport {
  return {
    reportId: 'LOST-1001',
    reportType: 'lost',
    userId: 'demo_user_maya',
    reporterName: 'Maya Lin',
    itemName: 'Navy Laptop Backpack',
    category: 'Bags and wallets',
    description: 'Water-resistant navy backpack with padded laptop compartment.',
    eventDate: '2026-03-10',
    eventTime: '14:30',
    location: 'Main Library Atrium',
    city: 'Seattle',
    approxLat: 47.6553,
    approxLng: -122.3035,
    imageUrls: [],
    brand: 'Bellroy',
    color: 'Navy Blue',
    distinguishingFeatures: 'Scuffed bottom corner and stitched orange pull tab.',
    privateIdentifyingDetails: 'SECRET-SERIAL-998877',
    contactPreference: 'in_app',
    status: 'ai_analysis_in_progress',
    visibility: 'public',
    createdAt: '2026-03-10T15:00:00.000Z',
    updatedAt: '2026-03-10T15:00:00.000Z',
    ...overrides,
  };
}

test('generateSmartTagCode produces FND-XXXXX codes and is deterministic when seeded', () => {
  const a = generateSmartTagCode('seed-laptop-01');
  const b = generateSmartTagCode('seed-laptop-01');
  const c = generateSmartTagCode('seed-laptop-02');
  assert.match(a, /^FND-[A-Z2-9]{5}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('buildQrMatrix returns a 21x21 grid with standard 3-corner finder patterns', () => {
  const grid = buildQrMatrix('findit://tag/FND-8M2K4');
  assert.equal(grid.length, 21);
  assert.ok(grid.every((row) => row.length === 21));
  // Top-left, top-right, bottom-left finder centers must be filled
  assert.equal(grid[3][3], true);
  assert.equal(grid[3][17], true);
  assert.equal(grid[17][3], true);
});

test('buildSmartTagSvgString and buildPrintablePosterSvgString escape XML and never leak private details', () => {
  const tagSvg = buildSmartTagSvgString({
    tagCode: 'FND-8M2K4',
    itemName: 'MacBook <Pro> & Case',
    ownerAlias: 'Maya "M" Lin',
    rewardNote: 'Coffee & thanks',
  });
  assert.ok(tagSvg.startsWith('<?xml version="1.0"'));
  assert.ok(tagSvg.includes('MacBook &lt;Pro&gt; &amp; Case'));
  assert.ok(!tagSvg.includes('<Pro>'));

  const lost = makeReport({ itemName: 'Camera <Body> & Lens' });
  const posterSvg = buildPrintablePosterSvgString(lost, 'INV-9001A');
  assert.ok(posterSvg.includes('LOST ITEM NOTICE'));
  assert.ok(posterSvg.includes('Camera &lt;Body&gt; &amp; Lens'));
  assert.ok(posterSvg.includes('INV-9001A'));
  assert.ok(!posterSvg.includes('SECRET-SERIAL-998877'), 'Poster must never leak privateIdentifyingDetails');
});

test('generateHandoffPin and verifyHandoffPinInput validate formatted and unformatted 6-digit PINs', () => {
  const pin = generateHandoffPin('rec_demo_1', 'REC-2026-0412');
  assert.match(pin, /^\d{3}-\d{3}$/);
  assert.equal(verifyHandoffPinInput(pin, pin), true);
  assert.equal(verifyHandoffPinInput(pin, pin.replace('-', '')), true);
  assert.equal(verifyHandoffPinInput(pin, '000-000'), false);
  assert.equal(verifyHandoffPinInput(pin, '123'), false);
});

test('buildForensicDiff detects aligned evidence vs cross-city and chronological conflicts', () => {
  const lost = makeReport({});
  const alignedFound = makeReport({
    reportId: 'FOUND-2001',
    reportType: 'found',
    eventDate: '2026-03-11',
    approxLat: 47.6556,
    approxLng: -122.3032,
  });
  const alignedRows = buildForensicDiff(lost, alignedFound);
  assert.equal(alignedRows.find((r) => r.trait === 'Category')?.verdict, 'match');
  assert.equal(alignedRows.find((r) => r.trait === 'Brand / Maker')?.verdict, 'match');
  assert.equal(alignedRows.find((r) => r.trait === 'Location Proximity')?.verdict, 'match');
  assert.equal(alignedRows.find((r) => r.trait === 'Timeline Window')?.verdict, 'match');

  const conflictingFound = makeReport({
    reportId: 'FOUND-2002',
    reportType: 'found',
    category: 'Electronics',
    brand: 'Sony',
    city: 'Portland',
    approxLat: 45.5152,
    approxLng: -122.6784,
    eventDate: '2026-03-01', // found before lost date
  });
  const conflictRows = buildForensicDiff(lost, conflictingFound);
  assert.equal(conflictRows.find((r) => r.trait === 'Category')?.verdict, 'conflict');
  assert.equal(conflictRows.find((r) => r.trait === 'Brand / Maker')?.verdict, 'conflict');
  assert.equal(conflictRows.find((r) => r.trait === 'Location Proximity')?.verdict, 'conflict');
  assert.equal(conflictRows.find((r) => r.trait === 'Timeline Window')?.verdict, 'conflict');
});

test('buildFallbackRetracePlan creates prioritized hotspots and checklist tailored to location', () => {
  const transitItem = makeReport({
    itemName: 'Commuter Headphones',
    category: 'Electronics',
    location: 'Central Bus Transit Station',
    city: 'Seattle',
  });
  const plan = buildFallbackRetracePlan(transitItem);
  assert.equal(plan.aiSource, 'deterministic-fallback');
  assert.equal(plan.hotspots.length, 3);
  assert.ok(plan.hotspots[0].place.includes('Transit'));
  assert.ok(plan.checklist.length >= 4);
  assert.ok(plan.checklist.some((step) => step.includes('Lost Mode')));
});

test('searchCatalogForAssistant finds matching public items and buildAssistantActions generates 1-click actions', () => {
  const foundWallet = makeReport({
    reportId: 'found_wallet_1',
    reportType: 'found',
    itemName: 'Dark Brown Pebbled Leather Wallet',
    category: 'Bags and wallets',
    color: 'Dark Brown',
    location: 'Pine Street Transit Shelter',
    city: 'Seattle',
    description: 'Slim dark espresso brown pebbled leather wallet found near Pine Street.',
    privateIdentifyingDetails: 'HIDDEN-CARD-9911',
  });
  const hiddenFlagged = makeReport({
    reportId: 'found_hidden_1',
    reportType: 'found',
    itemName: 'Dark Brown Pebbled Leather Wallet',
    visibility: 'flagged',
  });

  const candidates = searchCatalogForAssistant({
    query: 'I lost my dark brown leather wallet near Pine Street',
    extracted: {
      reportType: 'lost',
      itemName: 'Dark Brown Leather Wallet',
      category: 'Bags and wallets',
      color: 'Brown',
      location: 'Pine Street',
    },
    lostItems: [],
    foundItems: [foundWallet, hiddenFlagged],
    matches: [],
  });

  assert.equal(candidates.length, 1, 'Only public items should be returned');
  assert.equal(candidates[0].reportId, 'found_wallet_1');
  assert.ok(candidates[0].similarityScore >= 40);
  assert.equal((candidates[0] as unknown as Record<string, unknown>).privateIdentifyingDetails, undefined);

  const actions = buildAssistantActions({
    query: 'I lost my dark brown leather wallet near Pine Street — can I also make a QR tag?',
    extracted: { reportType: 'lost', itemName: 'Dark Brown Leather Wallet', location: 'Pine Street' },
    matchedCandidates: candidates,
    visibleMatches: [],
  });
  assert.ok(actions.some((a) => a.type === 'populate_form'));
  assert.ok(actions.some((a) => a.targetView === 'tags'));
});
