import { GoogleGenAI, Type } from '@google/genai';
import {
  computeMatchScore,
  evaluateFallbackVerification,
  generateFallbackVerificationQuestions,
  tokenize,
} from '../src/lib/matchingEngine';
import {
  buildAssistantActions,
  buildFallbackRetracePlan,
  searchCatalogForAssistant,
} from '../src/lib/detectiveExtras';
import type {
  AssistantCandidateMatch,
  AssistantDraftFields,
  AssistantQuickAction,
  ItemCategory,
  ItemReport,
  MatchRecord,
  RetracePlan,
} from '../src/types/findit';
import { ITEM_CATEGORIES } from '../src/types/findit';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_BYTES = 5 * 1024 * 1024;

export function parseDataUrlImage(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const [, mimeType, data] = match;
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  const approxBytes = Math.ceil((data.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BASE64_BYTES) return null;
  return { mimeType, data };
}

export function isSafeStoredImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0) return false;
  if (url.startsWith('/src/assets/')) return url.length <= 512;
  if (url.startsWith('https://')) return url.length <= 1024;
  return parseDataUrlImage(url) !== null;
}

export function deterministicItemAnalysis(body: {
  itemName?: string;
  description?: string;
  category?: string;
  brand?: string;
  color?: string;
}) {
  const combined = `${body.itemName ?? ''} ${body.description ?? ''}`.toLowerCase();
  const colors = ['black', 'blue', 'white', 'silver', 'gray', 'red', 'brown', 'green', 'gold', 'navy'];
  const detectedColor = body.color?.trim() || colors.find((c) => combined.includes(c)) || '';

  let suggestedCategory: ItemCategory =
    ITEM_CATEGORIES.includes(body.category as ItemCategory)
      ? (body.category as ItemCategory)
      : 'Other';

  if (suggestedCategory === 'Other') {
    if (/(laptop|phone|earbud|airpod|tablet|charger|camera|headphone)/i.test(combined)) {
      suggestedCategory = 'Electronics';
    } else if (/(backpack|bag|wallet|purse|luggage|briefcase|pouch)/i.test(combined)) {
      suggestedCategory = 'Bags and wallets';
    } else if (/(passport|license|id card|badge|document)/i.test(combined)) {
      suggestedCategory = 'Documents and IDs';
    } else if (/(jacket|coat|hoodie|scarf|hat|sweater|shoe)/i.test(combined)) {
      suggestedCategory = 'Clothing';
    } else if (/(ring|necklace|bracelet|watch|earring)/i.test(combined)) {
      suggestedCategory = 'Jewelry';
    } else if (/(key|keychain|fob)/i.test(combined)) {
      suggestedCategory = 'Keys';
    } else if (/(book|notebook|textbook|pen|binder)/i.test(combined)) {
      suggestedCategory = 'Books and stationery';
    } else if (/(bottle|glasses|sunglasses|umbrella|flask)/i.test(combined)) {
      suggestedCategory = 'Accessories';
    }
  }

  const tags = Array.from(
    new Set(tokenize(`${body.itemName ?? ''} ${body.description ?? ''} ${detectedColor} ${body.brand ?? ''}`))
  ).slice(0, 8);

  return {
    suggestedCategory,
    brand: body.brand?.trim() || '',
    color: detectedColor ? detectedColor.charAt(0).toUpperCase() + detectedColor.slice(1) : '',
    visualTags: tags,
    distinguishingCharacteristics: body.description?.slice(0, 140) || '',
    summary: `${detectedColor ? `${detectedColor} ` : ''}${body.itemName || 'Reported item'} (${suggestedCategory}) indexed for automated cross-matching.`.trim(),
    aiSource: 'deterministic-fallback' as const,
  };
}

