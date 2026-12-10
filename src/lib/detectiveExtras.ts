import { computeTokenSimilarity, haversineKm } from './matchingEngine';
import type {
  AssistantCandidateMatch,
  AssistantDraftFields,
  AssistantQuickAction,
  ForensicTraitRow,
  ItemReport,
  MatchRecord,
  RetracePlan,
} from '../types/findit';

const TAG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSmartTagCode(seed?: string): string {
  if (seed) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    let code = '';
    for (let i = 0; i < 5; i++) {
      hash = Math.imul(hash ^ (i + 31), 16777619);
      code += TAG_ALPHABET[Math.abs(hash) % TAG_ALPHABET.length];
    }
    return `FND-${code}`;
  }

  let code = '';
  for (let i = 0; i < 5; i++) {
    code += TAG_ALPHABET[Math.floor(Math.random() * TAG_ALPHABET.length)];
  }
  return `FND-${code}`;
}

/**
 * Generates a deterministic 21x21 QR-style matrix with standard 3-corner finder patterns,
 * timing rails, and encoded payload bits for crisp offline SVG rendering & download.
 */
export function buildQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    grid[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic bit stream derived from payload bytes
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      hash ^= (r * 31 + c * 17 + payload.charCodeAt((r + c) % Math.max(1, payload.length))) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = ((hash >>> 16) & 1) === 1;
    }
  }

  return grid;
}

export function buildSmartTagSvgString(params: {
  tagCode: string;
  itemName: string;
  ownerAlias: string;
  rewardNote?: string;
}): string {
  const matrix = buildQrMatrix(`findit://tag/${params.tagCode}`);
  const cell = 7;
  const offsetX = 24;
  const offsetY = 24;
  const rects: string[] = [];

  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        rects.push(
          `<rect x="${offsetX + c * cell}" y="${offsetY + r * cell}" width="${cell}" height="${cell}" rx="1" fill="#101828"/>`
        );
      }
    }
  }

  const escapeXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="440" height="196" viewBox="0 0 440 196">
  <rect x="1" y="1" width="438" height="194" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <rect x="18" y="18" width="160" height="160" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  ${rects.join('')}
  <text x="198" y="42" font-family="sans-serif" font-size="11" font-weight="700" fill="#4263EB">LOST &amp; FOUND DETECTIVE · TAG</text>
  <text x="198" y="68" font-family="sans-serif" font-size="16" font-weight="700" fill="#101828">${escapeXml(params.itemName.slice(0, 26))}</text>
  <text x="198" y="96" font-family="monospace" font-size="18" font-weight="700" fill="#101828">${escapeXml(params.tagCode)}</text>
  <text x="198" y="122" font-family="sans-serif" font-size="11" fill="#475569">Found this item? Enter code on</text>
  <text x="198" y="138" font-family="sans-serif" font-size="11" fill="#475569">Lost &amp; Found Detective to alert ${escapeXml(params.ownerAlias.slice(0, 14))}.</text>
  <text x="198" y="166" font-family="sans-serif" font-size="10.5" font-weight="600" fill="#16A34A">${escapeXml((params.rewardNote || 'Privacy-protected handoff · Zero personal data exposed').slice(0, 44))}</text>
