import express, { type Request, type Response, type Router } from 'express';
import {
  detectPotentialDuplicates,
  findMatchesForReport,
  validateItemReportInput,
} from '../src/lib/matchingEngine';
import {
  advanceRecoveryCase,
  generateCaseCode,
  getStageMeta,
  RECOVERY_STAGES,
} from '../src/lib/workflow';
import type {
  ContactPreference,
  ItemCategory,
  ItemReport,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
  RecoveryCase,
  RecoveryStatus,
  SmartTagRecord,
  VerificationRecord,
} from '../src/types/findit';
import { ITEM_CATEGORIES } from '../src/types/findit';
import {
  generateHandoffPin,
  generateSmartTagCode,
  verifyHandoffPinInput,
} from '../src/lib/detectiveExtras';
import {
  analyzeItemService,
  assistantChatService,
  createGeminiClient,
  evaluateVerificationService,
  explainMatchService,
  GEMINI_MODEL,
  generateRetracePlanService,
  generateVerificationQuestionsService,
  isSafeStoredImageUrl,
  parseDataUrlImage,
} from './aiService';
import { canAdminActOnRecord, resolveRequestActor, type RequestActor } from './auth';
import type { FindItBackendStore } from './store';

const VALID_RECOVERY_STATUSES = new Set<string>(RECOVERY_STAGES.map((s) => s.status));
const VALID_CONTACT_PREFS = new Set<ContactPreference>(['in_app', 'email_relay', 'campus_desk']);

async function requireActor(
  req: Request,
  res: Response,
  store: FindItBackendStore
): Promise<RequestActor | null> {
  const actor = await resolveRequestActor(req, (uid) => store.lookupUserRole(uid));
  if (!actor) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return null;
  }
  return actor;
}

function canParticipateInMatch(actor: RequestActor, match: MatchRecord): boolean {
  if (match.lostOwnerId === actor.userId || match.foundOwnerId === actor.userId) return true;
  if (canAdminActOnRecord(actor, match.isDemo)) return true;
  // Allow demo personas to interactively test seeded demo cases
  if (actor.isDemo && match.isDemo) return true;
  return false;
}