export async function analyzeItemService(body: {
  itemName?: string;
  description: string;
  category?: string;
  brand?: string;
  color?: string;
  imageDataUrl?: string;
}) {
  const ai = createGeminiClient();
  if (!ai) {
    return deterministicItemAnalysis(body);
  }

  try {
    const parsedImage = parseDataUrlImage(body.imageDataUrl);
    const textPrompt = `Analyze this lost/found item report and extract structured attributes for a lost-and-found matching engine.
Item Name: ${String(body.itemName || '').slice(0, 140)}
User Selected Category: ${String(body.category || 'Other').slice(0, 60)}
Brand: ${String(body.brand || '').slice(0, 100)}
Color: ${String(body.color || '').slice(0, 60)}
Description: ${body.description.slice(0, 2000)}
Allowed categories: ${ITEM_CATEGORIES.join(', ')}.
Return concise factual attributes without inventing serial numbers or private personal info.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (parsedImage) {
      parts.push({ inlineData: parsedImage });
    }
    parts.push({ text: textPrompt });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedCategory: { type: Type.STRING },
            brand: { type: Type.STRING },
            color: { type: Type.STRING },
            visualTags: { type: Type.ARRAY, items: { type: Type.STRING } },
            distinguishingCharacteristics: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['suggestedCategory', 'visualTags', 'summary'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const validCat = ITEM_CATEGORIES.includes(parsed.suggestedCategory as ItemCategory)
      ? (parsed.suggestedCategory as ItemCategory)
      : deterministicItemAnalysis(body).suggestedCategory;

    return {
      suggestedCategory: validCat,
      brand: String(parsed.brand || body.brand || '').slice(0, 100),
      color: String(parsed.color || body.color || '').slice(0, 60),
      visualTags: Array.isArray(parsed.visualTags)
        ? parsed.visualTags.map((t: unknown) => String(t).slice(0, 40)).slice(0, 10)
        : [],
      distinguishingCharacteristics: String(parsed.distinguishingCharacteristics || '').slice(0, 400),
      summary: String(parsed.summary || '').slice(0, 500),
      aiSource: 'gemini-live' as const,
    };
  } catch (err) {
    console.error('Gemini analyze-item fallback triggered:', err instanceof Error ? err.message : err);
    return deterministicItemAnalysis(body);
  }
}

export async function explainMatchService(lostItem: ItemReport, foundItem: ItemReport) {
  const base = computeMatchScore(lostItem, foundItem);
  const ai = createGeminiClient();
  if (!ai) {
    return {
      ...base,
      aiSource: 'deterministic-fallback' as const,
    };
  }

  try {
    const prompt = `You are FindIt AI, an objective Lost & Found Detective engine.
Compare these two privacy-safe reports and write a concise, evidence-based matching explanation and recommended next action.
Never treat AI confidence as proof of ownership. Highlight both matching traits AND any location/date/attribute discrepancies.

LOST REPORT:
- Name: ${lostItem.itemName}
- Category: ${lostItem.category}
- Brand/Color: ${lostItem.brand} / ${lostItem.color}
- Description: ${lostItem.description}
- Visible traits: ${lostItem.distinguishingFeatures}
- Date/Time: ${lostItem.eventDate} ${lostItem.eventTime}
- Location: ${lostItem.location}, ${lostItem.city}

FOUND REPORT:
- Name: ${foundItem.itemName}
- Category: ${foundItem.category}
- Brand/Color: ${foundItem.brand} / ${foundItem.color}
- Description: ${foundItem.description}
- Visible traits: ${foundItem.distinguishingFeatures}
- Date/Time: ${foundItem.eventDate} ${foundItem.eventTime}
- Location: ${foundItem.location}, ${foundItem.city}

WEIGHTED DETERMINISTIC SIGNALS (0-100):
- Overall baseline: ${base.confidenceScore}
- Description: ${base.matchingFactors.descriptionSimilarity}
- Category: ${base.matchingFactors.categorySimilarity}
- Visual/Attributes: ${base.matchingFactors.visualSimilarity}
- Location proximity: ${base.matchingFactors.locationProximity} (${base.matchingFactors.distanceKm ?? 'unknown'} km)
- Time proximity: ${base.matchingFactors.timeProximity} (${base.matchingFactors.daysApart ?? 'unknown'} days apart)

Provide a semantic adjustment between -10 and +10 if subtle meaning warrants it, a clear 2-sentence explanation, and a 1-sentence recommended next action.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            semanticDelta: { type: Type.NUMBER },
            explanation: { type: Type.STRING },
            recommendedAction: { type: Type.STRING },
          },
          required: ['semanticDelta', 'explanation', 'recommendedAction'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const delta = Math.max(-10, Math.min(10, Number(parsed.semanticDelta) || 0));
    const adjustedScore = Math.max(0, Math.min(100, Math.round(base.confidenceScore + delta)));
    const confidenceTier: 'high' | 'medium' | 'low' =
      adjustedScore >= 75 ? 'high' : adjustedScore >= 45 ? 'medium' : 'low';

    return {
      confidenceScore: adjustedScore,
      confidenceTier,
      matchingFactors: base.matchingFactors,
      explanation: String(parsed.explanation || base.explanation).slice(0, 1200),
      recommendedAction: String(parsed.recommendedAction || base.recommendedAction).slice(0, 350),
      aiSource: 'gemini-live' as const,
    };
  } catch (err) {
    console.error('Gemini match-explain fallback triggered:', err instanceof Error ? err.message : err);
    return {
      ...base,
      aiSource: 'deterministic-fallback' as const,
    };
  }
}

