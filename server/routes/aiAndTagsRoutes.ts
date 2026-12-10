import express, { type Router } from 'express';
import { generateSmartTagCode } from '../../src/lib/detectiveExtras';
import type {
  ItemCategory,
  ItemReport,
  NotificationRecord,
  SmartTagRecord,
} from '../../src/types/findit';
import { ITEM_CATEGORIES } from '../../src/types/findit';
import {
  analyzeItemService,
  assistantChatService,
  evaluateVerificationService,
  explainMatchService,
  generateRetracePlanService,
  generateVerificationQuestionsService,
  parseDataUrlImage,
} from '../aiService';
import type { FindItBackendStore } from '../store';
import { requireActor } from './shared';

export function createAiAndTagsRouter(store: FindItBackendStore): Router {
  const router = express.Router();

  router.post('/ai/analyze-item', async (req, res) => {
    const { itemName, description, category, brand, color, imageDataUrl } = req.body ?? {};
    if (
      typeof description !== 'string' ||
      description.trim().length < 5 ||
      description.length > 2500
    ) {
      res
        .status(400)
        .json({ error: 'Please provide a valid item description (5-2500 characters).' });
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
    const { lostItem, foundItem } = req.body as {
      lostItem?: ItemReport;
      foundItem?: ItemReport;
    };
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
    const hasValidImage =
      typeof imageDataUrl === 'string' && parseDataUrlImage(imageDataUrl) !== null;

    if (imageDataUrl !== undefined && !hasValidImage) {
      res
        .status(400)
        .json({ error: 'Uploaded photo must be a valid JPEG, PNG, or WebP image under 5MB.' });
      return;
    }

    if ((trimmedMessage.length < 1 && !hasValidImage) || trimmedMessage.length > 1500) {
      res
        .status(400)
        .json({
          error: 'Message must be between 1 and 1500 characters (or attach an item photo).',
        });
      return;
    }

    const scoped = store.buildBootstrapPayload(actor);
    const effectiveMessage =
      trimmedMessage || 'Analyze this attached item photo and help me create a report.';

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

  router.post('/ai/retrace-plan', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId.trim() : '';
    const inlineItem = req.body?.item as ItemReport | undefined;
    const item = (reportId ? store.findReport(reportId) : undefined) || inlineItem;

    if (!item || typeof item.itemName !== 'string') {
      res
        .status(400)
        .json({ error: 'A valid lost item report is required to build a Re-Trace Plan.' });
      return;
    }

    const plan = await generateRetracePlanService(item);
    res.json(plan);
  });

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

  router.post('/smart-tags/scan', async (req, res) => {
    const actor = await requireActor(req, res, store);
    if (!actor) return;

    const rawCode =
      typeof req.body?.tagCode === 'string' ? req.body.tagCode.trim().toUpperCase() : '';
    const location =
      typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 180) : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

    if (!/^FND-[A-Z0-9]{4,8}$/.test(rawCode)) {
      res
        .status(400)
        .json({ error: 'Enter a valid Smart Tag code (for example, FND-8M2K4).' });
      return;
    }
    if (location.length < 3) {
      res
        .status(400)
        .json({ error: 'Please share the approximate location where the item was found.' });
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

  return router;
}
