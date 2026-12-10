import fs from 'node:fs';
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
import type { RequestActor } from './auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

const DEFAULT_STORE_PATH = path.resolve(__dirname, '..', '.data', 'findit-store.json');

export class FindItBackendStore {
  private readonly storePath: string;
  private state: FindItStoreData;

  constructor(customPath?: string) {
    this.storePath = customPath ? path.resolve(customPath) : DEFAULT_STORE_PATH;
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): FindItStoreData {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<FindItStoreData>;
        if (Array.isArray(parsed.lostItems) && Array.isArray(parsed.foundItems)) {
          return {
            users: Array.isArray(parsed.users) ? parsed.users : createDemoDataset().users,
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
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.state.updatedAt = new Date().toISOString();
    const tmpPath = `${this.storePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.storePath);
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
    const existing = this.state.users.find((u) => u.userId === actor.userId);
    if (existing) {
      if (actor.role === 'admin' && existing.role !== 'admin') {
        existing.role = 'admin';
        this.persist();
      }
      return existing;
    }
    const created: UserProfile = {
      userId: actor.userId,
      name: actor.name,
      email: actor.email,
      role: actor.role,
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
    const isAuthorizedAdmin =
      actor.role === 'admin' && (!actor.isDemo || Boolean(report.isDemo));
    if (isOwner || isAuthorizedAdmin) {
      return { ...report };
    }
    return {
      ...report,
      privateIdentifyingDetails: '',
      safeStorageNotes: undefined,
    };
  }

  public buildBootstrapPayload(actor: RequestActor) {
    this.ensureUser(actor);
    const isAdmin = actor.role === 'admin';
    const isRealAdmin = isAdmin && !actor.isDemo;

    const canSeeReport = (r: ItemReport) => {
      if (r.visibility === 'public') return true;
      if (r.userId === actor.userId) return true;
      if (isRealAdmin) return true;
      if (isAdmin && actor.isDemo && r.isDemo) return true;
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
      if (isAdmin && actor.isDemo && m.isDemo) return true;
      // Allow demo visitors to inspect the 3 seeded showcase matches across demo personas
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

    const moderationQueue = isAdmin
      ? this.state.moderationQueue.filter((item) => {
          if (isRealAdmin) return true;
          const targetReport = this.findReport(item.targetId);
          return !targetReport || Boolean(targetReport.isDemo);
        })
      : [];

    const users = this.state.users.map((u) => ({
      ...u,
      // Mask non-self emails for non-admin callers
      email: u.userId === actor.userId || isAdmin ? u.email : '',
    }));

    const smartTags = this.state.smartTags.filter(
      (t) =>
        t.ownerId === actor.userId ||
        isRealAdmin ||
        (actor.isDemo && Boolean(t.isDemo))
    );

    const sanitizedRecoveryCases = recoveryCases.map((c) => {
      const canSeePin =
        c.lostOwnerId === actor.userId ||
        isRealAdmin ||
        (actor.isDemo && actor.role === 'admin' && c.lostOwnerId.startsWith('demo_'));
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
