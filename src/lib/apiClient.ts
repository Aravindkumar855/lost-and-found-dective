import type {
  AISource,
  AssistantCandidateMatch,
  AssistantDraftFields,
  AssistantQuickAction,
  ContactPreference,
  ItemCategory,
  ItemReport,
  MatchingFactors,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
  RecoveryCase,
  RecoveryStatus,
  RetracePlan,
  SmartTagRecord,
  UserProfile,
  VerificationRecord,
} from '../types/findit';

export interface HealthStatus {
  status: string;
  service: string;
  geminiConfigured: boolean;
  model: string;
  backendPersistence?: string;
  counts?: {
    lostItems: number;
    foundItems: number;
    matches: number;
    recoveryCases: number;
  };
  environment: string;
  timestamp: string;
}

export interface BootstrapPayload {
  actor: {
    userId: string;
    name: string;
    email: string;
    role: 'user' | 'admin';
    emailVerified: boolean;
    isDemo: boolean;
  };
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

export interface CreateReportPayload {
  reportType: 'lost' | 'found';
  itemName: string;
  category: ItemCategory;
  description: string;
  imageUrls: string[];
  brand: string;
  color: string;
  distinguishingFeatures: string;
  privateIdentifyingDetails: string;
  safeStorageNotes?: string;
  eventDate: string;
  eventTime: string;
  location: string;
  city: string;
  approxLat: number;
  approxLng: number;
  contactPreference: ContactPreference;
  itemCustodyStatus?: string;
}

export interface CreateReportAPIResponse {
  report: ItemReport;
  matchesFound: MatchRecord[];
  duplicatesFlagged: number;
  moderationItem: ModerationItem | null;
  notifications: NotificationRecord[];
}

export interface AnalyzeItemResponse {
  suggestedCategory: ItemCategory;
  brand: string;
  color: string;
  visualTags: string[];
  distinguishingCharacteristics: string;
  summary: string;
  aiSource: AISource;
}

export interface MatchExplainResponse {
  confidenceScore: number;
  confidenceTier: 'high' | 'medium' | 'low';
  matchingFactors: MatchingFactors;
  explanation: string;
  recommendedAction: string;
  aiSource: AISource;
}

export interface GenerateQuestionsResponse {
  questions: string[];
  aiSource: AISource;
}

export interface EvaluateVerificationResponse {
  score: number;
  verdict: 'verified' | 'needs_admin_review' | 'rejected';
  reasoning: string;
  aiSource: AISource;
}

export interface AssistantResponse {
  reply: string;
  extractedFields: AssistantDraftFields;
  missingFields: string[];
  matchedCandidates: AssistantCandidateMatch[];
  suggestedActions: AssistantQuickAction[];
  privacyTip?: string;
  aiSource: AISource;
}

// Auth header provider configured by FindItContext
let authHeaderResolver: (() => Promise<Record<string, string>>) | null = null;

export function configureApiAuthResolver(
  resolver: () => Promise<Record<string, string>>
): void {
  authHeaderResolver = resolver;
}

async function buildHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const authHeaders = authHeaderResolver ? await authHeaderResolver() : {};
  return {
    ...authHeaders,
    ...extra,
  };
}

async function requestJson<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
  const headers = await buildHeaders(
    options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined
  );
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchHealthStatus(): Promise<HealthStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as HealthStatus;
  } catch {
    return null;
  }
}

// --- Full Backend REST API Client ---

export function fetchBootstrapState(): Promise<BootstrapPayload> {
  return requestJson<BootstrapPayload>('/api/bootstrap');
}

export function createReportAPI(payload: CreateReportPayload): Promise<CreateReportAPIResponse> {
  return requestJson<CreateReportAPIResponse>('/api/reports', {
    method: 'POST',
    body: payload,
  });
}

export function updateReportVisibilityAPI(
  reportType: 'lost' | 'found',
  reportId: string,
  visibility: 'public' | 'flagged' | 'archived'
): Promise<{ report: ItemReport | null }> {
  return requestJson<{ report: ItemReport | null }>(
    `/api/reports/${encodeURIComponent(reportType)}/${encodeURIComponent(reportId)}/visibility`,
    { method: 'PATCH', body: { visibility } }
  );
}

