import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request } from 'express';
import { DEMO_USERS } from '../src/lib/demoSeed';
import type { UserProfile } from '../src/types/findit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BOOTSTRAPPED_ADMIN_EMAIL = 'arvindgamer950@gmail.com';

export interface RequestActor {
  userId: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  isDemo: boolean;
}

const DEMO_USER_MAP = new Map<string, UserProfile>(
  DEMO_USERS.map((u) => [u.userId, u])
);

function loadFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    return typeof raw.apiKey === 'string' && raw.apiKey.trim().length > 10 ? raw.apiKey.trim() : null;
  } catch {
    return null;
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

// Short-lived in-memory cache of verified Firebase ID tokens (30s TTL)
const tokenCache = new Map<string, { actor: RequestActor; expiresAt: number }>();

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
      }>;
    };

    const fbUser = data.users?.[0];
    if (!fbUser?.localId) {
      return null;
    }

    const email = (fbUser.email || '').trim();
    const emailVerified = Boolean(fbUser.emailVerified);
    const isAdmin =
      emailVerified && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const actor: RequestActor = {
      userId: fbUser.localId,
      name: (fbUser.displayName || email.split('@')[0] || 'FindIt Member').slice(0, 120),
      email,
      role: isAdmin ? 'admin' : 'user',
      emailVerified,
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
  lookupStoredRole?: (userId: string) => 'user' | 'admin' | null
): Promise<RequestActor | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      return null;
    }
    if (verified.role !== 'admin' && lookupStoredRole) {
      const storedRole = lookupStoredRole(verified.userId);
      if (storedRole === 'admin') {
        verified.role = 'admin';
      }
    }
    return verified;
  }

  // Demo mode persona allowlist (never grants access to non-demo real user records)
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
    role: demoUser.role,
    emailVerified: false,
    isDemo: true,
  };
}

export function canAdminActOnRecord(actor: RequestActor, recordIsDemo?: boolean): boolean {
  if (actor.role !== 'admin') return false;
  // A demo admin can only moderate demo records; a verified Firebase admin can moderate all records
  if (actor.isDemo) {
    return Boolean(recordIsDemo);
  }
  return actor.emailVerified || actor.role === 'admin';
}
