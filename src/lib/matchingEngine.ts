import type {
  ConfidenceTier,
  ItemCategory,
  ItemReport,
  MatchingFactors,
  MatchRecord,
} from '../types/findit';
import { ITEM_CATEGORIES } from '../types/findit';

export interface ScoringWeights {
  description: number;
  category: number;
  visual: number;
  location: number;
  time: number;
  distinguishing: number;
}

export const DEFAULT_MATCH_WEIGHTS: ScoringWeights = {
  description: 0.25,
  category: 0.15,
  visual: 0.25,
  location: 0.15,
  time: 0.10,
  distinguishing: 0.10,
};

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'were', 'it', 'my', 'i', 'lost', 'found',
  'near', 'around', 'inside', 'left', 'missing', 'item', 'very', 'some', 'has',
]);

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  const normalized = normalizeText(input);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function computeTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenize(a));
  const tokensB = new Set(tokenize(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) {
      intersection += 1;
    } else {
      // Partial prefix match for closely related stems (e.g. backpack / backpacks)
      for (const other of tokensB) {
        if (tok.length >= 4 && other.length >= 4 && (tok.startsWith(other.slice(0, 4)) || other.startsWith(tok.slice(0, 4)))) {
          intersection += 0.65;
          break;
        }
      }
    }
  }

  const dice = (2 * intersection) / Math.max(1, tokensA.size + tokensB.size);
  const containment = intersection / Math.max(1, Math.min(tokensA.size, tokensB.size));
  return Math.min(1, dice * 0.6 + containment * 0.4);
}