export function flagReportAPI(
  reportType: 'lost' | 'found',
  reportId: string,
  reason: string
): Promise<{ moderationItem: ModerationItem; report: ItemReport }> {
  return requestJson<{ moderationItem: ModerationItem; report: ItemReport }>(
    `/api/reports/${encodeURIComponent(reportType)}/${encodeURIComponent(reportId)}/flag`,
    { method: 'POST', body: { reason } }
  );
}

export function startVerificationAPI(matchId: string): Promise<{
  verification: VerificationRecord;
  match: MatchRecord;
  recoveryCase: RecoveryCase | null;
  notification: NotificationRecord | null;
}> {
  return requestJson('/api/verifications/start', {
    method: 'POST',
    body: { matchId },
  });
}

export function submitVerificationAnswersAPI(
  verificationId: string,
  answers: string[]
): Promise<{
  verification: VerificationRecord;
  match: MatchRecord;
  recoveryCase: RecoveryCase | null;
  moderationItem: ModerationItem | null;
  notification: NotificationRecord;
}> {
  return requestJson(`/api/verifications/${encodeURIComponent(verificationId)}/submit`, {
    method: 'POST',
    body: { answers },
  });
}

export function createRecoveryCaseAPI(matchId: string): Promise<{ recoveryCase: RecoveryCase }> {
  return requestJson('/api/recovery-cases', {
    method: 'POST',
    body: { matchId },
  });
}

export function advanceRecoveryCaseAPI(
  recoveryId: string,
  payload: { nextStatus: RecoveryStatus; note: string; handoffMethod?: string }
): Promise<{ recoveryCase: RecoveryCase; notification: NotificationRecord }> {
  return requestJson(`/api/recovery-cases/${encodeURIComponent(recoveryId)}/advance`, {
    method: 'PATCH',
    body: payload,
  });
}

