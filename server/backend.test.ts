import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server';
import { isVerifiedFirebaseAdmin, parseAdminClaimFromCustomAttributes } from './auth';
import { FindItBackendStore } from './store';

function makeTempStorePath(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `findit-${prefix}-`));
  return path.join(dir, 'store.json');
}

test('FindItBackendStore persists mutations atomically across reload and strips withheld secrets for non-owners', () => {
  const storePath = makeTempStorePath('store');
  const storeA = new FindItBackendStore(storePath);

  const mayaBootstrap = storeA.buildBootstrapPayload({
    userId: 'demo_user_maya',
    name: 'Maya Lin',
    email: 'maya.lin@demo.findit.ai',
    role: 'user',
    emailVerified: false,
    hasAdminClaim: false,
    isDemo: true,
  });

  // Devon owns found_demo_2 (Blue Insulated Water Bottle); Maya MUST NOT receive its privateIdentifyingDetails or exact 4-decimal coords
  const foundBottle = mayaBootstrap.foundItems.find((f) => f.reportId === 'found_demo_2');
  assert.ok(foundBottle, 'found_demo_2 should be publicly visible');
  assert.equal(foundBottle.privateIdentifyingDetails, '', 'Non-owner must not receive withheld verification secrets');
  assert.equal(foundBottle.safeStorageNotes, undefined, 'Non-owner must not receive exact storage notes');
  assert.equal(foundBottle.approxLat, Math.round(foundBottle.approxLat * 100) / 100, 'Non-owner public latitude must be masked to 2 decimals (~1.1 km)');
  assert.equal(foundBottle.approxLng, Math.round(foundBottle.approxLng * 100) / 100, 'Non-owner public longitude must be masked to 2 decimals (~1.1 km)');
  assert.ok(
    mayaBootstrap.users.every((u) => u.email.endsWith('@demo.findit.ai') && u.role === 'user'),
    'Demo bootstrap must expose only isolated @demo.findit.ai standard users'
  );
  assert.equal(mayaBootstrap.moderationQueue.length, 0, 'Demo bootstrap must never expose admin moderation queue');

  // Verify persistence across new store instance
  storeA.commit((draft) => {
    draft.messages.push({
      messageId: 'msg_test_persist_1',
      matchId: 'match_demo_2',
      senderId: 'demo_user_maya',
      senderName: 'Maya Lin',
      body: 'Testing durable backend persistence.',
      flagged: false,
      createdAt: new Date().toISOString(),
    });
  });

  const storeB = new FindItBackendStore(storePath);
  assert.ok(
    storeB.getState().messages.some((m) => m.messageId === 'msg_test_persist_1'),
    'Committed message must survive reload from disk'
  );

  fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
});

