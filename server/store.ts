import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDemoDataset } from '../src/lib/demoSeed';
import type {
  ItemReport,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
  RecoveryCase,
  SmartTagRecord,
  UserProfile,
  VerificationRecord,
} from '../src/types/findit';
import { isVerifiedFirebaseAdmin, type RequestActor } from './auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function maskPublicCoordinate(val: number): number {
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
}

export interface FindItStoreData {
  users: UserProfile[];
  lostItems: ItemReport[];
  foundItems: ItemReport[];
  matches: MatchRecord[];
  verifications: VerificationRecord[];
  notifications: NotificationRecord[];
  recoveryCases: RecoveryCase[];
  messages: MatchMessage[];
  moderationQueue: ModerationItem[];
  smartTags: SmartTagRecord[];
  updatedAt: string;
}

const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DEFAULT_STORE_PATH = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'findit-store.json')
  : path.resolve(__dirname, '..', '.data', 'findit-store.json');

export class FindItBackendStore {
  private readonly storePath: string;
  private state: FindItStoreData;

  constructor(customPath?: string) {
    this.storePath = customPath ? path.resolve(customPath) : DEFAULT_STORE_PATH;
    this.state = this.loadOrSeed();
  }

  private sanitizeLoadedUsers(users: UserProfile[]): UserProfile[] {
    const cleaned: UserProfile[] = [];
    for (const u of users) {
      // Drop any legacy demo admin records or demo accounts with non-mock emails
      if (u.userId === 'demo_admin_arvind' || (u.isDemo && !u.email.endsWith('@demo.findit.ai'))) {
        continue;
      }
      cleaned.push(u.isDemo ? { ...u, role: 'user' } : u);
    }
    return cleaned.length > 0 ? cleaned : createDemoDataset().users;
  }

  private loadOrSeed(): FindItStoreData {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<FindItStoreData>;
        if (Array.isArray(parsed.lostItems) && Array.isArray(parsed.foundItems)) {
          return {
            users: Array.isArray(parsed.users)
              ? this.sanitizeLoadedUsers(parsed.users)
              : createDemoDataset().users,
            lostItems: parsed.lostItems,
            foundItems: parsed.foundItems,
            matches: Array.isArray(parsed.matches) ? parsed.matches : [],
            verifications: Array.isArray(parsed.verifications) ? parsed.verifications : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            recoveryCases: Array.isArray(parsed.recoveryCases) ? parsed.recoveryCases : [],
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            moderationQueue: Array.isArray(parsed.moderationQueue) ? parsed.moderationQueue : [],
            smartTags: Array.isArray(parsed.smartTags)
              ? parsed.smartTags
              : createDemoDataset().smartTags,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      }
    } catch (err) {
      console.warn('Re-seeding FindIt backend store due to read error:', err instanceof Error ? err.message : err);
    }

    const seeded = createDemoDataset();
    const initial: FindItStoreData = {
      ...seeded,
      updatedAt: new Date().toISOString(),
    };
    this.state = initial;
    this.persist();
    return initial;
  }

