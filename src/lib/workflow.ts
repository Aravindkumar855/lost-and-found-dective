import type {
  ItemReport,
  RecoveryCase,
  RecoveryStatus,
  RecoveryTimelineEvent,
  UserProfile,
} from '../types/findit';

export interface RecoveryStageMeta {
  status: RecoveryStatus;
  label: string;
  shortLabel: string;
  description: string;
}

export const RECOVERY_STAGES: RecoveryStageMeta[] = [
  {
    status: 'report_submitted',
    label: 'Report Submitted',
    shortLabel: 'Submitted',
    description: 'Item report validated and logged with privacy protection.',
  },
  {
    status: 'ai_analysis_in_progress',
    label: 'AI Analysis in Progress',
    shortLabel: 'AI Analysis',
    description: 'Visual attributes, natural language, location, and timestamp indexed.',
  },
  {
    status: 'potential_match_found',
    label: 'Potential Match Found',
    shortLabel: 'Match Found',
    description: 'Candidate match identified with weighted confidence explanation.',
  },
  {
    status: 'ownership_verification_pending',
    label: 'Ownership Verification Pending',
    shortLabel: 'Verification',
    description: 'Claimant invited to answer AI-generated verification questions.',
  },
  {
    status: 'verification_under_review',
    label: 'Verification Under Review',
    shortLabel: 'Admin Review',
    description: 'Answers assessed against withheld details; admin review if uncertain.',
  },
  {
    status: 'ownership_verified',
    label: 'Ownership Verified',
    shortLabel: 'Verified',
    description: 'Ownership confirmed without exposing private contact details.',
  },
  {
    status: 'recovery_arranged',
    label: 'Recovery Arranged',
    shortLabel: 'Arranged',
    description: 'Safe public handoff or campus desk pickup scheduled via in-app relay.',
  },
  {
    status: 'item_recovered',
    label: 'Item Recovered',
    shortLabel: 'Recovered',
    description: 'Owner confirmed physical receipt of the item.',
  },
  {
    status: 'case_closed',
    label: 'Case Closed',
    shortLabel: 'Closed',
    description: 'Case archived and locked with full audit timeline.',
  },
];

export function getStageIndex(status: RecoveryStatus): number {
  return RECOVERY_STAGES.findIndex((s) => s.status === status);
}

export function getStageMeta(status: RecoveryStatus): RecoveryStageMeta {
  return RECOVERY_STAGES.find((s) => s.status === status) ?? RECOVERY_STAGES[0];
}

export function getNextRecoveryStatus(current: RecoveryStatus): RecoveryStatus | null {
  const idx = getStageIndex(current);
  if (idx < 0 || idx >= RECOVERY_STAGES.length - 1) return null;
  return RECOVERY_STAGES[idx + 1].status;
}

export function canTransitionStatus(
  current: RecoveryStatus,
  next: RecoveryStatus,
  role: 'user' | 'admin'
): boolean {
  if (current === 'case_closed' && role !== 'admin') {
    return false;
  }
  const currentIdx = getStageIndex(current);
  const nextIdx = getStageIndex(next);
  if (currentIdx === -1 || nextIdx === -1) return false;
  if (role === 'admin') return true;
  // Standard users can only move forward sequentially (or skip admin review once ownership verified)
  if (nextIdx === currentIdx + 1) return true;
  if (current === 'ownership_verification_pending' && next === 'ownership_verified') return true;
  return false;
}

export function generateCaseCode(matchId: string): string {
  const year = new Date().getFullYear();
  const suffix = matchId
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-4)
    .padStart(4, 'X');
  return `FND-${year}-${suffix}`;
}

export function advanceRecoveryCase(
  existingCase: RecoveryCase,
  nextStatus: RecoveryStatus,
  actorName: string,
  note: string,
  role: 'user' | 'admin'
): RecoveryCase {
  if (!canTransitionStatus(existingCase.status, nextStatus, role)) {
    throw new Error(`Invalid recovery transition from ${existingCase.status} to ${nextStatus}`);
  }
  const stageMeta = getStageMeta(nextStatus);
  const now = new Date().toISOString();
  const event: RecoveryTimelineEvent = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    status: nextStatus,
    title: stageMeta.label,
    description: note || stageMeta.description,
    actor: actorName,
    timestamp: now,
  };

  return {
    ...existingCase,
    status: nextStatus,
    timeline: [...existingCase.timeline, event],
    updatedAt: now,
  };
}

export function canModifyReport(user: UserProfile | null, report: ItemReport): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.userId === report.userId && report.status !== 'case_closed';
}

export function canAccessMatch(
  user: UserProfile | null,
  lostOwnerId: string,
  foundOwnerId: string
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.userId === lostOwnerId || user.userId === foundOwnerId;
}

export function formatRelativeDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  const diffMs = Date.now() - parsed;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