test('Express REST API enforces auth, validation, RBAC, and persists reports, messages, and admin actions', async () => {
  const storePath = makeTempStorePath('api');
  // Disable external Gemini calls during isolated deterministic API unit test
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const { app } = await createApp(storePath);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Health endpoint reports active backend persistence
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string; backendPersistence: string };
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.backendPersistence, 'active');

    // 2. Invalid Bearer token returns 401 (never silently falls back to demo)
    const badAuthRes = await fetch(`${baseUrl}/api/bootstrap`, {
      headers: { Authorization: 'Bearer definitely-invalid-token' },
    });
    assert.equal(badAuthRes.status, 401);

    // 3. Invalid report payload returns 400 validation error
    const badReportRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({ reportType: 'lost', itemName: '' }),
    });
    assert.equal(badReportRes.status, 400);

    // 4. Valid lost wallet report creates report + discovers match with found_demo_4 + persists
    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        reportType: 'lost',
        itemName: 'Dark Brown Pebbled Leather Bifold Wallet',
        category: 'Bags and wallets',
        description: 'Lost my slim dark espresso brown pebbled leather wallet near Pine Street transit shelter.',
        imageUrls: [],
        brand: 'Bellroy',
        color: 'Dark Brown',
        distinguishingFeatures: 'Worn corners and subtle owl stamp inside',
        privateIdentifyingDetails: 'Orca card ending 4421',
        eventDate: new Date().toISOString().slice(0, 10),
        eventTime: '14:15',
        location: 'Pine Street Transit Shelter',
        city: 'Seattle',
        approxLat: 47.6119,
        approxLng: -122.3331,
        contactPreference: 'in_app',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      report: { reportId: string };
      matchesFound: Array<{ matchId: string; confidenceScore: number }>;
    };
    assert.ok(createdJson.report.reportId.startsWith('lost_'));
    assert.ok(createdJson.matchesFound.length > 0, 'Should autonomously match found_demo_4');

    // Verify new report is returned on subsequent bootstrap call
    const bootRes = await fetch(`${baseUrl}/api/bootstrap`, {
      headers: { 'X-FindIt-Demo-User': 'demo_user_maya' },
    });
    const bootJson = (await bootRes.json()) as {
      lostItems: Array<{ reportId: string }>;
      moderationQueue: unknown[];
    };
    assert.ok(bootJson.lostItems.some((r) => r.reportId === createdJson.report.reportId));
    assert.equal(bootJson.moderationQueue.length, 0, 'General user must not receive admin moderation queue');

    // 5. General user and spoofed demo admin header are BOTH strictly blocked (403) from admin mutations
    const nonAdminResolve = await fetch(`${baseUrl}/api/admin/moderation/mod_demo_1/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({ status: 'approved', notes: 'Should fail' }),
    });
    assert.equal(nonAdminResolve.status, 403);

    const demoAdminResolve = await fetch(`${baseUrl}/api/admin/moderation/mod_demo_1/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_admin_arvind',
      },
      body: JSON.stringify({ status: 'approved', notes: 'Demo admin escalation must fail' }),
    });
    assert.equal(demoAdminResolve.status, 403);

    const demoVisibilityMutation = await fetch(`${baseUrl}/api/reports/lost/lost_demo_1/visibility`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_admin_arvind',
      },
      body: JSON.stringify({ visibility: 'archived' }),
    });
    assert.equal(demoVisibilityMutation.status, 403);

    // 6. Text-only AI attribute extraction (without photo) reliably extracts brand, color, category, and characteristics
    const aiAnalyzeRes = await fetch(`${baseUrl}/api/ai/analyze-item`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        itemName: 'Sony Noise-Cancelling Headphones',
        description: 'Matte black Sony WH-1000XM5 headphones with a small silver scratch on the left earcup and a hard gray travel case.',
        category: 'Bags and wallets',
      }),
    });
    assert.equal(aiAnalyzeRes.status, 200);
    const aiAnalyzeJson = (await aiAnalyzeRes.json()) as {
      brand: string;
      color: string;
      suggestedCategory: string;
      distinguishingCharacteristics: string;
    };
    assert.equal(aiAnalyzeJson.brand, 'Sony');
    assert.equal(aiAnalyzeJson.color, 'Matte Black');
    assert.equal(aiAnalyzeJson.suggestedCategory, 'Electronics');
    assert.ok(
      aiAnalyzeJson.distinguishingCharacteristics.toLowerCase().includes('scratch'),
      'Distinguishing characteristics should extract physical cues from text'
    );

    // 7. Server-side verification evaluates answers against server-held privateIdentifyingDetails
    const verRes = await fetch(`${baseUrl}/api/verifications/ver_demo_2/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        answers: [
          'White geometric mountain peak sticker near base',
          'Small circular dent underneath bottom edge',
          'Initials M.L. etched inside lid rim',
        ],
      }),
    });
    assert.equal(verRes.status, 200);
    const verJson = (await verRes.json()) as {
      verification: { reviewStatus: string; assessmentScore: number };
    };
    assert.equal(verJson.verification.reviewStatus, 'verified');
    assert.ok(verJson.verification.assessmentScore >= 75);

    // 8. Smart QR Tags: create new tag + reject empty itemName + anonymous Finder Scan Ping
    const badTagRes = await fetch(`${baseUrl}/api/smart-tags`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({ itemName: '', category: 'Electronics' }),
    });
    assert.equal(badTagRes.status, 400);

    const createTagRes = await fetch(`${baseUrl}/api/smart-tags`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        itemName: 'Canon Mirrorless Camera',
        category: 'Electronics',
        rewardNote: 'Coffee reward at Campus Union',
        contactPreference: 'in_app',
      }),
    });
    assert.equal(createTagRes.status, 201);
    const createdTagJson = (await createTagRes.json()) as {
      tag: { tagCode: string; scanCount: number };
    };
    assert.match(createdTagJson.tag.tagCode, /^FND-[A-Z2-9]{5}$/);

    const missingScanRes = await fetch(`${baseUrl}/api/smart-tags/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_devon',
      },
      body: JSON.stringify({
        tagCode: 'FND-NOPE1',
        location: 'Central Plaza',
        note: 'Found on bench',
      }),
    });
    assert.equal(missingScanRes.status, 404);

    const scanRes = await fetch(`${baseUrl}/api/smart-tags/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_devon',
      },
      body: JSON.stringify({
        tagCode: createdTagJson.tag.tagCode,
        location: 'Engineering Hall Lobby',
        note: 'Left safely with the building receptionist.',
      }),
    });
    assert.equal(scanRes.status, 200);
    const scanJson = (await scanRes.json()) as {
      tag: { scanCount: number; lastPingLocation: string };
      notification: { userId: string };
    };
    assert.equal(scanJson.tag.scanCount, 1);
    assert.equal(scanJson.tag.lastPingLocation, 'Engineering Hall Lobby');
    assert.equal(scanJson.notification.userId, 'demo_user_maya');

    // 9. Dual-PIN Safe Handoff Escrow: owner sees PIN, non-owner Devon does NOT, wrong PIN 400, right PIN 200 -> item_recovered
    const mayaBootForPin = await fetch(`${baseUrl}/api/bootstrap`, {
      headers: { 'X-FindIt-Demo-User': 'demo_user_maya' },
    });
    const mayaBootData = (await mayaBootForPin.json()) as {
      recoveryCases: Array<{ recoveryId: string; handoffPin?: string }>;
    };
    const rec1Maya = mayaBootData.recoveryCases.find((c) => c.recoveryId === 'rec_demo_1');
    assert.ok(rec1Maya?.handoffPin, 'Verified owner Maya should see her 6-digit handoff PIN');

    const devonBootForPin = await fetch(`${baseUrl}/api/bootstrap`, {
      headers: { 'X-FindIt-Demo-User': 'demo_user_devon' },
    });
    const devonBootData = (await devonBootForPin.json()) as {
      recoveryCases: Array<{ recoveryId: string; handoffPin?: string }>;
    };
    const rec1Devon = devonBootData.recoveryCases.find((c) => c.recoveryId === 'rec_demo_1');
    assert.equal(rec1Devon?.handoffPin, undefined, 'Finder Devon must not receive owner handoff PIN');

    const wrongPinRes = await fetch(`${baseUrl}/api/recovery-cases/rec_demo_1/verify-handoff-pin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_devon',
      },
      body: JSON.stringify({ pin: '000-000' }),
    });
    assert.equal(wrongPinRes.status, 400);

    const rightPinRes = await fetch(`${baseUrl}/api/recovery-cases/rec_demo_1/verify-handoff-pin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_devon',
      },
      body: JSON.stringify({ pin: rec1Maya.handoffPin }),
    });
    assert.equal(rightPinRes.status, 200);
    const rightPinJson = (await rightPinRes.json()) as {
      recoveryCase: { status: string; handoffPinVerified: boolean };
    };
    assert.equal(rightPinJson.recoveryCase.status, 'item_recovered');
    assert.equal(rightPinJson.recoveryCase.handoffPinVerified, true);

    // 10. AI Detective Re-Trace Plan endpoint returns structured hotspots & checklist (fallback when no Gemini key)
    const retraceRes = await fetch(`${baseUrl}/api/ai/retrace-plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        reportId: 'lost_demo_1',
      }),
    });
    assert.equal(retraceRes.status, 200);
    const retraceJson = (await retraceRes.json()) as {
      hotspots: unknown[];
      checklist: unknown[];
      aiSource: string;
    };
    assert.ok(retraceJson.hotspots.length >= 3);
    assert.ok(retraceJson.checklist.length >= 3);
    assert.equal(retraceJson.aiSource, 'deterministic-fallback');

    // 11. Enhanced AI Assistant: live catalog search, 1-click actions, and image MIME validation
    const badAssistantImg = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        message: 'Check this file',
        imageDataUrl: 'data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=',
      }),
    });
    assert.equal(badAssistantImg.status, 400);

    const assistantRes = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        message: 'I lost a dark brown leather wallet near Pine Street today',
        history: [],
      }),
    });
    assert.equal(assistantRes.status, 200);
    const assistantJson = (await assistantRes.json()) as {
      reply: string;
      matchedCandidates: Array<{ reportId: string; similarityScore: number }>;
      suggestedActions: Array<{ type: string; label: string }>;
      extractedFields: { itemName?: string; location?: string };
    };
    assert.ok(assistantJson.matchedCandidates.length > 0, 'Assistant should find live Pine Street wallet candidate');
    assert.equal(assistantJson.matchedCandidates[0].reportId, 'found_demo_4');
    assert.ok(assistantJson.suggestedActions.some((a) => a.type === 'populate_form'));
    assert.ok(assistantJson.reply.length > 20);

    // 12. Profile & Settings persistence via PATCH /api/profile
    const patchProfileRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        name: 'Maya Lin-Updated',
        city: 'Bellevue',
        contactPreference: 'campus_desk',
        notificationPreferences: {
          highConfidenceMatches: true,
          verificationRequests: true,
          recoveryUpdates: false,
          smartTagPings: true,
        },
        privacySettings: {
          maskPublicName: true,
          approximateLocationOnly: true,
          allowInAppMessaging: false,
        },
      }),
    });
    assert.equal(patchProfileRes.status, 200);
    const patchedProfileJson = (await patchProfileRes.json()) as {
      profile: {
        name: string;
        city?: string;
        contactPreference: string;
        notificationPreferences?: { recoveryUpdates: boolean };
        privacySettings?: { allowInAppMessaging: boolean };
      };
    };
    assert.equal(patchedProfileJson.profile.name, 'Maya Lin-Updated');
    assert.equal(patchedProfileJson.profile.city, 'Bellevue');
    assert.equal(patchedProfileJson.profile.notificationPreferences?.recoveryUpdates, false);
    assert.equal(patchedProfileJson.profile.privacySettings?.allowInAppMessaging, false);

    // 13. Pre-submission live duplicate check returns existing high-overlap report
    const dupPreviewRes = await fetch(`${baseUrl}/api/reports/check-duplicates`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
      body: JSON.stringify({
        reportType: 'lost',
        itemName: 'Black Ballistic Nylon Laptop Backpack',
        category: 'Bags and wallets',
        description:
          'Matte black commuter laptop backpack left beside a study carrel on the second floor of Central University Library with gunmetal double zippers.',
        eventDate: '2026-12-07',
        location: 'Central University Library',
        city: 'Seattle',
      }),
    });
    assert.equal(dupPreviewRes.status, 200);
    const dupPreviewJson = (await dupPreviewRes.json()) as {
      duplicates: Array<{ existingReportId: string; similarityScore: number }>;
    };
    assert.ok(dupPreviewJson.duplicates.length > 0, 'Duplicate preview should flag overlap with lost_demo_1');
    assert.equal(dupPreviewJson.duplicates[0].existingReportId, 'lost_demo_1');

    // 14. On-demand match re-analysis endpoint updates and returns match record
    const reanalyzeRes = await fetch(`${baseUrl}/api/matches/match_demo_1/reanalyze`, {
      method: 'POST',
      headers: {
        'X-FindIt-Demo-User': 'demo_user_maya',
      },
    });
    assert.equal(reanalyzeRes.status, 200);
    const reanalyzeJson = (await reanalyzeRes.json()) as {
      match: { matchId: string; confidenceScore: number; explanation: string };
    };
    assert.equal(reanalyzeJson.match.matchId, 'match_demo_1');
    assert.ok(reanalyzeJson.match.confidenceScore > 0);
    assert.ok(reanalyzeJson.match.explanation.length > 10);
  } finally {
    server.close();
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
    fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  }
});