  private persist(): void {
    this.state.updatedAt = new Date().toISOString();
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.storePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.storePath);
    } catch (err) {
      console.warn(
        'FindIt store persist skipped (keeping in-memory state):',
        err instanceof Error ? err.message : err
      );
    }
  }

  public getState(): FindItStoreData {
    return this.state;
  }

  public commit(mutator: (draft: FindItStoreData) => void): FindItStoreData {
    mutator(this.state);
    this.persist();
    return this.state;
  }

  public ensureUser(actor: RequestActor): UserProfile {
    const verifiedAdmin = isVerifiedFirebaseAdmin(actor);
    const effectiveRole: 'user' | 'admin' = verifiedAdmin ? 'admin' : 'user';
    const existing = this.state.users.find((u) => u.userId === actor.userId);
    if (existing) {
      if (existing.role !== effectiveRole) {
        existing.role = effectiveRole;
        this.persist();
      }
      return existing;
    }
    const created: UserProfile = {
      userId: actor.userId,
      name: actor.name,
      email: actor.email,
      role: effectiveRole,
      contactPreference: 'in_app',
      isDemo: actor.isDemo,
      createdAt: new Date().toISOString(),
    };
    this.state.users.unshift(created);
    this.persist();
    return created;
  }

  public lookupUserRole(userId: string): 'user' | 'admin' | null {
    const found = this.state.users.find((u) => u.userId === userId);
    return found ? found.role : null;
  }

  public findReport(reportId: string, reportType?: 'lost' | 'found'): ItemReport | undefined {
    if (reportType === 'lost') {
      return this.state.lostItems.find((r) => r.reportId === reportId);
    }
    if (reportType === 'found') {
      return this.state.foundItems.find((r) => r.reportId === reportId);
    }
    return (
      this.state.lostItems.find((r) => r.reportId === reportId) ||
      this.state.foundItems.find((r) => r.reportId === reportId)
    );
  }

  public sanitizeReportForCaller(report: ItemReport, actor: RequestActor): ItemReport {
    const isOwner = report.userId === actor.userId;
    const isAuthorizedAdmin = isVerifiedFirebaseAdmin(actor);
    if (isOwner || isAuthorizedAdmin) {
      return { ...report };
    }
    return {
      ...report,
      approxLat: maskPublicCoordinate(report.approxLat),
      approxLng: maskPublicCoordinate(report.approxLng),
      privateIdentifyingDetails: '',
      safeStorageNotes: undefined,
    };
  }

  public buildBootstrapPayload(actor: RequestActor) {
    this.ensureUser(actor);
    const isRealAdmin = isVerifiedFirebaseAdmin(actor);

    const canSeeReport = (r: ItemReport) => {
      if (r.visibility === 'public') return true;
      if (r.userId === actor.userId) return true;
      if (isRealAdmin) return true;
      return false;
    };

    const lostItems = this.state.lostItems
      .filter(canSeeReport)
      .map((r) => this.sanitizeReportForCaller(r, actor));

    const foundItems = this.state.foundItems
      .filter(canSeeReport)
      .map((r) => this.sanitizeReportForCaller(r, actor));

    const canSeeMatch = (m: MatchRecord) => {
      if (m.lostOwnerId === actor.userId || m.foundOwnerId === actor.userId) return true;
      if (isRealAdmin) return true;
      // Allow demo visitors to inspect the seeded showcase matches across demo personas
      if (actor.isDemo && m.isDemo) return true;
      return false;
    };

    const matches = this.state.matches.filter(canSeeMatch);
    const visibleMatchIds = new Set(matches.map((m) => m.matchId));

    const verifications = this.state.verifications.filter(
      (v) =>
        v.claimantId === actor.userId ||
        v.finderId === actor.userId ||
        visibleMatchIds.has(v.matchId) ||
        isRealAdmin
    );

    const recoveryCases = this.state.recoveryCases.filter(
      (c) =>
        c.lostOwnerId === actor.userId ||
        c.foundOwnerId === actor.userId ||
        visibleMatchIds.has(c.matchId) ||
        isRealAdmin
    );

    const messages = this.state.messages.filter((m) => visibleMatchIds.has(m.matchId));

    const notifications = this.state.notifications.filter(
      (n) => n.userId === actor.userId || (actor.isDemo && n.userId.startsWith('demo_'))
    );

    // Moderation queue strictly restricted to verified Firebase Admin claims
    const moderationQueue = isRealAdmin ? this.state.moderationQueue : [];

    // Isolate real user PII/UIDs/emails from Demo Mode and non-admin callers
    const users = isRealAdmin
      ? this.state.users.map((u) => ({ ...u }))
      : actor.isDemo
        ? this.state.users
            .filter((u) => Boolean(u.isDemo) && u.email.endsWith('@demo.findit.ai'))
            .map((u) => ({ ...u, role: 'user' as const }))
        : this.state.users
            .filter((u) => u.userId === actor.userId)
            .map((u) => ({ ...u }));

    const smartTags = this.state.smartTags.filter(
      (t) =>
        t.ownerId === actor.userId ||
        isRealAdmin ||
        (actor.isDemo && Boolean(t.isDemo))
    );

    const sanitizedRecoveryCases = recoveryCases.map((c) => {
      const canSeePin = c.lostOwnerId === actor.userId || isRealAdmin;
      return canSeePin ? c : { ...c, handoffPin: undefined };
    });

    return {
      actor,
      users,
      lostItems,
      foundItems,
      matches,
      verifications,
      notifications,
      recoveryCases: sanitizedRecoveryCases,
      messages,
      moderationQueue,
      smartTags,
      updatedAt: this.state.updatedAt,
    };
  }
}