export function createApiRouter(store: FindItBackendStore, isProd: boolean): Router {
  const router = express.Router();

  // Health check for Cloud Run & uptime monitoring
  router.get('/health', (_req, res) => {
    const ai = createGeminiClient();
    const state = store.getState();
    res.json({
      status: 'ok',
      service: 'findit-ai',
      geminiConfigured: Boolean(ai),
      model: GEMINI_MODEL,
      backendPersistence: 'active',
      counts: {
        lostItems: state.lostItems.length,
        foundItems: state.foundItems.length,
        matches: state.matches.length,
        recoveryCases: state.recoveryCases.length,
      },
      environment: isProd ? 'production' : 'development',
      timestamp: new Date().toISOString(),
    });
  });

  // ---------------------------------------------------------------------------
  // BOOTSTRAP & DOMAIN REST API
  // ---------------------------------------------------------------------------

  // Full role-scoped bootstrap payload
  router.get('/bootstrap', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;
    res.json(store.buildBootstrapPayload(actor));
  });

  // List public/accessible reports with optional filters
  router.get('/reports', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const payload = store.buildBootstrapPayload(actor);
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';

    const combined =
      type === 'lost'
        ? payload.lostItems
        : type === 'found'
          ? payload.foundItems
          : [...payload.lostItems, ...payload.foundItems];

    const filtered = combined.filter((r) => {
      if (category !== 'all' && r.category !== category) return false;
      if (city && !r.city.toLowerCase().includes(city)) return false;
      return true;
    });

    res.json({ reports: filtered });
  });

  // Create a Lost or Found report + AI analysis + duplicate screening + autonomous matching
  router.post('/reports', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const body = req.body ?? {};
    const reportType = body.reportType === 'found' ? 'found' : body.reportType === 'lost' ? 'lost' : null;
    if (!reportType) {
      res.status(400).json({ error: 'reportType must be "lost" or "found".' });
      return;
    }

    const rawImages = Array.isArray(body.imageUrls) ? body.imageUrls : [];
    const safeImages = rawImages.filter(isSafeStoredImageUrl).slice(0, 5);
    if (rawImages.length > 0 && safeImages.length === 0) {
      res.status(400).json({ error: 'Uploaded images must be valid JPEG, PNG, or WebP files (max 5 MB).' });
      return;
    }

    const category: ItemCategory = ITEM_CATEGORIES.includes(body.category as ItemCategory)
      ? (body.category as ItemCategory)
      : 'Other';

    const validation = validateItemReportInput({
      itemName: typeof body.itemName === 'string' ? body.itemName : '',
      category,
      description: typeof body.description === 'string' ? body.description : '',
      eventDate: typeof body.eventDate === 'string' ? body.eventDate : '',
      location: typeof body.location === 'string' ? body.location : '',
      city: typeof body.city === 'string' ? body.city : '',
      brand: typeof body.brand === 'string' ? body.brand : '',
      color: typeof body.color === 'string' ? body.color : '',
      distinguishingFeatures:
        typeof body.distinguishingFeatures === 'string' ? body.distinguishingFeatures : '',
      privateIdentifyingDetails:
        typeof body.privateIdentifyingDetails === 'string' ? body.privateIdentifyingDetails : '',
      imageUrls: safeImages,
    });

    if (!validation.valid) {
      res.status(400).json({
        error: Object.values(validation.errors)[0] || 'Please fix the highlighted fields.',
        errors: validation.errors,
      });
      return;
    }

    const firstImage = safeImages[0];
    const analysis = await analyzeItemService({
      itemName: String(body.itemName).trim(),
      description: String(body.description).trim(),
      category,
      brand: typeof body.brand === 'string' ? body.brand.trim() : '',
      color: typeof body.color === 'string' ? body.color.trim() : '',
      imageDataUrl: firstImage?.startsWith('data:image/') ? firstImage : undefined,
    });

    const now = new Date().toISOString();
    const reportId = `${reportType}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const contactPreference: ContactPreference = VALID_CONTACT_PREFS.has(body.contactPreference)
      ? (body.contactPreference as ContactPreference)
      : 'in_app';

    const newReport: ItemReport = {
      reportId,
      reportType,
      userId: actor.userId,
      reporterName: actor.name,
      itemName: String(body.itemName).trim().slice(0, 140),
      category,
      description: String(body.description).trim().slice(0, 2000),
      imageUrls: safeImages,
      brand: (typeof body.brand === 'string' ? body.brand.trim() : '') || analysis.brand,
      color: (typeof body.color === 'string' ? body.color.trim() : '') || analysis.color,
      distinguishingFeatures:
        typeof body.distinguishingFeatures === 'string'
          ? body.distinguishingFeatures.trim().slice(0, 600)
          : '',
      privateIdentifyingDetails:
        typeof body.privateIdentifyingDetails === 'string'
          ? body.privateIdentifyingDetails.trim().slice(0, 1000)
          : '',
      safeStorageNotes:
        reportType === 'found' && typeof body.safeStorageNotes === 'string'
          ? body.safeStorageNotes.trim().slice(0, 500)
          : undefined,
      eventDate: String(body.eventDate).trim().slice(0, 32),
      eventTime: typeof body.eventTime === 'string' ? body.eventTime.trim().slice(0, 32) : '',
      location: String(body.location).trim().slice(0, 200),
      city: String(body.city).trim().slice(0, 100),
      approxLat: Number.isFinite(Number(body.approxLat)) ? Number(body.approxLat) : 0,
      approxLng: Number.isFinite(Number(body.approxLng)) ? Number(body.approxLng) : 0,
      contactPreference,
      itemCustodyStatus:
        reportType === 'found' && typeof body.itemCustodyStatus === 'string'
          ? body.itemCustodyStatus.trim().slice(0, 80)
          : undefined,
      status: 'ai_analysis_in_progress',
      visibility: 'public',
      isDemo: actor.isDemo,
      aiExtractedSummary: analysis.summary,
      aiVisualTags: analysis.visualTags,
      aiSource: analysis.aiSource,
      createdAt: now,
      updatedAt: now,
    };

    const state = store.getState();
    const sameTypePool = reportType === 'lost' ? state.lostItems : state.foundItems;
    const oppositePool = reportType === 'lost' ? state.foundItems : state.lostItems;

    const duplicates = detectPotentialDuplicates(newReport, sameTypePool);
    let duplicateModItem: ModerationItem | null = null;
    if (duplicates.length > 0) {
      newReport.isDuplicateOf = duplicates[0].existingReportId;
      duplicateModItem = {
        itemId: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        targetType: reportType === 'lost' ? 'lost_item' : 'found_item',
        targetId: reportId,
        category: 'duplicate',
        reason: duplicates[0].reason,
        reportedBy: actor.userId,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
    }

    const candidateMatches = findMatchesForReport(newReport, oppositePool, 28);
    const enrichedMatches: MatchRecord[] = await Promise.all(
      candidateMatches.slice(0, 4).map(async (m, idx) => {
        const enriched: MatchRecord = { ...m, isDemo: actor.isDemo };
        if (idx > 1) return enriched;
        const lostObj =
          reportType === 'lost' ? newReport : oppositePool.find((r) => r.reportId === m.lostReportId);
        const foundObj =
          reportType === 'found' ? newReport : oppositePool.find((r) => r.reportId === m.foundReportId);
        if (!lostObj || !foundObj) return enriched;
        const aiMatch = await explainMatchService(lostObj, foundObj);
        return {
          ...enriched,
          confidenceScore: aiMatch.confidenceScore,
          confidenceTier: aiMatch.confidenceTier,
          matchingFactors: aiMatch.matchingFactors,
          explanation: aiMatch.explanation,
          recommendedAction: aiMatch.recommendedAction,
          aiSource: aiMatch.aiSource,
        };
      })
    );

    newReport.status = enrichedMatches.length > 0 ? 'potential_match_found' : 'report_submitted';

    const createdNotifications: NotificationRecord[] = [];
    if (enrichedMatches.length > 0) {
      const topMatch = enrichedMatches[0];
      const notifType =
        topMatch.confidenceTier === 'high' ? 'high_confidence_match' : 'potential_match';

      createdNotifications.push({
        notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: actor.userId,
        title:
          topMatch.confidenceTier === 'high'
            ? `High-Confidence Match (${topMatch.confidenceScore}%) — ${newReport.itemName}`
            : `Potential Match Found (${topMatch.confidenceScore}%) — ${newReport.itemName}`,
        message: `FindIt AI identified ${enrichedMatches.length} candidate match${enrichedMatches.length > 1 ? 'es' : ''}. Start ownership verification to confirm.`,
        type: notifType,
        relatedMatchId: topMatch.matchId,
        read: false,
        createdAt: now,
      });

      const counterpartId =
        reportType === 'lost' ? topMatch.foundOwnerId : topMatch.lostOwnerId;
      if (counterpartId !== actor.userId) {
        createdNotifications.push({
          notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: counterpartId,
          title: `New Match Candidate (${topMatch.confidenceScore}%)`,
          message: `A newly submitted ${reportType} report (${newReport.itemName}) matched one of your listings.`,
          type: notifType,
          relatedMatchId: topMatch.matchId,
          read: false,
          createdAt: now,
        });
      }
    }

    store.commit((draft) => {
      if (reportType === 'lost') {
        draft.lostItems.unshift(newReport);
      } else {
        draft.foundItems.unshift(newReport);
      }
      if (duplicateModItem) {
        draft.moderationQueue.unshift(duplicateModItem);
      }
      if (enrichedMatches.length > 0) {
        const existingIds = new Set(draft.matches.map((m) => m.matchId));
        const fresh = enrichedMatches.filter((m) => !existingIds.has(m.matchId));
        draft.matches.unshift(...fresh);
      }
      if (createdNotifications.length > 0) {
        draft.notifications.unshift(...createdNotifications);
      }
    });

    res.status(201).json({
      report: store.sanitizeReportForCaller(newReport, actor),
      matchesFound: enrichedMatches,
      duplicatesFlagged: duplicates.length,
      moderationItem: duplicateModItem,
      notifications: createdNotifications,
    });
  });

  // Admin: update report visibility
  router.patch('/reports/:reportType/:reportId/visibility', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const reportType = req.params.reportType === 'found' ? 'found' : req.params.reportType === 'lost' ? 'lost' : null;
    const reportId = req.params.reportId;
    const visibility = req.body?.visibility;

    if (!reportType || !['public', 'flagged', 'archived'].includes(visibility)) {
      res.status(400).json({ error: 'Invalid reportType or visibility value.' });
      return;
    }

    const existing = store.findReport(reportId, reportType);
    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    if (!canAdminActOnRecord(actor, existing.isDemo)) {
      res.status(403).json({ error: 'Admin privileges required to update report visibility.' });
      return;
    }

    const now = new Date().toISOString();
    let updated: ItemReport | undefined;
    store.commit((draft) => {
      const list = reportType === 'lost' ? draft.lostItems : draft.foundItems;
      const target = list.find((r) => r.reportId === reportId);
      if (target) {
        target.visibility = visibility;
        target.updatedAt = now;
        updated = target;
      }
    });

    res.json({ report: updated ? store.sanitizeReportForCaller(updated, actor) : null });
  });

  // Flag a suspicious or duplicate report
  router.post('/reports/:reportType/:reportId/flag', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const reportType = req.params.reportType === 'found' ? 'found' : req.params.reportType === 'lost' ? 'lost' : null;
    const reportId = req.params.reportId;
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 600)
        : 'Flagged for suspicious or duplicate review.';

    if (!reportType) {
      res.status(400).json({ error: 'Invalid reportType.' });
      return;
    }

    const existing = store.findReport(reportId, reportType);
    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const now = new Date().toISOString();
    const modItem: ModerationItem = {
      itemId: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      targetType: reportType === 'lost' ? 'lost_item' : 'found_item',
      targetId: reportId,
      category: 'suspicious',
      reason,
      reportedBy: actor.userId,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };

    const allowVisibilityChange = canAdminActOnRecord(actor, existing.isDemo);
    let updatedReport: ItemReport = existing;

    store.commit((draft) => {
      draft.moderationQueue.unshift(modItem);
      if (allowVisibilityChange) {
        const list = reportType === 'lost' ? draft.lostItems : draft.foundItems;
        const target = list.find((r) => r.reportId === reportId);
        if (target) {
          target.visibility = 'flagged';
          target.updatedAt = now;
          updatedReport = target;
        }
      }
    });

    res.status(201).json({
      moderationItem: modItem,
      report: store.sanitizeReportForCaller(updatedReport, actor),
    });
  });

  // Start ownership verification (uses server-held withheld details; never exposes them)
  router.post('/verifications/start', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const matchId = typeof req.body?.matchId === 'string' ? req.body.matchId.trim() : '';
    if (!matchId) {
      res.status(400).json({ error: 'matchId is required.' });
      return;
    }

    const state = store.getState();
    const existing = state.verifications.find((v) => v.matchId === matchId);
    const match = state.matches.find((m) => m.matchId === matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (!canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to access this match.' });
      return;
    }
    if (existing) {
      const recCase = state.recoveryCases.find((c) => c.matchId === matchId) || null;
      res.json({ verification: existing, match, recoveryCase: recCase, notification: null });
      return;
    }

    const foundItem = state.foundItems.find((f) => f.reportId === match.foundReportId);
    const lostItem = state.lostItems.find((l) => l.reportId === match.lostReportId);
    if (!foundItem) {
      res.status(404).json({ error: 'Associated found item could not be located.' });
      return;
    }

    const generated = await generateVerificationQuestionsService(
      foundItem,
      lostItem,
      foundItem.privateIdentifyingDetails || foundItem.distinguishingFeatures
    );

    const now = new Date().toISOString();
    const record: VerificationRecord = {
      verificationId: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      matchId,
      claimantId: match.lostOwnerId,
      finderId: match.foundOwnerId,
      questions: generated.questions,
      submittedAnswers: [],
      assessmentScore: null,
      assessmentReasoning: 'Awaiting claimant answers to verify against withheld item details.',
      reviewStatus: 'pending_answers',
      aiSource: generated.aiSource,
      createdAt: now,
      updatedAt: now,
    };

    const notification: NotificationRecord = {
      notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: match.lostOwnerId,
      title: 'Ownership Verification Questions Ready',
      message: `Answer ${generated.questions.length} questions for ${foundItem.itemName} to confirm ownership.`,
      type: 'verification_request',
      relatedMatchId: matchId,
      read: false,
      createdAt: now,
    };

    let updatedMatch: MatchRecord = match;
    let updatedCase: RecoveryCase | null = null;

    store.commit((draft) => {
      draft.verifications.unshift(record);
      const m = draft.matches.find((x) => x.matchId === matchId);
      if (m) {
        m.verificationStatus = 'questions_sent';
        m.updatedAt = now;
        updatedMatch = m;
      }

      let recCase = draft.recoveryCases.find((c) => c.matchId === matchId);
      if (!recCase) {
        recCase = {
          recoveryId: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          caseCode: generateCaseCode(matchId),
          matchId,
          lostOwnerId: match.lostOwnerId,
          foundOwnerId: match.foundOwnerId,
          status: 'potential_match_found',
          handoffMethod: 'In-app safe public handoff (unlocked once ownership is verified)',
          timeline: [
            {
              id: `evt_${Date.now()}`,
              status: 'potential_match_found',
              title: 'Recovery Case Opened',
              description: `Case initialized from AI investigation ${match.investigationId}.`,
              actor: 'FindIt AI Agent',
              timestamp: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        draft.recoveryCases.unshift(recCase);
      }

      if (recCase.status === 'potential_match_found') {
        const next = advanceRecoveryCase(
          recCase,
          'ownership_verification_pending',
          'FindIt AI Agent',
          `Generated ${generated.questions.length} ownership verification questions.`,
          'admin'
        );
        const idx = draft.recoveryCases.findIndex((c) => c.recoveryId === recCase!.recoveryId);
        if (idx >= 0) draft.recoveryCases[idx] = next;
        updatedCase = next;
      } else {
        updatedCase = recCase;
      }

      draft.notifications.unshift(notification);
    });

    res.status(201).json({
      verification: record,
      match: updatedMatch,
      recoveryCase: updatedCase,
      notification,
    });
  });

  // Submit claimant answers — evaluated strictly against server-held privateIdentifyingDetails
  router.post('/verifications/:verificationId/submit', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { verificationId } = req.params;
    const answers: string[] | null = Array.isArray(req.body?.answers)
      ? req.body.answers.map((a: unknown) => String(a ?? '').trim().slice(0, 500))
      : null;

    if (!answers || answers.length === 0 || answers.some((a: string) => a.length < 2)) {
      res.status(400).json({ error: 'Please answer every verification question before submitting.' });
      return;
    }

    const state = store.getState();
    const target = state.verifications.find((v) => v.verificationId === verificationId);
    if (!target) {
      res.status(404).json({ error: 'Verification session not found.' });
      return;
    }

    const match = state.matches.find((m) => m.matchId === target.matchId);
    if (!match || !canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to submit answers for this verification.' });
      return;
    }

    const foundItem = state.foundItems.find((f) => f.reportId === match.foundReportId);
    if (!foundItem) {
      res.status(404).json({ error: 'Associated found item not found.' });
      return;
    }

    const result = await evaluateVerificationService(
      target.questions,
      answers,
      foundItem,
      foundItem.privateIdentifyingDetails || foundItem.distinguishingFeatures
    );

    const now = new Date().toISOString();
    const updatedRecord: VerificationRecord = {
      ...target,
      submittedAnswers: answers,
      assessmentScore: result.score,
      assessmentReasoning: result.reasoning,
      reviewStatus: result.verdict,
      aiSource: result.aiSource,
      updatedAt: now,
    };

    const nextMatchVerStatus =
      result.verdict === 'verified'
        ? 'verified'
        : result.verdict === 'needs_admin_review'
          ? 'under_review'
          : 'rejected';

    let updatedMatch: MatchRecord = { ...match, verificationStatus: nextMatchVerStatus, updatedAt: now };
    let updatedCase: RecoveryCase | null = null;
    let modItem: ModerationItem | null = null;
    let notification: NotificationRecord;

    if (result.verdict === 'needs_admin_review') {
      modItem = {
        itemId: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        targetType: 'verification',
        targetId: verificationId,
        category: 'uncertain_verification',
        reason: `Uncertain verification (${result.score}/100) for match ${match.investigationId}. Manual admin confirmation required before authorizing pickup.`,
        reportedBy: actor.userId,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      notification = {
        notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: actor.userId,
        title: 'Verification Routed for Admin Review',
        message: `Score ${result.score}/100 requires human review before recovery authorization.`,
        type: 'admin_review_required',
        relatedMatchId: match.matchId,
        read: false,
        createdAt: now,
      };
    } else if (result.verdict === 'verified') {
      notification = {
        notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: actor.userId,
        title: `Ownership Verified — ${foundItem.itemName}`,
        message: `Verification passed (${result.score}/100). Safe recovery coordination is now unlocked.`,
        type: 'verification_completed',
        relatedMatchId: match.matchId,
        read: false,
        createdAt: now,
      };
    } else {
      notification = {
        notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: actor.userId,
        title: 'Ownership Verification Not Approved',
        message: `Submitted details did not match withheld attributes (${result.score}/100). You may contact an admin if you believe this is an error.`,
        type: 'verification_completed',
        relatedMatchId: match.matchId,
        read: false,
        createdAt: now,
      };
    }

    store.commit((draft) => {
      const vIdx = draft.verifications.findIndex((v) => v.verificationId === verificationId);
      if (vIdx >= 0) draft.verifications[vIdx] = updatedRecord;

      const mIdx = draft.matches.findIndex((m) => m.matchId === match.matchId);
      if (mIdx >= 0) {
        draft.matches[mIdx] = {
          ...draft.matches[mIdx],
          verificationStatus: nextMatchVerStatus,
          updatedAt: now,
        };
        updatedMatch = draft.matches[mIdx];
      }

      let recCase = draft.recoveryCases.find((c) => c.matchId === match.matchId);
      if (!recCase) {
        recCase = {
          recoveryId: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          caseCode: generateCaseCode(match.matchId),
          matchId: match.matchId,
          lostOwnerId: match.lostOwnerId,
          foundOwnerId: match.foundOwnerId,
          status: 'potential_match_found',
          handoffMethod: 'In-app safe public handoff (unlocked once ownership is verified)',
          timeline: [
            {
              id: `evt_${Date.now()}`,
              status: 'potential_match_found',
              title: 'Recovery Case Opened',
              description: `Case initialized from AI investigation ${match.investigationId}.`,
              actor: 'FindIt AI Agent',
              timestamp: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        draft.recoveryCases.unshift(recCase);
      }

      const nextCaseStatus: RecoveryStatus =
        result.verdict === 'verified' ? 'ownership_verified' : 'verification_under_review';
      const advanced = advanceRecoveryCase(
        recCase,
        nextCaseStatus,
        'FindIt AI Assessor',
        `Assessment score ${result.score}/100 (${result.verdict.replace(/_/g, ' ')}). ${result.reasoning}`,
        'admin'
      );
      if (result.verdict === 'verified' && !advanced.handoffPin) {
        advanced.handoffPin = generateHandoffPin(advanced.recoveryId, advanced.caseCode);
        advanced.handoffPinVerified = false;
      }
      const cIdx = draft.recoveryCases.findIndex((c) => c.recoveryId === recCase!.recoveryId);
      if (cIdx >= 0) draft.recoveryCases[cIdx] = advanced;
      updatedCase = advanced;

      if (modItem) draft.moderationQueue.unshift(modItem);
      draft.notifications.unshift(notification);
    });

    res.json({
      verification: updatedRecord,
      match: updatedMatch,
      recoveryCase: updatedCase,
      moderationItem: modItem,
      notification,
    });
  });

  // Create or get a recovery case for a match
  router.post('/recovery-cases', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const matchId = typeof req.body?.matchId === 'string' ? req.body.matchId.trim() : '';
    const state = store.getState();
    const match = state.matches.find((m) => m.matchId === matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (!canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to open a recovery case for this match.' });
      return;
    }

    const existing = state.recoveryCases.find((c) => c.matchId === matchId);
    if (existing) {
      res.json({ recoveryCase: existing });
      return;
    }

    const now = new Date().toISOString();
    const created: RecoveryCase = {
      recoveryId: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      caseCode: generateCaseCode(matchId),
      matchId,
      lostOwnerId: match.lostOwnerId,
      foundOwnerId: match.foundOwnerId,
      status: 'potential_match_found',
      handoffMethod: 'In-app safe public handoff (unlocked once ownership is verified)',
      timeline: [
        {
          id: `evt_${Date.now()}`,
          status: 'potential_match_found',
          title: 'Recovery Case Opened',
          description: `Case initialized from AI investigation ${match.investigationId}.`,
          actor: 'FindIt AI Agent',
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    store.commit((draft) => {
      draft.recoveryCases.unshift(created);
    });

    res.status(201).json({ recoveryCase: created });
  });

  // Advance a recovery case along the 9-stage workflow
  router.patch('/recovery-cases/:recoveryId/advance', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { recoveryId } = req.params;
    const nextStatus = req.body?.nextStatus;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
    const handoffMethod =
      typeof req.body?.handoffMethod === 'string' ? req.body.handoffMethod.trim().slice(0, 200) : undefined;

    if (typeof nextStatus !== 'string' || !VALID_RECOVERY_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid recovery status.' });
      return;
    }

    const state = store.getState();
    const target = state.recoveryCases.find((c) => c.recoveryId === recoveryId);
    if (!target) {
      res.status(404).json({ error: 'Recovery case not found.' });
      return;
    }

    const match = state.matches.find((m) => m.matchId === target.matchId);
    if (match && !canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to update this recovery case.' });
      return;
    }

    let updated: RecoveryCase;
    try {
      updated = advanceRecoveryCase(
        target,
        nextStatus as RecoveryStatus,
        actor.name,
        note,
        actor.role
      );
      if (handoffMethod) {
        updated.handoffMethod = handoffMethod;
      }
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to advance workflow.' });
      return;
    }

    const stage = getStageMeta(nextStatus as RecoveryStatus);
    const now = new Date().toISOString();
    const notification: NotificationRecord = {
      notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: actor.userId,
      title: `Case ${updated.caseCode}: ${stage.label}`,
      message: note || stage.description,
      type: 'recovery_update',
      relatedMatchId: updated.matchId,
      read: false,
      createdAt: now,
    };

    store.commit((draft) => {
      const idx = draft.recoveryCases.findIndex((c) => c.recoveryId === recoveryId);
      if (idx >= 0) draft.recoveryCases[idx] = updated;

      if (match) {
        const lost = draft.lostItems.find((l) => l.reportId === match.lostReportId);
        if (lost) {
          lost.status = nextStatus as RecoveryStatus;
          lost.updatedAt = now;
        }
        const found = draft.foundItems.find((f) => f.reportId === match.foundReportId);
        if (found) {
          found.status = nextStatus as RecoveryStatus;
          found.updatedAt = now;
        }
      }
      draft.notifications.unshift(notification);
    });

    res.json({ recoveryCase: updated, notification });
  });

  // Send a secure match-specific message
  router.post('/matches/:matchId/messages', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { matchId } = req.params;
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (body.length < 1 || body.length > 1000) {
      res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
      return;
    }

    const match = store.getState().matches.find((m) => m.matchId === matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (!canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to message on this match.' });
      return;
    }

    const msg: MatchMessage = {
      messageId: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      matchId,
      senderId: actor.userId,
      senderName: actor.name,
      body,
      flagged: false,
      createdAt: new Date().toISOString(),
    };

    store.commit((draft) => {
      draft.messages.push(msg);
    });

    res.status(201).json({ message: msg });
  });

  // Flag a message for admin safety review
  router.post('/messages/:messageId/flag', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { messageId } = req.params;
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 600)
        : 'Message reported by participant for safety review.';

    const msg = store.getState().messages.find((m) => m.messageId === messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    const now = new Date().toISOString();
    const modItem: ModerationItem = {
      itemId: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      targetType: 'message',
      targetId: messageId,
      category: 'reported_message',
      reason,
      reportedBy: actor.userId,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };

    store.commit((draft) => {
      const target = draft.messages.find((m) => m.messageId === messageId);
      if (target) target.flagged = true;
      draft.moderationQueue.unshift(modItem);
    });

    res.status(201).json({ moderationItem: modItem });
  });

  // Mark notification(s) read
  router.patch('/notifications/:notificationId/read', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { notificationId } = req.params;
    store.commit((draft) => {
      const target = draft.notifications.find((n) => n.notificationId === notificationId);
      if (target && (target.userId === actor.userId || (actor.isDemo && target.userId.startsWith('demo_')))) {
        target.read = true;
      }
    });
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    store.commit((draft) => {
      for (const n of draft.notifications) {
        if (n.userId === actor.userId || (actor.isDemo && n.userId.startsWith('demo_'))) {
          n.read = true;
        }
      }
    });
    res.json({ ok: true });
  });

  // Admin: resolve moderation queue item
  router.post('/admin/moderation/:itemId/resolve', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { itemId } = req.params;
    const status = req.body?.status;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 600) : '';

    if (!['approved', 'rejected', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid resolution status.' });
      return;
    }

    const item = store.getState().moderationQueue.find((m) => m.itemId === itemId);
    if (!item) {
      res.status(404).json({ error: 'Moderation item not found.' });
      return;
    }

    const linkedReport = store.findReport(item.targetId);
    if (!canAdminActOnRecord(actor, linkedReport ? linkedReport.isDemo : true)) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }

    const now = new Date().toISOString();
    let updated: ModerationItem = item;
    store.commit((draft) => {
      const target = draft.moderationQueue.find((m) => m.itemId === itemId);
      if (target) {
        target.status = status;
        target.resolutionNotes = notes;
        target.resolvedBy = actor.userId;
        target.updatedAt = now;
        updated = target;
      }
    });

    res.json({ item: updated });
  });

  // Admin: review uncertain ownership verification
  router.post('/admin/verifications/:verificationId/review', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { verificationId } = req.params;
    const decision = req.body?.decision;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 600) : '';

    if (decision !== 'verified' && decision !== 'rejected') {
      res.status(400).json({ error: 'decision must be "verified" or "rejected".' });
      return;
    }

    const state = store.getState();
    const target = state.verifications.find((v) => v.verificationId === verificationId);
    if (!target) {
      res.status(404).json({ error: 'Verification record not found.' });
      return;
    }

    const match = state.matches.find((m) => m.matchId === target.matchId);
    if (!canAdminActOnRecord(actor, match ? match.isDemo : true)) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }

    const now = new Date().toISOString();
    let updatedVerification: VerificationRecord = target;
    let updatedMatch: MatchRecord | null = match || null;
    let updatedCase: RecoveryCase | null = null;

    const notification: NotificationRecord = {
      notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: target.claimantId,
      title: `Admin Verification Decision: ${decision === 'verified' ? 'Approved' : 'Rejected'}`,
      message: notes || `An administrator marked your verification as ${decision}.`,
      type: 'verification_completed',
      relatedMatchId: target.matchId,
      read: false,
      createdAt: now,
    };

    store.commit((draft) => {
      const v = draft.verifications.find((x) => x.verificationId === verificationId);
      if (v) {
        v.reviewStatus = decision;
        v.reviewedBy = actor.userId;
        v.assessmentReasoning = `${v.assessmentReasoning} [Admin Decision: ${notes || decision}]`;
        v.updatedAt = now;
        updatedVerification = v;
      }

      const m = draft.matches.find((x) => x.matchId === target.matchId);
      if (m) {
        m.verificationStatus = decision;
        m.updatedAt = now;
        updatedMatch = m;
      }

      if (decision === 'verified') {
        let recCase = draft.recoveryCases.find((c) => c.matchId === target.matchId);
        if (!recCase) {
          recCase = {
            recoveryId: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            caseCode: generateCaseCode(target.matchId),
            matchId: target.matchId,
            lostOwnerId: target.claimantId,
            foundOwnerId: target.finderId,
            status: 'potential_match_found',
            handoffMethod: 'In-app safe public handoff',
            timeline: [],
            createdAt: now,
            updatedAt: now,
          };
          draft.recoveryCases.unshift(recCase);
        }
        const advanced = advanceRecoveryCase(
          recCase,
          'ownership_verified',
          actor.name,
          notes || 'Admin approved ownership verification.',
          'admin'
        );
        const idx = draft.recoveryCases.findIndex((c) => c.recoveryId === recCase!.recoveryId);
        if (idx >= 0) draft.recoveryCases[idx] = advanced;
        updatedCase = advanced;
      }

      draft.notifications.unshift(notification);
    });

    res.json({
      verification: updatedVerification,
      match: updatedMatch,
      recoveryCase: updatedCase,
      notification,
    });
  });

  // ---------------------------------------------------------------------------
  // AI ENDPOINTS (Gemini Live + Deterministic Fallback)
  // ---------------------------------------------------------------------------

  router.post('/ai/analyze-item', async (req, res) => {
    const { itemName, description, category, brand, color, imageDataUrl } = req.body ?? {};
    if (typeof description !== 'string' || description.trim().length < 5 || description.length > 2500) {
      res.status(400).json({ error: 'Please provide a valid item description (5-2500 characters).' });
      return;
    }
    const result = await analyzeItemService({
      itemName,
      description,
      category,
      brand,
      color,
      imageDataUrl,
    });
    res.json(result);
  });

  router.post('/ai/match-explain', async (req, res) => {
    const { lostItem, foundItem } = req.body as { lostItem?: ItemReport; foundItem?: ItemReport };
    if (!lostItem || !foundItem) {
      res.status(400).json({ error: 'Both lostItem and foundItem are required.' });
      return;
    }
    const result = await explainMatchService(lostItem, foundItem);
    res.json(result);
  });

  router.post('/ai/verification/generate', async (req, res) => {
    const { foundItem, lostItem, withheldDetails } = req.body as {
      foundItem?: ItemReport;
      lostItem?: ItemReport;
      withheldDetails?: string;
    };
    if (!foundItem) {
      res.status(400).json({ error: 'foundItem is required to generate verification questions.' });
      return;
    }
    // Prefer server-stored withheld details if the report exists in backend store
    const stored = foundItem.reportId ? store.findReport(foundItem.reportId, 'found') : undefined;
    const result = await generateVerificationQuestionsService(
      stored || foundItem,
      lostItem,
      stored?.privateIdentifyingDetails || withheldDetails
    );
    res.json(result);
  });

  router.post('/ai/verification/evaluate', async (req, res) => {
    const { questions, answers, withheldDetails, foundItem } = req.body as {
      questions?: string[];
      answers?: string[];
      withheldDetails?: string;
      foundItem?: ItemReport;
    };
    if (!Array.isArray(questions) || !Array.isArray(answers) || !foundItem) {
      res.status(400).json({ error: 'questions, answers, and foundItem are required.' });
      return;
    }
    const stored = foundItem.reportId ? store.findReport(foundItem.reportId, 'found') : undefined;
    const result = await evaluateVerificationService(
      questions,
      answers,
      stored || foundItem,
      stored?.privateIdentifyingDetails || withheldDetails
    );
    res.json(result);
  });

  router.post('/ai/assistant', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { message, history = [], imageDataUrl } = req.body as {
      message?: string;
      history?: Array<{ role: string; content: string }>;
      imageDataUrl?: string;
    };
    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    const hasValidImage = typeof imageDataUrl === 'string' && parseDataUrlImage(imageDataUrl) !== null;

    if (imageDataUrl !== undefined && !hasValidImage) {
      res.status(400).json({ error: 'Uploaded photo must be a valid JPEG, PNG, or WebP image under 5MB.' });
      return;
    }

    if ((trimmedMessage.length < 1 && !hasValidImage) || trimmedMessage.length > 1500) {
      res.status(400).json({ error: 'Message must be between 1 and 1500 characters (or attach an item photo).' });
      return;
    }

    // Use buildBootstrapPayload so withheld private details and unauthorized matches are strictly stripped
    const scoped = store.buildBootstrapPayload(actor);
    const effectiveMessage = trimmedMessage || 'Analyze this attached item photo and help me create a report.';

    const result = await assistantChatService(
      effectiveMessage,
      Array.isArray(history) ? history : [],
      {
        actorName: actor.name,
        lostItems: scoped.lostItems,
        foundItems: scoped.foundItems,
        visibleMatches: scoped.matches,
        imageDataUrl: hasValidImage ? imageDataUrl : undefined,
      }
    );
    res.json(result);
  });

  // ---------------------------------------------------------------------------
  // UNIQUE AI DETECTIVE FEATURES: SMART QR TAGS, DUAL-PIN HANDOFF, RE-TRACE PLAN
  // ---------------------------------------------------------------------------

  // Create a proactive Safe-Return Smart QR Tag
  router.post('/smart-tags', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const body = req.body ?? {};
    const itemName = typeof body.itemName === 'string' ? body.itemName.trim() : '';
    const color = typeof body.color === 'string' ? body.color.trim().slice(0, 60) : '';
    const rewardNote =
      typeof body.rewardNote === 'string'
        ? body.rewardNote.trim().slice(0, 160)
        : 'Privacy-safe return — thank you for helping!';
    const safeInstructions =
      typeof body.safeInstructions === 'string'
        ? body.safeInstructions.trim().slice(0, 300)
        : 'Turn in to nearest reception/security desk or send a location ping here.';
    const category: ItemCategory = ITEM_CATEGORIES.includes(body.category as ItemCategory)
      ? (body.category as ItemCategory)
      : 'Other';

    if (itemName.length < 2 || itemName.length > 140) {
      res.status(400).json({ error: 'Item name must be between 2 and 140 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const aliasParts = actor.name.split(/\s+/);
    const maskedAlias =
      aliasParts.length > 1
        ? `${aliasParts[0]} ${aliasParts[1][0]}. (Verified Member)`
        : `${actor.name} (Verified Member)`;

    const tag: SmartTagRecord = {
      tagId: `tag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tagCode: generateSmartTagCode(),
      ownerId: actor.userId,
      ownerAlias: maskedAlias.slice(0, 80),
      itemName,
      category,
      color,
      rewardNote,
      safeInstructions,
      status: 'active',
      scanCount: 0,
      isDemo: actor.isDemo,
      createdAt: now,
    };

    store.commit((draft) => {
      draft.smartTags.unshift(tag);
    });

    res.status(201).json({ tag });
  });

  // Anonymous Finder Scan Ping — notifies owner without exposing personal contact info
  router.post('/smart-tags/scan', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const rawCode = typeof req.body?.tagCode === 'string' ? req.body.tagCode.trim().toUpperCase() : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 180) : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

    if (!/^FND-[A-Z0-9]{4,8}$/.test(rawCode)) {
      res.status(400).json({ error: 'Enter a valid Smart Tag code (for example, FND-8M2K4).' });
      return;
    }
    if (location.length < 3) {
      res.status(400).json({ error: 'Please share the approximate location where the item was found.' });
      return;
    }

    const existing = store.getState().smartTags.find((t) => t.tagCode.toUpperCase() === rawCode);
    if (!existing) {
      res.status(404).json({ error: `No active Smart Tag found with code ${rawCode}.` });
      return;
    }

    const now = new Date().toISOString();
    let updatedTag: SmartTagRecord = existing;
    const notification: NotificationRecord = {
      notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: existing.ownerId,
      title: `Smart Tag Scanned (${existing.tagCode}) — ${existing.itemName}`,
      message: `A finder scanned your tag near ${location}.${note ? ` Note: "${note}"` : ''}`,
      type: 'high_confidence_match',
      read: false,
      createdAt: now,
    };

    store.commit((draft) => {
      const t = draft.smartTags.find((x) => x.tagId === existing.tagId);
      if (t) {
        t.status = 'pinged';
        t.scanCount += 1;
        t.lastPingLocation = location;
        t.lastPingNote = note || 'Item found and held safely.';
        t.lastPingedAt = now;
        updatedTag = t;
      }
      draft.notifications.unshift(notification);
    });

    res.json({
      tag: updatedTag,
      notification,
      ownerMaskedSummary: {
        ownerAlias: updatedTag.ownerAlias,
        itemName: updatedTag.itemName,
        safeInstructions: updatedTag.safeInstructions,
        rewardNote: updatedTag.rewardNote,
      },
    });
  });

  // Dual-PIN Safe Handoff Escrow Verification
  router.post('/recovery-cases/:recoveryId/verify-handoff-pin', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { recoveryId } = req.params;
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: 'Please enter the 6-digit Handoff PIN.' });
      return;
    }

    const state = store.getState();
    const target = state.recoveryCases.find((c) => c.recoveryId === recoveryId);
    if (!target) {
      res.status(404).json({ error: 'Recovery case not found.' });
      return;
    }

    const match = state.matches.find((m) => m.matchId === target.matchId);
    if (match && !canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to confirm handoff for this case.' });
      return;
    }

    const expectedPin = target.handoffPin || generateHandoffPin(target.recoveryId, target.caseCode);
    if (!verifyHandoffPinInput(expectedPin, pin)) {
      res.status(400).json({ error: 'Incorrect 6-digit Handoff PIN. Ask the verified owner to confirm their code.' });
      return;
    }

    const now = new Date().toISOString();
    const updated = advanceRecoveryCase(
      target,
      'item_recovered',
      actor.name,
      `Dual-PIN Safe Handoff confirmed in person (Case ${target.caseCode}). Item returned safely.`,
      'admin'
    );
    updated.handoffPin = expectedPin;
    updated.handoffPinVerified = true;
    updated.handoffVerifiedAt = now;
    updated.handoffVerifiedBy = actor.name;

    const notification: NotificationRecord = {
      notificationId: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: target.lostOwnerId,
      title: `Handoff Confirmed (${target.caseCode})`,
      message: `Your 6-digit Handoff PIN was verified by ${actor.name}. Case marked as Item Recovered!`,
      type: 'recovery_update',
      relatedMatchId: target.matchId,
      read: false,
      createdAt: now,
    };

    store.commit((draft) => {
      const idx = draft.recoveryCases.findIndex((c) => c.recoveryId === recoveryId);
      if (idx >= 0) draft.recoveryCases[idx] = updated;
      if (match) {
        const lost = draft.lostItems.find((l) => l.reportId === match.lostReportId);
        if (lost) {
          lost.status = 'item_recovered';
          lost.updatedAt = now;
        }
        const found = draft.foundItems.find((f) => f.reportId === match.foundReportId);
        if (found) {
          found.status = 'item_recovered';
          found.updatedAt = now;
        }
      }
      draft.notifications.unshift(notification);
    });

    res.json({ recoveryCase: updated, notification });
  });

  // AI Detective Re-Trace Plan generator
  router.post('/ai/retrace-plan', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId.trim() : '';
    const inlineItem = req.body?.item as ItemReport | undefined;
    const item = (reportId ? store.findReport(reportId) : undefined) || inlineItem;

    if (!item || typeof item.itemName !== 'string') {
      res.status(400).json({ error: 'A valid lost item report is required to build a Re-Trace Plan.' });
      return;
    }

    const plan = await generateRetracePlanService(item);
    res.json(plan);
  });

  // ---------------------------------------------------------------------------
  // PROFILE & SETTINGS PERSISTENCE + LIVE DUPLICATE CHECK + AI RE-ANALYSIS
  // ---------------------------------------------------------------------------

  // Persist user profile, notification preferences, and privacy settings
  router.patch('/profile', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const body = req.body ?? {};
    const nextName =
      typeof body.name === 'string' && body.name.trim().length >= 2
        ? body.name.trim().slice(0, 80)
        : undefined;
    const nextCity =
      typeof body.city === 'string' ? body.city.trim().slice(0, 80) : undefined;
    const nextContact: ContactPreference | undefined = VALID_CONTACT_PREFS.has(
      body.contactPreference
    )
      ? (body.contactPreference as ContactPreference)
      : undefined;

    const notif = body.notificationPreferences;
    const privacy = body.privacySettings;

    store.ensureUser(actor);
    let updatedProfile = store.getState().users.find((u) => u.userId === actor.userId);

    store.commit((draft) => {
      const target = draft.users.find((u) => u.userId === actor.userId);
      if (!target) return;
      if (nextName) target.name = nextName;
      if (nextCity !== undefined) target.city = nextCity;
      if (nextContact) target.contactPreference = nextContact;
      if (notif && typeof notif === 'object') {
        target.notificationPreferences = {
          highConfidenceMatches: Boolean(notif.highConfidenceMatches ?? true),
          verificationRequests: Boolean(notif.verificationRequests ?? true),
          recoveryUpdates: Boolean(notif.recoveryUpdates ?? true),
          smartTagPings: Boolean(notif.smartTagPings ?? true),
        };
      }
      if (privacy && typeof privacy === 'object') {
        target.privacySettings = {
          maskPublicName: Boolean(privacy.maskPublicName ?? false),
          approximateLocationOnly: Boolean(privacy.approximateLocationOnly ?? true),
          allowInAppMessaging: Boolean(privacy.allowInAppMessaging ?? true),
        };
      }
      updatedProfile = { ...target };
    });

    res.json({ profile: updatedProfile });
  });

  // Live pre-submission duplicate detection check
  router.post('/reports/check-duplicates', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const body = req.body ?? {};
    const reportType = body.reportType === 'found' ? 'found' : 'lost';
    const category: ItemCategory = ITEM_CATEGORIES.includes(body.category as ItemCategory)
      ? (body.category as ItemCategory)
      : 'Other';

    const probe: ItemReport = {
      reportId: 'probe_draft',
      reportType,
      userId: actor.userId,
      reporterName: actor.name,
      itemName: typeof body.itemName === 'string' ? body.itemName.trim().slice(0, 140) : '',
      category,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '',
      imageUrls: [],
      brand: typeof body.brand === 'string' ? body.brand.trim().slice(0, 100) : '',
      color: typeof body.color === 'string' ? body.color.trim().slice(0, 60) : '',
      distinguishingFeatures:
        typeof body.distinguishingFeatures === 'string'
          ? body.distinguishingFeatures.trim().slice(0, 600)
          : '',
      privateIdentifyingDetails: '',
      eventDate: typeof body.eventDate === 'string' ? body.eventDate.trim() : new Date().toISOString().slice(0, 10),
      eventTime: '',
      location: typeof body.location === 'string' ? body.location.trim().slice(0, 200) : '',
      city: typeof body.city === 'string' ? body.city.trim().slice(0, 100) : '',
      approxLat: Number.isFinite(Number(body.approxLat)) ? Number(body.approxLat) : 0,
      approxLng: Number.isFinite(Number(body.approxLng)) ? Number(body.approxLng) : 0,
      contactPreference: 'in_app',
      status: 'report_submitted',
      visibility: 'public',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (probe.itemName.length < 2 && probe.description.length < 5) {
      res.json({ duplicates: [] });
      return;
    }

    const state = store.getState();
    const pool = (reportType === 'lost' ? state.lostItems : state.foundItems).filter(
      (r) => r.visibility === 'public'
    );
    const hits = detectPotentialDuplicates(probe, pool, 62).slice(0, 3);
    const enriched = hits.map((hit) => {
      const existing = pool.find((r) => r.reportId === hit.existingReportId);
      return {
        ...hit,
        itemName: existing?.itemName || hit.existingReportId,
        location: existing?.location || '',
        city: existing?.city || '',
        eventDate: existing?.eventDate || '',
      };
    });

    res.json({ duplicates: enriched });
  });

  // On-demand AI match re-analysis (runs live Gemini / deterministic engine and persists updated breakdown)
  router.post('/matches/:matchId/reanalyze', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const { matchId } = req.params;
    const state = store.getState();
    const match = state.matches.find((m) => m.matchId === matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (!canParticipateInMatch(actor, match)) {
      res.status(403).json({ error: 'You are not authorized to re-analyze this match.' });
      return;
    }

    const lostItem = state.lostItems.find((l) => l.reportId === match.lostReportId);
    const foundItem = state.foundItems.find((f) => f.reportId === match.foundReportId);
    if (!lostItem || !foundItem) {
      res.status(404).json({ error: 'Linked lost or found report not found.' });
      return;
    }

    const aiMatch = await explainMatchService(lostItem, foundItem);
    const now = new Date().toISOString();
    let updatedMatch: MatchRecord = match;

    store.commit((draft) => {
      const target = draft.matches.find((m) => m.matchId === matchId);
      if (target) {
        target.confidenceScore = aiMatch.confidenceScore;
        target.confidenceTier = aiMatch.confidenceTier;
        target.matchingFactors = aiMatch.matchingFactors;
        target.explanation = aiMatch.explanation;
        target.recommendedAction = aiMatch.recommendedAction;
        target.aiSource = aiMatch.aiSource;
        target.updatedAt = now;
        updatedMatch = { ...target };
      }
    });

    res.json({ match: updatedMatch });
  });

  return router;
}