test('Firebase Admin RBAC accepts only verified Firebase custom admin claims and rejects demo/unverified actors', () => {
  assert.equal(parseAdminClaimFromCustomAttributes('{"admin":true}'), true);
  assert.equal(parseAdminClaimFromCustomAttributes('{"role":"admin"}'), true);
  assert.equal(parseAdminClaimFromCustomAttributes('{"role":"user"}'), false);
  assert.equal(parseAdminClaimFromCustomAttributes(undefined), false);

  assert.equal(
    isVerifiedFirebaseAdmin({
      userId: 'uid_verified_admin',
      name: 'Verified Admin',
      email: 'ops@example.com',
      role: 'admin',
      emailVerified: true,
      hasAdminClaim: true,
      isDemo: false,
    }),
    true
  );

  assert.equal(
    isVerifiedFirebaseAdmin({
      userId: 'demo_user_maya',
      name: 'Maya Lin',
      email: 'maya.lin@demo.findit.ai',
      role: 'admin',
      emailVerified: true,
      hasAdminClaim: true,
      isDemo: true,
    }),
    false,
    'Demo actors must never be recognized as verified Firebase admins'
  );

  assert.equal(
    isVerifiedFirebaseAdmin({
      userId: 'uid_unverified',
      name: 'Unverified',
      email: 'ops@example.com',
      role: 'admin',
      emailVerified: false,
      hasAdminClaim: true,
      isDemo: false,
    }),
    false,
    'Unverified email tokens must never be recognized as verified Firebase admins'
  );
});
