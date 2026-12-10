import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request } from 'express';
import { DEMO_USERS } from '../src/lib/demoSeed';
import type { UserProfile } from '../src/types/findit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface RequestActor {
  userId: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  hasAdminClaim: boolean;
  isDemo: boolean;
}

const DEMO_USER_MAP = new Map<string, UserProfile>(
  DEMO_USERS.filter((u) => u.isDemo && u.email.endsWith('@demo.findit.ai')).map((u) => [
    u.userId,
    { ...u, role: 'user' },
  ])
);

function loadFirebaseWebApiKey(): string | null {
  const envKey = process.env.FIREBASE_WEB_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  if (envKey && envKey.length > 10) {
    return envKey;
  }
  const candidatePaths = [
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const configPath of candidatePaths) {
    try {
      if (!fs.existsSync(configPath)) continue;
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      if (typeof raw.apiKey === 'string' && raw.apiKey.trim().length > 10) {
        return raw.apiKey.trim();
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

// Short-lived in-memory cache of verified Firebase ID tokens (30s TTL)
const tokenCache = new Map<string, { actor: RequestActor; expiresAt: number }>();

export function parseAdminClaimFromCustomAttributes(customAttributes?: string): boolean {
  if (typeof customAttributes !== 'string' || !customAttributes.trim()) {
    return false;
  }
  try {
    const parsed = JSON.parse(customAttributes) as Record<string, unknown>;
    return parsed.admin === true || parsed.role === 'admin';
  } catch {
    return false;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<RequestActor | null> {
  if (!FIREBASE_WEB_API_KEY || !idToken || idToken.length > 4096) {
    return null;
  }

  const hash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(hash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.actor;
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        customAttributes?: string;
      }>;
    };

    const fbUser = data.users?.[0];
    if (!fbUser?.localId) {
      return null;
    }

    const email = (fbUser.email || '').trim();
    const emailVerified = Boolean(fbUser.emailVerified);
    const hasAdminClaim =
      emailVerified && parseAdminClaimFromCustomAttributes(fbUser.customAttributes);

    const actor: RequestActor = {
      userId: fbUser.localId,
      name: (fbUser.displayName || email.split('@')[0] || 'FindIt Member').slice(0, 120),
      email,
      role: hasAdminClaim ? 'admin' : 'user',
      emailVerified,
      hasAdminClaim,
      isDemo: false,
    };

    tokenCache.set(hash, { actor, expiresAt: Date.now() + 30_000 });
    return actor;
  } catch {
    return null;
  }
}

export async function resolveRequestActor(
  req: Request,
  _lookupStoredRole?: (userId: string) => 'user' | 'admin' | null
): Promise<RequestActor | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      return null;
    }
    return verified;
  }

  // Isolated Demo Mode personas (strictly non-admin user role; never grants admin or real account access)
  const rawDemoHeader = req.headers['x-findit-demo-user'];
  const requestedDemoId =
    typeof rawDemoHeader === 'string' && rawDemoHeader.trim()
      ? rawDemoHeader.trim()
      : DEMO_USERS[0].userId;

  const demoUser = DEMO_USER_MAP.get(requestedDemoId) || DEMO_USERS[0];
  return {
    userId: demoUser.userId,
    name: demoUser.name,
    email: demoUser.email,
    role: 'user',
    emailVerified: false,
    hasAdminClaim: false,
    isDemo: true,
  };
}

export function isVerifiedFirebaseAdmin(actor: RequestActor): boolean {
  return !actor.isDemo && actor.emailVerified && actor.hasAdminClaim && actor.role === 'admin';
}

export function canAdminActOnRecord(actor: RequestActor, _recordIsDemo?: boolean): boolean {
  return isVerifiedFirebaseAdmin(actor);
}