export async function generateVerificationQuestionsService(
  foundItem: ItemReport,
  lostItem?: ItemReport,
  withheldDetails?: string
) {
  const secretNotes = String(
    withheldDetails || foundItem.privateIdentifyingDetails || foundItem.distinguishingFeatures
  ).slice(0, 800);

  const ai = createGeminiClient();
  if (!ai) {
    return {
      questions: generateFallbackVerificationQuestions(foundItem, lostItem),
      aiSource: 'deterministic-fallback' as const,
    };
  }

  try {
    const prompt = `Generate 3 concise, high-signal ownership verification questions for a claimant trying to recover a found item.
CRITICAL SECURITY RULE: Do NOT reveal or hint at the private withheld details in your questions! Ask open-ended questions that only the true owner could answer accurately.

Public Found Item: ${foundItem.itemName} (${foundItem.category}), ${foundItem.color} ${foundItem.brand}, found near ${foundItem.location}.
Withheld Finder Notes (SECRET — DO NOT QUOTE OR LEAK): ${secretNotes}

Return exactly 3 clear questions.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['questions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const questions =
      Array.isArray(parsed.questions) && parsed.questions.length >= 2
        ? parsed.questions.map((q: unknown) => String(q).slice(0, 260)).slice(0, 4)
        : generateFallbackVerificationQuestions(foundItem, lostItem);

    return {
      questions,
      aiSource: 'gemini-live' as const,
    };
  } catch (err) {
    console.error('Gemini verification/generate fallback triggered:', err instanceof Error ? err.message : err);
    return {
      questions: generateFallbackVerificationQuestions(foundItem, lostItem),
      aiSource: 'deterministic-fallback' as const,
    };
  }
}

export async function evaluateVerificationService(
  questions: string[],
  answers: string[],
  foundItem: ItemReport,
  withheldDetails?: string
) {
  const secretNotes = String(
    withheldDetails || foundItem.privateIdentifyingDetails || foundItem.distinguishingFeatures
  ).slice(0, 900);

  const ai = createGeminiClient();
  if (!ai) {
    const fallback = evaluateFallbackVerification(questions, answers, secretNotes, foundItem);
    return { ...fallback, aiSource: 'deterministic-fallback' as const };
  }

  try {
    const qaPairs = questions
      .map((q, i) => `Q${i + 1}: ${q}\nClaimant Answer: ${String(answers[i] || '(blank)').slice(0, 400)}`)
      .join('\n\n');

    const prompt = `You are FindIt AI's Ownership Verification Assessor.
Evaluate whether the claimant's answers match the secret withheld details of the found item.
SECURITY RULES:
- Never expose exact withheld details verbatim in your reasoning if verdict is rejected or needs_admin_review.
- If answers are partially right or ambiguous, set verdict to "needs_admin_review" so a human administrator inspects the case.
- Only return "verified" when specific non-public details clearly align (score >= 75).

Item: ${foundItem.itemName} (${foundItem.category})
Secret Withheld Finder Details: ${secretNotes}

Claimant Responses:
${qaPairs}

Return JSON with score (0-100), verdict ("verified" | "needs_admin_review" | "rejected"), and concise privacy-safe reasoning.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            verdict: { type: Type.STRING },
            reasoning: { type: Type.STRING },
          },
          required: ['score', 'verdict', 'reasoning'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 50)));
    const validVerdicts = new Set(['verified', 'needs_admin_review', 'rejected']);
    const verdict = validVerdicts.has(parsed.verdict)
      ? (parsed.verdict as 'verified' | 'needs_admin_review' | 'rejected')
      : score >= 75
        ? 'verified'
        : score >= 45
          ? 'needs_admin_review'
          : 'rejected';

    return {
      score,
      verdict,
      reasoning: String(parsed.reasoning || 'Assessment complete.').slice(0, 900),
      aiSource: 'gemini-live' as const,
    };
  } catch (err) {
    console.error('Gemini verification/evaluate fallback triggered:', err instanceof Error ? err.message : err);
    const fallback = evaluateFallbackVerification(questions, answers, secretNotes, foundItem);
    return { ...fallback, aiSource: 'deterministic-fallback' as const };
  }
}

