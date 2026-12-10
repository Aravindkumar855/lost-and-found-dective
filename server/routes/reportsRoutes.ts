import express, { type Router } from 'express';
import {
  detectPotentialDuplicates,
  findMatchesForReport,
  validateItemReportInput,
} from '../../src/lib/matchingEngine';
import type {
  ContactPreference,
  ItemCategory,
  ItemReport,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
} from '../../src/types/findit';
import { ITEM_CATEGORIES } from '../../src/types/findit';
import {
  analyzeItemService,
  createGeminiClient,
  explainMatchService,
  GEMINI_MODEL,
  isSafeStoredImageUrl,
} from '../aiService';
import { canAdminActOnRecord } from '../auth';
import type { FindItBackendStore } from '../store';
import { requireActor, VALID_CONTACT_PREFS } from './shared';

export function createReportsAndProfileRouter(
  store: FindItBackendStore,
  isProd: boolean
): Router {
  const router = express.Router();

  // Health check for uptime monitoring & deployment checks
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
    const reportType =
      body.reportType === 'found' ? 'found' : body.reportType === 'lost' ? 'lost' : null;
    if (!reportType) {
      res.status(400).json({ error: 'reportType must be "lost" or "found".' });
      return;
    }

    const rawImages = Array.isArray(body.imageUrls) ? body.imageUrls : [];
    const safeImages = rawImages.filter(isSafeStoredImageUrl).slice(0, 5);
    if (rawImages.length > 0 && safeImages.length === 0) {
      res
        .status(400)
        .json({ error: 'Uploaded images must be valid JPEG, PNG, or WebP files (max 5 MB).' });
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
          reportType === 'lost'
            ? newReport
            : oppositePool.find((r) => r.reportId === m.lostReportId);
        const foundObj =
          reportType === 'found'
            ? newReport
            : oppositePool.find((r) => r.reportId === m.foundReportId);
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
      description:
        typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '',
      imageUrls: [],
      brand: typeof body.brand === 'string' ? body.brand.trim().slice(0, 100) : '',
      color: typeof body.color === 'string' ? body.color.trim().slice(0, 60) : '',
      distinguishingFeatures:
        typeof body.distinguishingFeatures === 'string'
          ? body.distinguishingFeatures.trim().slice(0, 600)
          : '',
      privateIdentifyingDetails: '',
      eventDate:
        typeof body.eventDate === 'string'
          ? body.eventDate.trim()
          : new Date().toISOString().slice(0, 10),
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

  // Admin: update report visibility
  router.patch('/reports/:reportType/:reportId/visibility', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const reportType =
      req.params.reportType === 'found'
        ? 'found'
        : req.params.reportType === 'lost'
          ? 'lost'
          : null;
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

    const reportType =
      req.params.reportType === 'found'
        ? 'found'
        : req.params.reportType === 'lost'
          ? 'lost'
          : null;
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

  return router;
}