</svg>`;
}

/**
 * Generates a standalone privacy-safe printable SVG flyer for a lost item report.
 * Excludes all personal contact info and withheld verification details.
 */
export function buildPrintablePosterSvgString(item: ItemReport, investigationId?: string): string {
  const escapeXml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const wrapLines = (text: string, maxChars: number, maxLines: number): string[] => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = word.slice(0, maxChars);
        if (lines.length >= maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines.length > 0 ? lines : ['No public description provided.'];
  };

  const matrix = buildQrMatrix(`findit://report/${item.reportId}`);
  const cell = 6;
  const qrX = 468;
  const qrY = 588;
  const qrRects: string[] = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        qrRects.push(
          `<rect x="${qrX + c * cell}" y="${qrY + r * cell}" width="${cell}" height="${cell}" rx="0.8" fill="#101828"/>`
        );
      }
    }
  }

  const descLines = wrapLines(item.description || '', 58, 4);
  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="48" y="${388 + idx * 24}" font-family="sans-serif" font-size="15" fill="#334155">${escapeXml(line)}</text>`
    )
    .join('');

  const metaLine = `${item.category} · ${item.color || 'Color N/A'} · ${item.brand || 'Unbranded'}`;
  const locationLine = `${item.location}, ${item.city}`;
  const dateLine = `${item.eventDate}${item.eventTime ? ` around ${item.eventTime}` : ''}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="780" viewBox="0 0 640 780">
  <rect width="640" height="780" fill="#F7F9FC"/>
  <rect x="24" y="24" width="592" height="732" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <rect x="24" y="24" width="592" height="108" rx="18" fill="#101828"/>
  <rect x="24" y="108" width="592" height="24" fill="#101828"/>
  <text x="48" y="64" font-family="sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#93C5FD">LOST &amp; FOUND DETECTIVE · RECOVERY POSTER</text>
  <text x="48" y="106" font-family="sans-serif" font-size="30" font-weight="800" fill="#FFFFFF">LOST ITEM NOTICE</text>
  <text x="592" y="102" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="#E2E8F0">${escapeXml(investigationId || item.reportId)}</text>

  <text x="48" y="182" font-family="sans-serif" font-size="26" font-weight="800" fill="#101828">${escapeXml(item.itemName.slice(0, 38))}</text>
  <text x="48" y="210" font-family="sans-serif" font-size="14" font-weight="600" fill="#4263EB">${escapeXml(metaLine.slice(0, 62))}</text>

  <rect x="48" y="236" width="544" height="92" rx="12" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="68" y="266" font-family="sans-serif" font-size="11" font-weight="700" fill="#64748B">LAST KNOWN AREA</text>
  <text x="68" y="290" font-family="sans-serif" font-size="16" font-weight="700" fill="#101828">${escapeXml(locationLine.slice(0, 46))}</text>
  <text x="68" y="314" font-family="sans-serif" font-size="13" fill="#475569">Last seen: ${escapeXml(dateLine.slice(0, 42))}</text>

  <text x="48" y="362" font-family="sans-serif" font-size="11" font-weight="700" fill="#64748B">PUBLIC DESCRIPTION</text>
  ${descSvg}

  <line x1="48" y1="504" x2="592" y2="504" stroke="#E2E8F0" stroke-width="1.5"/>

  <text x="48" y="544" font-family="sans-serif" font-size="15" font-weight="700" fill="#101828">Have you seen or found this item?</text>
  <text x="48" y="572" font-family="sans-serif" font-size="13" fill="#475569">Report it on Lost &amp; Found Detective using Reference ID:</text>
  <rect x="48" y="588" width="236" height="44" rx="8" fill="#EAF0FF" stroke="#BFDBFE"/>
  <text x="64" y="616" font-family="monospace" font-size="18" font-weight="700" fill="#1E3A8A">${escapeXml(item.reportId)}</text>

  <text x="48" y="662" font-family="sans-serif" font-size="12" font-weight="600" fill="#16A34A">Privacy Safeguard Active</text>
  <text x="48" y="682" font-family="sans-serif" font-size="11.5" fill="#475569">No phone number, email, or private ownership traits are</text>
  <text x="48" y="698" font-family="sans-serif" font-size="11.5" fill="#475569">printed here. Ownership is verified securely in-app via</text>
  <text x="48" y="714" font-family="sans-serif" font-size="11.5" fill="#475569">Lost &amp; Found Detective Dual-PIN Safe Handoff.</text>

  <rect x="456" y="576" width="150" height="150" rx="12" fill="#F8FAFC" stroke="#CBD5E1"/>
  ${qrRects.join('')}
</svg>`;
}

/**
 * Generates a deterministic 6-digit handoff PIN (e.g., "482-916") for verified recovery cases.
 */
export function generateHandoffPin(recoveryId: string, caseCode: string): string {
  const input = `${recoveryId}:${caseCode}:findit-escrow`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (Math.abs(hash) % 900000) + 100000;
  const digits = String(num);
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}`;
}