export interface AssistantLiveContext {
  actorName?: string;
  lostItems?: ItemReport[];
  foundItems?: ItemReport[];
  visibleMatches?: MatchRecord[];
  imageDataUrl?: string;
}

export interface EnhancedAssistantReply {
  reply: string;
  extractedFields: AssistantDraftFields;
  missingFields: string[];
  matchedCandidates: AssistantCandidateMatch[];
  suggestedActions: AssistantQuickAction[];
  privacyTip?: string;
  aiSource: 'gemini-live' | 'deterministic-fallback';
}

export function deterministicAssistantReply(
  message: string,
  history: Array<{ role: string; content: string }>,
  context?: AssistantLiveContext
): EnhancedAssistantReply {
  const fullText = [...history.filter((m) => m.role === 'user').map((m) => m.content), message].join(' ');
  const lower = fullText.toLowerCase();

  const reportType: 'lost' | 'found' =
    /\b(found|picked up|turned in|discovered)\b/i.test(lower) && !/\b(i lost|lost my|missing my)\b/i.test(lower)
      ? 'found'
      : 'lost';

  const analysis = deterministicItemAnalysis({ description: fullText, itemName: '' });
  const extracted: AssistantDraftFields = {
    reportType,
    category: analysis.suggestedCategory,
    color: analysis.color || undefined,
    description: message.trim().length >= 12 ? message.trim() : undefined,
    imageDataUrl: parseDataUrlImage(context?.imageDataUrl) ? context?.imageDataUrl : undefined,
  };

  const itemMatch = fullText.match(
    /(?:lost|found|missing|left)\s+(?:my|a|an|the)?\s*([a-zA-Z0-9\s-]{3,42}?)(?:\s+(?:near|at|in|on|yesterday|today|last|with)|[.,!?]|$)/i
  );
  if (itemMatch?.[1]) {
    extracted.itemName = itemMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const locMatch = fullText.match(
    /\b(?:near|at|in|around|by)\s+([a-zA-Z0-9\s,'-]{3,50}?)(?:\s+(?:yesterday|today|on|around|with)|[.,!?]|$)/i
  );
  if (locMatch?.[1]) {
    extracted.location = locMatch[1].trim();
  }

  if (/\byesterday\b/i.test(lower)) {
    const d = new Date(Date.now() - 86400000);
    extracted.eventDate = d.toISOString().slice(0, 10);
  } else if (/\btoday\b/i.test(lower)) {
    extracted.eventDate = new Date().toISOString().slice(0, 10);
  } else {
    const dateMatch = fullText.match(/\b(202\d-\d{2}-\d{2})\b/);
    if (dateMatch?.[1]) extracted.eventDate = dateMatch[1];
  }

  const matchedCandidates = searchCatalogForAssistant({
    query: message,
    extracted,
    lostItems: context?.lostItems || [],
    foundItems: context?.foundItems || [],
    matches: context?.visibleMatches || [],
  });

  const suggestedActions = buildAssistantActions({
    query: message,
    extracted,
    matchedCandidates,
    visibleMatches: context?.visibleMatches || [],
  });

  const missingFields: string[] = [];
  if (!extracted.itemName) missingFields.push('Item name');
  if (!extracted.location) missingFields.push('Approximate location');
  if (!extracted.eventDate) missingFields.push('Approximate date');
  if (!extracted.color) missingFields.push('Color or distinguishing feature');

  let reply = '';
  let privacyTip: string | undefined;

  if (/\b(active|my match|my case|status|investigations?)\b/i.test(lower) && (context?.visibleMatches?.length || 0) > 0) {
    const topMatches = (context?.visibleMatches || []).slice(0, 3);
    const summaryList = topMatches
      .map((m) => `${m.investigationId} (${m.confidenceScore}% confidence · ${m.verificationStatus.replace(/_/g, ' ')})`)
      .join('; ');
    reply = `You currently have ${context?.visibleMatches?.length} active investigation(s): ${summaryList}. Click any action below to jump straight into the Forensic Evidence Matrix, Verification Quiz, or Dual-PIN Handoff Tracker.`;
  } else if (/\b(pin|handoff|escrow|handshake)\b/i.test(lower)) {
    reply =
      'Once ownership is verified, FindIt AI issues a 6-digit One-Time Handshake PIN visible only to the verified owner. At your safe public meetup, the finder enters that PIN in Recovery Tracker to seal an immutable recovery receipt.';
    privacyTip = 'Only share your 6-digit Handshake PIN in person after inspecting your item.';
  } else if (/\b(tag|qr|prevent|protect)\b/i.test(lower)) {
    reply =
      'Safe-Return Smart QR Tags protect valuables before they go missing. Print an offline vector SVG tag with a privacy-masked code (like FND-8M2K4)—anyone who finds your item can send an anonymous location ping without ever seeing your phone or email.';
  } else if (matchedCandidates.length > 0) {
    const top = matchedCandidates[0];
    reply = `I scanned the live FindIt AI catalog and spotted ${matchedCandidates.length} potential match${matchedCandidates.length === 1 ? '' : 'es'}, led by "${top.itemName}" near ${top.location} (${top.similarityScore}% similarity). You can inspect it below or pre-fill your ${reportType} report to trigger official ownership verification.`;
    privacyTip = 'Keep hidden serial numbers or interior marks private—save them for the ownership verification quiz.';
  } else if (/\b(how|verify|verification|recover|match)\b/i.test(lower)) {
    reply =
      'FindIt AI evaluates descriptions, categories, visual traits, location proximity, and timestamps into a weighted 0–100 confidence score. A high score never grants automatic pickup—ownership must be verified with questions based on withheld details first.';
  } else if (missingFields.length > 0) {
    reply = `I've captured the details for your ${reportType} report${extracted.itemName ? ` (${extracted.itemName})` : ''}. To maximize matching accuracy, could you also share: ${missingFields.join(', ')}? You can click "Pre-Fill Report" anytime.`;
  } else {
    reply = `Great — I have enough details to pre-fill your ${reportType} item report for "${extracted.itemName}" near ${extracted.location}. Click "Pre-Fill Report" below, then add a private detail only the true owner would know.`;
    privacyTip = 'Never include home addresses, full phone numbers, or sensitive ID numbers in public descriptions.';
  }

  return {
    reply,
    extractedFields: extracted,
    missingFields,
    matchedCandidates,
    suggestedActions,
    privacyTip,
    aiSource: 'deterministic-fallback',
  };
}

export async function assistantChatService(
  message: string,
  history: Array<{ role: string; content: string }>,
  context?: AssistantLiveContext
): Promise<EnhancedAssistantReply> {
  const ai = createGeminiClient();
  const parsedImage = parseDataUrlImage(context?.imageDataUrl);
  if (!ai) {
    return deterministicAssistantReply(message, history, context);
  }

  try {
    const conversationContext = history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'Detective'}: ${String(m.content).slice(0, 400)}`)
      .join('\n');

    const visibleMatchesSummary = (context?.visibleMatches || [])
      .slice(0, 5)
      .map(
        (m) =>
          `- ${m.investigationId}: ${m.confidenceScore}% confidence (${m.confidenceTier}), verification=${m.verificationStatus}`
      )
      .join('\n');

    const catalogPreview = [...(context?.foundItems || []), ...(context?.lostItems || [])]
      .filter((r) => r.visibility === 'public')
      .slice(0, 10)
      .map(
        (r) =>
          `- [${r.reportType.toUpperCase()} ${r.reportId}] ${r.itemName} (${r.category}, ${r.color || 'unspecified'}, ${r.brand || 'unbranded'}) near ${r.location}, ${r.city} on ${r.eventDate}`
      )
      .join('\n');

    const prompt = `You are the FindIt AI Detective Co-Pilot inside a privacy-first Lost & Found platform.
You know every platform capability: AI Weighted Matching, Forensic Trait Evidence Matrix, Ownership Verification Quiz, AI Detective Re-Trace Playbook & Printable Poster, Safe-Return Smart QR Tags, and Dual-PIN Safe Handoff Escrow.

CRITICAL SECURITY RULES:
- Never promise ownership based on AI confidence alone; ownership verification is mandatory.
- Never invent or ask for passwords, full credit card numbers, or government ID numbers.

LIVE USER CONTEXT (${context?.actorName || 'Member'}):
Active Investigations:
${visibleMatchesSummary || '(none yet)'}

Public Privacy-Safe Catalog Sample:
${catalogPreview || '(empty)'}

Recent Conversation:
${conversationContext || '(first message)'}
User: ${message.trim()}${parsedImage ? '\n[User also attached a photo of the item — inspect it carefully to extract itemName, category, brand, color, and visible distinguishingFeatures!]' : ''}

Instructions:
1. Give a sharp, warm, actionable response (2–3 concise sentences). If an item in the public catalog looks promising, mention it by name and location!
2. Extract structured form fields (reportType: "lost" | "found", itemName, category from [${ITEM_CATEGORIES.join(', ')}], brand, color, description, distinguishingFeatures, eventDate YYYY-MM-DD if stated, location, city).
3. List up to 4 helpful missingFields if they are preparing a report (or [] if just asking a question).
4. Include an optional 1-sentence privacyTip when relevant.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (parsedImage) {
      parts.push({ inlineData: parsedImage });
    }
    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            privacyTip: { type: Type.STRING },
            extractedFields: {
              type: Type.OBJECT,
              properties: {
                reportType: { type: Type.STRING },
                itemName: { type: Type.STRING },
                category: { type: Type.STRING },
                brand: { type: Type.STRING },
                color: { type: Type.STRING },
                description: { type: Type.STRING },
                distinguishingFeatures: { type: Type.STRING },
                eventDate: { type: Type.STRING },
                location: { type: Type.STRING },
                city: { type: Type.STRING },
              },
            },
            missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['reply', 'missingFields'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const ef = parsed.extractedFields || {};
    const cleanedFields: AssistantDraftFields = {
      reportType: ef.reportType === 'found' ? 'found' : ef.reportType === 'lost' ? 'lost' : undefined,
      itemName: ef.itemName ? String(ef.itemName).slice(0, 120) : undefined,
      category: ITEM_CATEGORIES.includes(ef.category as ItemCategory) ? (ef.category as ItemCategory) : undefined,
      brand: ef.brand ? String(ef.brand).slice(0, 80) : undefined,
      color: ef.color ? String(ef.color).slice(0, 50) : undefined,
      description: ef.description ? String(ef.description).slice(0, 600) : undefined,
      distinguishingFeatures: ef.distinguishingFeatures ? String(ef.distinguishingFeatures).slice(0, 300) : undefined,
      eventDate: ef.eventDate ? String(ef.eventDate).slice(0, 20) : undefined,
      location: ef.location ? String(ef.location).slice(0, 140) : undefined,
      city: ef.city ? String(ef.city).slice(0, 80) : undefined,
      imageDataUrl: parsedImage ? context?.imageDataUrl : undefined,
    };

    const matchedCandidates = searchCatalogForAssistant({
      query: message,
      extracted: cleanedFields,
      lostItems: context?.lostItems || [],
      foundItems: context?.foundItems || [],
      matches: context?.visibleMatches || [],
    });

    const suggestedActions = buildAssistantActions({
      query: message,
      extracted: cleanedFields,
      matchedCandidates,
      visibleMatches: context?.visibleMatches || [],
    });

    return {
      reply: String(parsed.reply || 'Tell me more about your item so I can help fill your report.').slice(0, 1000),
      extractedFields: cleanedFields,
      missingFields: Array.isArray(parsed.missingFields)
        ? parsed.missingFields.map((f: unknown) => String(f).slice(0, 60)).slice(0, 6)
        : [],
      matchedCandidates,
      suggestedActions,
      privacyTip: parsed.privacyTip ? String(parsed.privacyTip).slice(0, 220) : undefined,
      aiSource: 'gemini-live',
    };
  } catch (err) {
    console.error('Gemini assistant fallback triggered:', err instanceof Error ? err.message : err);
    return deterministicAssistantReply(message, history, context);
  }
}

export async function generateRetracePlanService(item: ItemReport): Promise<RetracePlan> {
  const ai = createGeminiClient();
  if (!ai) {
    return buildFallbackRetracePlan(item);
  }

  try {
    const prompt = `You are FindIt AI's Field Recovery Strategist.
Create a practical, localized "Detective Re-Trace Plan" for a person who just lost this item.
Item: ${item.itemName} (${item.category}), ${item.color} ${item.brand}
Description: ${item.description.slice(0, 500)}
Last seen: ${item.location}, ${item.city} on ${item.eventDate} ${item.eventTime}

Return JSON with:
- summary: 1 crisp encouraging sentence.
- hotspots: exactly 3 prioritized physical places/desks to check (place, reason, priority: "high" | "medium", windowHint like "Check within 2 hours").
- checklist: 4 concrete, privacy-safe action items (never advise putting phone numbers or serial numbers on public flyers).`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            hotspots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  place: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  windowHint: { type: Type.STRING },
                },
                required: ['place', 'reason', 'priority', 'windowHint'],
              },
            },
            checklist: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['summary', 'hotspots', 'checklist'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const hotspots = Array.isArray(parsed.hotspots) && parsed.hotspots.length > 0
      ? parsed.hotspots.slice(0, 4).map((h: Record<string, unknown>) => ({
          place: String(h.place || 'Nearest reception desk').slice(0, 140),
          reason: String(h.reason || 'High probability of turned-in items.').slice(0, 260),
          priority: h.priority === 'medium' ? ('medium' as const) : ('high' as const),
          windowHint: String(h.windowHint || 'Check today').slice(0, 48),
        }))
      : buildFallbackRetracePlan(item).hotspots;

    const checklist = Array.isArray(parsed.checklist) && parsed.checklist.length > 0
      ? parsed.checklist.slice(0, 5).map((c: unknown) => String(c).slice(0, 220))
      : buildFallbackRetracePlan(item).checklist;

    return {
      summary: String(parsed.summary || buildFallbackRetracePlan(item).summary).slice(0, 320),
      hotspots,
      checklist,
      aiSource: 'gemini-live',
    };
  } catch (err) {
    console.error('Gemini retrace-plan fallback triggered:', err instanceof Error ? err.message : err);
    return buildFallbackRetracePlan(item);
  }
}