export function computeCategorySimilarity(catA: ItemCategory, catB: ItemCategory): number {
  if (catA === catB) return 1.0;
  const relatedPairs: Record<string, string[]> = {
    Electronics: ['Accessories', 'Bags and wallets'],
    'Bags and wallets': ['Accessories', 'Documents and IDs'],
    Accessories: ['Clothing', 'Jewelry', 'Other'],
    Jewelry: ['Accessories'],
    Keys: ['Accessories', 'Bags and wallets'],
  };
  if (relatedPairs[catA]?.includes(catB) || relatedPairs[catB]?.includes(catA)) {
    return 0.4;
  }
  return 0.05;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Number.NaN;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const a =
    sinDLat * sinDLat +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function computeLocationProximityScore(
  lost: Pick<ItemReport, 'location' | 'city' | 'approxLat' | 'approxLng'>,
  found: Pick<ItemReport, 'location' | 'city' | 'approxLat' | 'approxLng'>
): { score: number; distanceKm: number | null } {
  const textLocSim = computeTokenSimilarity(
    `${lost.location} ${lost.city}`,
    `${found.location} ${found.city}`
  );
  const sameCity = normalizeText(lost.city) !== '' && normalizeText(lost.city) === normalizeText(found.city);

  const hasCoords =
    Number.isFinite(lost.approxLat) &&
    Number.isFinite(lost.approxLng) &&
    Number.isFinite(found.approxLat) &&
    Number.isFinite(found.approxLng) &&
    (lost.approxLat !== 0 || lost.approxLng !== 0) &&
    (found.approxLat !== 0 || found.approxLng !== 0);

  if (hasCoords) {
    const distanceKm = haversineKm(lost.approxLat, lost.approxLng, found.approxLat, found.approxLng);
    let geoScore = 0.08;
    if (distanceKm <= 0.5) geoScore = 1.0;
    else if (distanceKm <= 2.0) geoScore = 0.88;
    else if (distanceKm <= 5.0) geoScore = 0.68;
    else if (distanceKm <= 15.0) geoScore = 0.4;
    else if (distanceKm <= 40.0) geoScore = 0.2;
    else geoScore = 0.05;

    const blended = Math.min(1, geoScore * 0.72 + textLocSim * 0.28);
    return { score: blended, distanceKm };
  }

  const fallbackScore = Math.min(1, textLocSim * 0.75 + (sameCity ? 0.25 : 0));
  return { score: fallbackScore, distanceKm: null };
}

export function computeTimeProximityScore(
  lostDate: string,
  foundDate: string
): { score: number; daysApart: number | null } {
  const tLost = Date.parse(lostDate);
  const tFound = Date.parse(foundDate);
  if (Number.isNaN(tLost) || Number.isNaN(tFound)) {
    return { score: 0.4, daysApart: null };
  }

  const diffDays = (tFound - tLost) / (1000 * 60 * 60 * 24);
  const absDays = Math.abs(Math.round(diffDays * 10) / 10);

  // Found before lost is unlikely unless dates were approximate (±1 day tolerance)
  if (diffDays < -2) {
    return { score: 0.1, daysApart: absDays };
  }
  if (absDays <= 1) return { score: 1.0, daysApart: absDays };
  if (absDays <= 3) return { score: 0.82, daysApart: absDays };
  if (absDays <= 7) return { score: 0.55, daysApart: absDays };
  if (absDays <= 14) return { score: 0.32, daysApart: absDays };
  return { score: 0.12, daysApart: absDays };
}

export function computeVisualSimilarityScore(
  lost: Pick<ItemReport, 'color' | 'brand' | 'aiVisualTags' | 'imageUrls' | 'itemName'>,
  found: Pick<ItemReport, 'color' | 'brand' | 'aiVisualTags' | 'imageUrls' | 'itemName'>
): number {
  const colorSim =
    normalizeText(lost.color) && normalizeText(found.color)
      ? normalizeText(lost.color) === normalizeText(found.color)
        ? 1.0
        : computeTokenSimilarity(lost.color, found.color)
      : 0.35;

  const brandSim =
    normalizeText(lost.brand) && normalizeText(found.brand)
      ? normalizeText(lost.brand) === normalizeText(found.brand)
        ? 1.0
        : computeTokenSimilarity(lost.brand, found.brand)
      : 0.45;

  const tagsA = (lost.aiVisualTags || []).join(' ') || lost.itemName;
  const tagsB = (found.aiVisualTags || []).join(' ') || found.itemName;
  const tagSim = computeTokenSimilarity(tagsA, tagsB);

  const imageBonus =
    lost.imageUrls.length > 0 && found.imageUrls.length > 0 && lost.imageUrls[0] === found.imageUrls[0]
      ? 0.25
      : 0;

  return Math.min(1, colorSim * 0.4 + brandSim * 0.25 + tagSim * 0.35 + imageBonus);
}

export function classifyConfidenceTier(score: number): ConfidenceTier {
  if (score >= 75) return 'high';
  if (score >= 45) return 'medium';
  return 'low';
}

export function computeMatchScore(
  lost: ItemReport,
  found: ItemReport,
  weights: ScoringWeights = DEFAULT_MATCH_WEIGHTS
): {
  confidenceScore: number;
  confidenceTier: ConfidenceTier;
  matchingFactors: MatchingFactors;
  explanation: string;
  recommendedAction: string;
} {
  const descriptionRaw = computeTokenSimilarity(
    `${lost.itemName} ${lost.description}`,
    `${found.itemName} ${found.description}`
  );
  const categoryRaw = computeCategorySimilarity(lost.category, found.category);
  const visualRaw = computeVisualSimilarityScore(lost, found);
  const { score: locationRaw, distanceKm } = computeLocationProximityScore(lost, found);
  const { score: timeRaw, daysApart } = computeTimeProximityScore(lost.eventDate, found.eventDate);
  const distinguishingRaw = computeTokenSimilarity(
    `${lost.distinguishingFeatures} ${lost.brand} ${lost.color}`,
    `${found.distinguishingFeatures} ${found.brand} ${found.color}`
  );

  const totalWeight =
    weights.description +
    weights.category +
    weights.visual +
    weights.location +
    weights.time +
    weights.distinguishing;

  let weighted =
    (descriptionRaw * weights.description +
      categoryRaw * weights.category +
      visualRaw * weights.visual +
      locationRaw * weights.location +
      timeRaw * weights.time +
      distinguishingRaw * weights.distinguishing) /
    (totalWeight || 1);

  // Penalize clear spatio-temporal mismatches (different city + wide date gap)
  if (distanceKm !== null && distanceKm > 10 && daysApart !== null && daysApart >= 7) {
    weighted *= 0.68;
  }

  const confidenceScore = Math.max(0, Math.min(100, Math.round(weighted * 100)));
  const confidenceTier = classifyConfidenceTier(confidenceScore);

  const matchingFactors: MatchingFactors = {
    descriptionSimilarity: Math.round(descriptionRaw * 100),
    categorySimilarity: Math.round(categoryRaw * 100),
    visualSimilarity: Math.round(visualRaw * 100),
    locationProximity: Math.round(locationRaw * 100),
    timeProximity: Math.round(timeRaw * 100),
    distinguishingCharacteristics: Math.round(distinguishingRaw * 100),
    distanceKm,
    daysApart,
  };

  const reasons: string[] = [];
  if (categoryRaw >= 1) {
    reasons.push(`Matching category (${lost.category})`);
  }
  if (visualRaw >= 0.7) {
    reasons.push(`strong visual/attribute alignment (${found.color || 'color'} ${found.brand || 'item'})`.trim());
  }
  if (distanceKm !== null && distanceKm <= 2.5) {
    reasons.push(`close proximity (~${distanceKm.toFixed(1)} km apart near ${found.location})`);
  } else if (distanceKm !== null && distanceKm > 10) {
    reasons.push(`notable distance mismatch (~${distanceKm.toFixed(1)} km between ${lost.location} and ${found.location})`);
  }
  if (daysApart !== null && daysApart <= 2) {
    reasons.push(`tight timestamp alignment (${daysApart} day${daysApart === 1 ? '' : 's'} apart)`);
  } else if (daysApart !== null && daysApart >= 6) {
    reasons.push(`wide date gap (${daysApart} days between lost and found reports)`);
  }
  if (descriptionRaw >= 0.45) {
    reasons.push('overlapping natural-language item details');
  }

  const explanation =
    reasons.length > 0
      ? `${reasons.join('; ')}. Note: AI confidence indicates similarity only and does not prove ownership without verification.`
      : 'Partial attribute overlap detected across reports. Ownership verification is required before any handoff.';

  const recommendedAction =
    confidenceTier === 'high'
      ? 'Initiate AI Ownership Verification questions immediately and notify both parties.'
      : confidenceTier === 'medium'
        ? 'Send targeted ownership verification questions to confirm withheld distinguishing details.'
        : 'Low likelihood due to location, date, or attribute gaps — keep logged for review without triggering urgent alerts.';

  return {
    confidenceScore,
    confidenceTier,
    matchingFactors,
    explanation,
    recommendedAction,
  };
}

export function findMatchesForReport(
  target: ItemReport,
  candidates: ItemReport[],
  minScore = 25
): MatchRecord[] {
  const results: MatchRecord[] = [];
  const now = new Date().toISOString();

  for (const candidate of candidates) {
    if (candidate.reportType === target.reportType) continue;
    if (candidate.visibility === 'archived') continue;

    const lost = target.reportType === 'lost' ? target : candidate;
    const found = target.reportType === 'found' ? target : candidate;

    const evaluation = computeMatchScore(lost, found);
    if (evaluation.confidenceScore < minScore) continue;

    const pairSuffix = `${lost.reportId}_${found.reportId}`.replace(/[^a-zA-Z0-9_-]/g, '');
    results.push({
      matchId: `match_${pairSuffix.slice(0, 48)}`,
      investigationId: `INV-${Math.abs(hashCode(pairSuffix)).toString(36).toUpperCase().slice(0, 6)}`,
      lostReportId: lost.reportId,
      foundReportId: found.reportId,
      lostOwnerId: lost.userId,
      foundOwnerId: found.userId,
      confidenceScore: evaluation.confidenceScore,
      confidenceTier: evaluation.confidenceTier,
      matchingFactors: evaluation.matchingFactors,
      explanation: evaluation.explanation,
      recommendedAction: evaluation.recommendedAction,
      aiSource: 'deterministic-fallback',
      verificationStatus: 'pending',
      isDemo: Boolean(lost.isDemo || found.isDemo),
      createdAt: now,
      updatedAt: now,
    });
  }

  return results.sort((a, b) => b.confidenceScore - a.confidenceScore);
}

export interface DuplicateCandidate {
  existingReportId: string;
  similarityScore: number;
  reason: string;
}

export function detectPotentialDuplicates(
  incomingReport: ItemReport,
  existingSameTypeReports: ItemReport[],
  threshold = 72
): DuplicateCandidate[] {
  const duplicates: DuplicateCandidate[] = [];

  for (const existing of existingSameTypeReports) {
    if (existing.reportId === incomingReport.reportId) continue;
    if (existing.reportType !== incomingReport.reportType) continue;

    const descSim = computeTokenSimilarity(
      `${incomingReport.itemName} ${incomingReport.description}`,
      `${existing.itemName} ${existing.description}`
    );
    const catSim = computeCategorySimilarity(incomingReport.category, existing.category);
    const visualSim = computeVisualSimilarityScore(incomingReport, existing);
    const { score: locSim } = computeLocationProximityScore(incomingReport, existing);
    const { score: timeSim } = computeTimeProximityScore(incomingReport.eventDate, existing.eventDate);

    const score = Math.round(
      (descSim * 0.35 + catSim * 0.15 + visualSim * 0.2 + locSim * 0.15 + timeSim * 0.15) * 100
    );

    if (score >= threshold) {
      duplicates.push({
        existingReportId: existing.reportId,
        similarityScore: score,
        reason: `High overlap (${score}%) with ${existing.reportId} (${existing.itemName}) across category, description, location, and date.`,
      });
    }
  }

  return duplicates.sort((a, b) => b.similarityScore - a.similarityScore);
}

export function generateFallbackVerificationQuestions(
  foundItem: ItemReport,
  lostItem?: ItemReport
): string[] {
  const category = foundItem.category;
  const questions: string[] = [
    `Describe any specific mark, sticker, scratch, or personal detail on this ${category.toLowerCase()} item that was not included in the public listing.`,
    `What contents, accessories, or attachments were inside or paired with the ${foundItem.itemName}?`,
    `Approximately what time and exact spot around ${foundItem.location} do you believe the item was misplaced?`,
  ];

  if (foundItem.brand || lostItem?.brand) {
    questions.push(
      `Can you confirm any subtle detail about the brand, interior lining, serial/tag suffix, or wear pattern visible in your original photo?`
    );
  }

  return questions.slice(0, 4);
}

export function evaluateFallbackVerification(
  questions: string[],
  answers: string[],
  withheldDetails: string,
  foundItem: ItemReport
): {
  score: number;
  verdict: 'verified' | 'needs_admin_review' | 'rejected';
  reasoning: string;
} {
  const combinedAnswers = answers.map((a) => a.trim()).join(' ');
  if (combinedAnswers.length < 12) {
    return {
      score: 12,
      verdict: 'rejected',
      reasoning:
        'Submitted answers were too brief to substantiate ownership against withheld details. Claimant may submit an appeal for admin review.',
    };
  }

  const referenceCorpus = [
    withheldDetails,
    foundItem.distinguishingFeatures,
    foundItem.brand,
    foundItem.color,
    foundItem.location,
  ]
    .filter(Boolean)
    .join(' ');

  const refTokens = new Set(tokenize(referenceCorpus));
  const ansTokens = new Set(tokenize(combinedAnswers));

  let hits = 0;
  for (const token of refTokens) {
    if (ansTokens.has(token)) hits += 1;
  }

  const coverage = refTokens.size > 0 ? hits / Math.min(refTokens.size, 8) : 0;
  const completeness = answers.filter((a) => a.trim().length >= 8).length / Math.max(1, questions.length);
  const rawScore = Math.min(100, Math.round((coverage * 0.7 + completeness * 0.3) * 100));

  if (rawScore >= 72) {
    return {
      score: rawScore,
      verdict: 'verified',
      reasoning:
        'Claimant responses strongly align with withheld distinguishing details and report context. Ownership verified — ready to arrange safe handoff.',
    };
  }
  if (rawScore >= 42) {
    return {
      score: rawScore,
      verdict: 'needs_admin_review',
      reasoning:
        'Partial alignment with withheld details detected. Per security policy, uncertain verifications are routed to an administrator for manual review before authorizing recovery.',
    };
  }
  return {
    score: rawScore,
    verdict: 'rejected',
    reasoning:
      'Claimant responses did not match key withheld identifying attributes. Recovery is not authorized; case logged for dispute resolution if contested.',
  };
}

export interface ReportValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateItemReportInput(input: {
  itemName: string;
  category: string;
  description: string;
  eventDate: string;
  location: string;
  city: string;
  brand?: string;
  color?: string;
  distinguishingFeatures?: string;
  privateIdentifyingDetails?: string;
  imageUrls?: string[];
}): ReportValidationResult {
  const errors: Record<string, string> = {};

  if (!input.itemName || input.itemName.trim().length < 2 || input.itemName.trim().length > 140) {
    errors.itemName = 'Item name must be between 2 and 140 characters.';
  }
  if (!ITEM_CATEGORIES.includes(input.category as ItemCategory)) {
    errors.category = 'Please choose a valid item category.';
  }
  if (!input.description || input.description.trim().length < 10 || input.description.trim().length > 2000) {
    errors.description = 'Description must be between 10 and 2000 characters.';
  }
  if (!input.eventDate || Number.isNaN(Date.parse(input.eventDate))) {
    errors.eventDate = 'Please provide a valid date.';
  }
  if (!input.location || input.location.trim().length < 2 || input.location.trim().length > 200) {
    errors.location = 'Location must be between 2 and 200 characters.';
  }
  if (!input.city || input.city.trim().length < 2 || input.city.trim().length > 100) {
    errors.city = 'City must be between 2 and 100 characters.';
  }
  if (input.brand && input.brand.length > 100) {
    errors.brand = 'Brand must be 100 characters or fewer.';
  }
  if (input.color && input.color.length > 60) {
    errors.color = 'Color must be 60 characters or fewer.';
  }
  if (input.distinguishingFeatures && input.distinguishingFeatures.length > 600) {
    errors.distinguishingFeatures = 'Distinguishing characteristics must be 600 characters or fewer.';
  }
  if (input.privateIdentifyingDetails && input.privateIdentifyingDetails.length > 1000) {
    errors.privateIdentifyingDetails = 'Private identifying details must be 1000 characters or fewer.';
  }
  if (input.imageUrls && input.imageUrls.length > 5) {
    errors.imageUrls = 'You can attach up to 5 images per report.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function sanitizePublicReport(report: ItemReport): Omit<ItemReport, 'privateIdentifyingDetails' | 'safeStorageNotes'> {
  const { privateIdentifyingDetails: _p, safeStorageNotes: _s, ...publicFields } = report;
  return publicFields;
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
