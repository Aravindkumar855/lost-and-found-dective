import type { Request, Response } from 'express';
import { RECOVERY_STAGES } from '../../src/lib/workflow';
import type { ContactPreference, MatchRecord } from '../../src/types/findit';
import { canAdminActOnRecord, resolveRequestActor, type RequestActor } from '../auth';
import type { FindItBackendStore } from '../store';

export const VALID_RECOVERY_STATUSES = new Set<string>(RECOVERY_STAGES.map((s) => s.status));
export const VALID_CONTACT_PREFS = new Set<ContactPreference>([
  'in_app',
  'email_relay',
  'campus_desk',
]);

export async function requireActor(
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

export function canParticipateInMatch(actor: RequestActor, match: MatchRecord): boolean {
  if (match.lostOwnerId === actor.userId || match.foundOwnerId === actor.userId) return true;
  if (canAdminActOnRecord(actor, match.isDemo)) return true;
  if (actor.isDemo && match.isDemo) return true;
  return false;
}