export function sendMatchMessageAPI(
  matchId: string,
  body: string
): Promise<{ message: MatchMessage }> {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/messages`, {
    method: 'POST',
    body: { body },
  });
}

export function flagMessageAPI(
  messageId: string,
  reason: string
): Promise<{ moderationItem: ModerationItem }> {
  return requestJson(`/api/messages/${encodeURIComponent(messageId)}/flag`, {
    method: 'POST',
    body: { reason },
  });
}

export function markNotificationReadAPI(notificationId: string): Promise<{ ok: boolean }> {
  return requestJson(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsReadAPI(): Promise<{ ok: boolean }> {
  return requestJson('/api/notifications/read-all', { method: 'POST' });
}

export function resolveModerationItemAPI(
  itemId: string,
  status: 'approved' | 'rejected' | 'resolved',
  notes: string
): Promise<{ item: ModerationItem }> {
  return requestJson(`/api/admin/moderation/${encodeURIComponent(itemId)}/resolve`, {
    method: 'POST',
    body: { status, notes },
  });
}

export function adminReviewVerificationAPI(
  verificationId: string,
  decision: 'verified' | 'rejected',
  notes: string
): Promise<{
  verification: VerificationRecord;
  match: MatchRecord | null;
  recoveryCase: RecoveryCase | null;
  notification: NotificationRecord;
}> {
  return requestJson(`/api/admin/verifications/${encodeURIComponent(verificationId)}/review`, {
    method: 'POST',
    body: { decision, notes },
  });
}

// --- Direct AI Utilities ---

export function analyzeItemWithAI(payload: {
  itemName: string;
  description: string;
  category: string;
  brand?: string;
  color?: string;
  imageDataUrl?: string;
}): Promise<AnalyzeItemResponse> {
  return requestJson<AnalyzeItemResponse>('/api/ai/analyze-item', {
    method: 'POST',
    body: payload,
  });
}

export function explainMatchWithAI(
  lostItem: ItemReport,
  foundItem: ItemReport
): Promise<MatchExplainResponse> {
  return requestJson<MatchExplainResponse>('/api/ai/match-explain', {
    method: 'POST',
    body: { lostItem, foundItem },
  });
}

export function generateVerificationQuestionsWithAI(payload: {
  foundItem: ItemReport;
  lostItem?: ItemReport;
  withheldDetails?: string;
}): Promise<GenerateQuestionsResponse> {
  return requestJson<GenerateQuestionsResponse>('/api/ai/verification/generate', {
    method: 'POST',
    body: payload,
  });
}

export function evaluateVerificationWithAI(payload: {
  questions: string[];
  answers: string[];
  withheldDetails: string;
  foundItem: ItemReport;
}): Promise<EvaluateVerificationResponse> {
  return requestJson<EvaluateVerificationResponse>('/api/ai/verification/evaluate', {
    method: 'POST',
    body: payload,
  });
}

export function sendAssistantMessage(payload: {
  message: string;
  history: Array<{ role: string; content: string }>;
  imageDataUrl?: string;
}): Promise<AssistantResponse> {
  return requestJson<AssistantResponse>('/api/ai/assistant', {
    method: 'POST',
    body: payload,
  });
}

// --- Unique AI Detective Features API ---

export function createSmartTagAPI(payload: {
  itemName: string;
  category: ItemCategory;
  color: string;
  rewardNote: string;
  safeInstructions: string;
}): Promise<{ tag: SmartTagRecord }> {
  return requestJson('/api/smart-tags', { method: 'POST', body: payload });
}

export function scanSmartTagAPI(payload: {
  tagCode: string;
  location: string;
  note: string;
}): Promise<{
  tag: SmartTagRecord;
  notification: NotificationRecord;
  ownerMaskedSummary: {
    ownerAlias: string;
    itemName: string;
    safeInstructions: string;
    rewardNote: string;
  };
}> {
  return requestJson('/api/smart-tags/scan', { method: 'POST', body: payload });
}

export function verifyHandoffPinAPI(
  recoveryId: string,
  pin: string
): Promise<{ recoveryCase: RecoveryCase; notification: NotificationRecord }> {
  return requestJson(`/api/recovery-cases/${encodeURIComponent(recoveryId)}/verify-handoff-pin`, {
    method: 'POST',
    body: { pin },
  });
}

export function fetchRetracePlanAPI(payload: {
  reportId?: string;
  item?: ItemReport;
}): Promise<RetracePlan> {
  return requestJson<RetracePlan>('/api/ai/retrace-plan', {
    method: 'POST',
    body: payload,
  });
}

export interface DuplicatePreviewHit {
  existingReportId: string;
  similarityScore: number;
  reason: string;
  itemName: string;
  location: string;
  city: string;
  eventDate: string;
}

export function checkDuplicatesAPI(payload: {
  reportType: 'lost' | 'found';
  itemName: string;
  category: ItemCategory;
  description: string;
  brand?: string;
  color?: string;
  distinguishingFeatures?: string;
  eventDate?: string;
  location?: string;
  city?: string;
  approxLat?: number;
  approxLng?: number;
}): Promise<{ duplicates: DuplicatePreviewHit[] }> {
  return requestJson<{ duplicates: DuplicatePreviewHit[] }>('/api/reports/check-duplicates', {
    method: 'POST',
    body: payload,
  });
}

export function reanalyzeMatchAPI(matchId: string): Promise<{ match: MatchRecord }> {
  return requestJson<{ match: MatchRecord }>(
    `/api/matches/${encodeURIComponent(matchId)}/reanalyze`,
    { method: 'POST' }
  );
}

export function updateProfileAPI(payload: {
  name?: string;
  city?: string;
  contactPreference?: ContactPreference;
  notificationPreferences?: {
    highConfidenceMatches: boolean;
    verificationRequests: boolean;
    recoveryUpdates: boolean;
    smartTagPings: boolean;
  };
  privacySettings?: {
    maskPublicName: boolean;
    approximateLocationOnly: boolean;
    allowInAppMessaging: boolean;
  };
}): Promise<{ profile: UserProfile }> {
  return requestJson<{ profile: UserProfile }>('/api/profile', {
    method: 'PATCH',
    body: payload,
  });
}