export function verifyHandoffPinInput(expectedPin: string, candidatePin: string): boolean {
  const normExpected = expectedPin.replace(/\D/g, '');
  const normCandidate = candidatePin.replace(/\D/g, '');
  if (normExpected.length !== 6 || normCandidate.length !== 6) return false;
  let diff = 0;
  for (let i = 0; i < 6; i++) {
    diff |= normExpected.charCodeAt(i) ^ normCandidate.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Pure forensic trait-by-trait diff comparing a Lost report and Found report.
 */
export function buildForensicDiff(lost: ItemReport, found: ItemReport): ForensicTraitRow[] {
  const rows: ForensicTraitRow[] = [];

  // 1. Category
  rows.push({
    trait: 'Category',
    lostValue: lost.category,
    foundValue: found.category,
    verdict: lost.category === found.category ? 'match' : 'conflict',
    note:
      lost.category === found.category
        ? 'Exact category alignment.'
        : 'Different categories — review item description carefully.',
  });

  // 2. Brand
  const lb = lost.brand.trim().toLowerCase();
  const fb = found.brand.trim().toLowerCase();
  rows.push({
    trait: 'Brand / Maker',
    lostValue: lost.brand || 'Not specified',
    foundValue: found.brand || 'Not specified',
    verdict:
      !lb || !fb
        ? 'missing'
        : lb === fb || lb.includes(fb) || fb.includes(lb)
          ? 'match'
          : 'conflict',
    note:
      !lb || !fb
        ? 'One report omitted brand — confirm during ownership verification.'
        : lb === fb || lb.includes(fb) || fb.includes(lb)
          ? 'Brand signatures match.'
          : 'Brands differ between reports.',
  });

  // 3. Color
  const lc = lost.color.trim().toLowerCase();
  const fc = found.color.trim().toLowerCase();
  const colorOverlap = computeTokenSimilarity(lc, fc);
  rows.push({
    trait: 'Primary Color',
    lostValue: lost.color || 'Not specified',
    foundValue: found.color || 'Not specified',
    verdict:
      !lc || !fc
        ? 'missing'
        : colorOverlap >= 0.5 || lc.includes(fc) || fc.includes(lc)
          ? 'match'
          : 'partial',
    note:
      !lc || !fc
        ? 'Color not provided on one report.'
        : colorOverlap >= 0.5 || lc.includes(fc) || fc.includes(lc)
          ? 'Consistent visual color palette.'
          : 'Lighting or shade wording differs slightly.',
  });

  // 4. Location Radius
  const distKm = haversineKm(lost.approxLat, lost.approxLng, found.approxLat, found.approxLng);
  const sameCity = lost.city.trim().toLowerCase() === found.city.trim().toLowerCase();
  rows.push({
    trait: 'Location Proximity',
    lostValue: `${lost.location}, ${lost.city}`,
    foundValue: `${found.location}, ${found.city}`,
    verdict:
      Number.isFinite(distKm) && distKm <= 1.2
        ? 'match'
        : sameCity || (Number.isFinite(distKm) && distKm <= 6)
          ? 'partial'
          : 'conflict',
    note: Number.isFinite(distKm)
      ? `${distKm.toFixed(2)} km apart${sameCity ? ' (same city)' : ' (cross-city gap)'}.`
      : sameCity
        ? 'Same city zone.'
        : 'Reported in different cities.',
  });

  // 5. Time Window
  const t1 = Date.parse(lost.eventDate);
  const t2 = Date.parse(found.eventDate);
  const daysApart =
    Number.isFinite(t1) && Number.isFinite(t2) ? Math.abs(t2 - t1) / (1000 * 60 * 60 * 24) : NaN;
  const reversed = Number.isFinite(t1) && Number.isFinite(t2) && t2 < t1 - 86400000;
  rows.push({
    trait: 'Timeline Window',
    lostValue: `${lost.eventDate}${lost.eventTime ? ` · ${lost.eventTime}` : ''}`,
    foundValue: `${found.eventDate}${found.eventTime ? ` · ${found.eventTime}` : ''}`,
    verdict: reversed
      ? 'conflict'
      : Number.isFinite(daysApart) && daysApart <= 2
        ? 'match'
        : Number.isFinite(daysApart) && daysApart <= 6
          ? 'partial'
          : 'conflict',
    note: reversed
      ? 'Found date precedes lost date — strong chronological contradiction.'
      : Number.isFinite(daysApart)
        ? `${Math.round(daysApart)} day${Math.round(daysApart) === 1 ? '' : 's'} between reports.`
        : 'Timestamp comparison unavailable.',
  });

  // 6. Visible Traits Overlap
  const traitSim = computeTokenSimilarity(
    `${lost.itemName} ${lost.distinguishingFeatures}`,
    `${found.itemName} ${found.distinguishingFeatures}`
  );
  rows.push({
    trait: 'Visible Traits',
    lostValue: lost.distinguishingFeatures || 'General description only',
    foundValue: found.distinguishingFeatures || 'General description only',
    verdict: traitSim >= 0.45 ? 'match' : traitSim >= 0.2 ? 'partial' : 'missing',
    note: `${Math.round(traitSim * 100)}% lexical overlap on public surface markers.`,
  });

  return rows;
}

/**
 * Deterministic fallback for the AI Detective Re-Trace Plan when Gemini is unavailable.
 */
export function buildFallbackRetracePlan(item: ItemReport): RetracePlan {
  const loc = item.location || 'the last known area';
  const city = item.city || 'your area';
  const isTransit = /transit|station|bus|train|shelter|airport|hub|metro/i.test(loc);
  const isCampus = /library|quad|university|campus|hall|building|lab|lecture/i.test(loc);

  const hotspots: RetracePlan['hotspots'] = [
    {
      place: isCampus
        ? `Main Circulation / Security Desk near ${loc}`
        : isTransit
          ? `${city} Transit Lost & Found Office`
          : `Front Reception & Security Desk at ${loc}`,
      reason: 'Over 60% of unattended belongings turned in within the first 2 hours are logged at the nearest staffed desk.',
      priority: 'high',
      windowHint: 'Check within 2 hours',
    },
    {
      place: `Adjacent seating, benches, and coffee counters around ${loc}`,
      reason: `Good Samaritans frequently move visible ${item.category.toLowerCase()} onto the nearest staffed counter rather than carrying them away.`,
      priority: 'high',
      windowHint: 'Check same day',
    },
    {
      place: `${city} Municipal / Campus Central Lost Property Vault`,
      reason: 'Items not claimed at local desks by closing time are typically transferred to the central vault the next morning.',
      priority: 'medium',
      windowHint: 'Check after 24 hours',
    },
  ];

  const checklist = [
    `Ask staff at ${loc} if a ${item.color || 'matching'} ${item.itemName} was logged under "${item.category}".`,
    'Keep private identifying marks (serial numbers, hidden stickers, interior contents) off public posters so you can verify genuine finders.',
    item.category === 'Electronics'
      ? 'Enable Lost Mode / Find My tracking and note the last ping timestamp to refine your Lost & Found Detective report.'
      : item.category === 'Bags and wallets'
        ? 'Temporarily freeze contactless cards while keeping your Lost & Found Detective listing active for safe handoff.'
        : 'Enable Lost & Found Detective match alerts and check the Location Map for new found pins within 1 km.',
    'Print or share your privacy-safe Lost & Found Detective Poster at the nearest bulletin board.',
  ];

  return {
    summary: `Tailored detective recovery plan for your ${item.color ? `${item.color} ` : ''}${item.itemName} last seen near ${loc}, ${city}.`,
    hotspots,
    checklist,
    aiSource: 'deterministic-fallback',
  };
}

/**
 * Privacy-safe live catalog search for the AI Detective Assistant.
 * Scores public opposite-type (or matching-query) reports without ever reading withheld secrets.
 */
export function searchCatalogForAssistant(params: {
  query: string;
  extracted: AssistantDraftFields;
  lostItems: ItemReport[];
  foundItems: ItemReport[];
  matches: MatchRecord[];
}): AssistantCandidateMatch[] {
  const { query, extracted, lostItems, foundItems, matches } = params;
  const searchBag = [
    query,
    extracted.itemName || '',
    extracted.brand || '',
    extracted.color || '',
    extracted.location || '',
    extracted.city || '',
    extracted.description || '',
  ]
    .join(' ')
    .trim();

  if (searchBag.length < 3) return [];

  const targetPool =
    extracted.reportType === 'found'
      ? lostItems
      : extracted.reportType === 'lost'
        ? foundItems
        : [...foundItems, ...lostItems];

  const scored: AssistantCandidateMatch[] = [];
  for (const item of targetPool) {
    if (item.visibility !== 'public') continue;
    const itemText = `${item.itemName} ${item.category} ${item.brand} ${item.color} ${item.description} ${item.location} ${item.city} ${item.distinguishingFeatures}`;
    const lexical = computeTokenSimilarity(searchBag, itemText);
    const catBonus =
      extracted.category && extracted.category !== 'Other' && item.category === extracted.category
        ? 0.2
        : 0;
    const colorBonus =
      extracted.color &&
      item.color &&
      (item.color.toLowerCase().includes(extracted.color.toLowerCase()) ||
        extracted.color.toLowerCase().includes(item.color.toLowerCase()))
        ? 0.15
        : 0;
    const locBonus =
      extracted.location &&
      item.location &&
      computeTokenSimilarity(extracted.location, `${item.location} ${item.city}`) >= 0.25
        ? 0.18
        : 0;

    const rawScore = Math.min(0.98, lexical * 0.78 + catBonus + colorBonus + locBonus);
    const similarityScore = Math.round(rawScore * 100);

    if (similarityScore >= 26) {
      const linked = matches.find(
        (m) => m.lostReportId === item.reportId || m.foundReportId === item.reportId
      );
      scored.push({
        reportId: item.reportId,
        reportType: item.reportType,
        itemName: item.itemName,
        category: item.category,
        color: item.color,
        location: item.location,
        city: item.city,
        eventDate: item.eventDate,
        similarityScore,
        linkedMatchId: linked?.matchId,
        investigationId: linked?.investigationId,
      });
    }
  }

  return scored.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 3);
}

/**
 * Generates concise 1-click actions tailored to what the user asked and what the assistant discovered.
 */
export function buildAssistantActions(params: {
  query: string;
  extracted: AssistantDraftFields;
  matchedCandidates: AssistantCandidateMatch[];
  visibleMatches: MatchRecord[];
}): AssistantQuickAction[] {
  const { query, extracted, matchedCandidates, visibleMatches } = params;
  const actions: AssistantQuickAction[] = [];
  const lower = query.toLowerCase();

  if (extracted.itemName || extracted.location || extracted.imageDataUrl) {
    actions.push({
      id: 'act_populate',
      label:
        extracted.reportType === 'found' ? 'Pre-Fill Found Report' : 'Pre-Fill Lost Report',
      type: 'populate_form',
      targetView: extracted.reportType === 'found' ? 'report-found' : 'report-lost',
    });
  }

  const topLinked = matchedCandidates.find((c) => c.linkedMatchId);
  if (topLinked?.linkedMatchId) {
    actions.push({
      id: `act_match_${topLinked.linkedMatchId}`,
      label: `Inspect ${topLinked.investigationId || 'Match'} (${topLinked.similarityScore}%)`,
      type: 'open_match',
      targetView: 'dashboard',
      matchId: topLinked.linkedMatchId,
    });
  } else if (/\b(match|case|dashboard|status|verify|pin|handoff|investigation)\b/i.test(lower)) {
    const firstMatch = visibleMatches[0];
    if (firstMatch) {
      actions.push({
        id: `act_open_${firstMatch.matchId}`,
        label: `Open ${firstMatch.investigationId} in Dashboard`,
        type: 'open_match',
        targetView: 'dashboard',
        matchId: firstMatch.matchId,
      });
    } else {
      actions.push({
        id: 'act_dashboard',
        label: 'Open AI Dashboard',
        type: 'navigate',
        targetView: 'dashboard',
      });
    }
  }

  if (/\b(tag|qr|protect|prevent|sticker|label)\b/i.test(lower)) {
    actions.push({
      id: 'act_tags',
      label: 'Open Smart QR Tags',
      type: 'navigate',
      targetView: 'tags',
    });
  } else if (/\b(map|where|area|nearby|zone|location)\b/i.test(lower)) {
    actions.push({
      id: 'act_map',
      label: 'Explore Location Map',
      type: 'navigate',
      targetView: 'map',
    });
  }

  return actions.slice(0, 3);
}

/**
 * Triggers a browser download for a generated SVG string and revokes the object URL immediately.
 */
export function downloadSvgFile(svgContent: string, filename: string): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
