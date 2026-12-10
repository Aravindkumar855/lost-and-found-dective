export type UserRole = 'user' | 'admin';

export type ItemCategory =
  | 'Electronics'
  | 'Bags and wallets'
  | 'Documents and IDs'
  | 'Clothing'
  | 'Jewelry'
  | 'Keys'
  | 'Books and stationery'
  | 'Accessories'
  | 'Other';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Electronics',
  'Bags and wallets',
  'Documents and IDs',
  'Clothing',
  'Jewelry',
  'Keys',
  'Books and stationery',
  'Accessories',
  'Other',
];

export type RecoveryStatus =
  | 'report_submitted'
  | 'ai_analysis_in_progress'
  | 'potential_match_found'
  | 'ownership_verification_pending'
  | 'verification_under_review'
  | 'ownership_verified'
  | 'recovery_arranged'
  | 'item_recovered'
  | 'case_closed';

export type ContactPreference = 'in_app' | 'email_relay' | 'campus_desk';

export type ConfidenceTier = 'high' | 'medium' | 'low';

export type VerificationStatus =
  | 'pending'
  | 'questions_sent'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'disputed';

export type NotificationType =
  | 'potential_match'
  | 'high_confidence_match'
  | 'verification_request'
  | 'verification_completed'
  | 'admin_review_required'
  | 'recovery_update';

export type AISource = 'gemini-live' | 'deterministic-fallback';

export interface NotificationPreferences {
  highConfidenceMatches: boolean;
  verificationRequests: boolean;
  recoveryUpdates: boolean;
  smartTagPings: boolean;
}

export interface PrivacySettings {
  maskPublicName: boolean;
  approximateLocationOnly: boolean;
  allowInAppMessaging: boolean;
}

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  contactPreference: ContactPreference;
  city?: string;
  notificationPreferences?: NotificationPreferences;
  privacySettings?: PrivacySettings;
  createdAt: string;
  isDemo?: boolean;
}

export interface ItemReport {
  reportId: string;
  reportType: 'lost' | 'found';
  userId: string;
  reporterName: string;
  itemName: string;
  category: ItemCategory;
  description: string;
  imageUrls: string[];
  brand: string;
  color: string;
  distinguishingFeatures: string;
  /** Withheld from public UI and stored in private subcollection in Firestore */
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
  status: RecoveryStatus;
  visibility: 'public' | 'flagged' | 'archived';
  isDuplicateOf?: string;
  isDemo?: boolean;
  aiExtractedSummary?: string;
  aiVisualTags?: string[];
  aiSource?: AISource;
  createdAt: string;
  updatedAt: string;
}

export interface MatchingFactors {
  descriptionSimilarity: number;
  categorySimilarity: number;
  visualSimilarity: number;
  locationProximity: number;
  timeProximity: number;
  distinguishingCharacteristics: number;
  distanceKm: number | null;
  daysApart: number | null;
}

export interface MatchRecord {
  matchId: string;
  investigationId: string;
  lostReportId: string;
  foundReportId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  confidenceScore: number;
  confidenceTier: ConfidenceTier;
  matchingFactors: MatchingFactors;
  explanation: string;
  recommendedAction: string;
  aiSource: AISource;
  verificationStatus: VerificationStatus;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationRecord {
  verificationId: string;
  matchId: string;
  claimantId: string;
  finderId: string;
  questions: string[];
  submittedAnswers: string[];
  assessmentScore: number | null;
  assessmentReasoning: string;
  reviewStatus: 'pending_answers' | 'needs_admin_review' | 'verified' | 'rejected';
  reviewedBy?: string;
  aiSource: AISource;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedMatchId?: string;
  read: boolean;
  createdAt: string;
}

export interface RecoveryTimelineEvent {
  id: string;
  status: RecoveryStatus;
  title: string;
  description: string;
  actor: string;
  timestamp: string;
}

export interface RecoveryCase {
  recoveryId: string;
  caseCode: string;
  matchId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  status: RecoveryStatus;
  handoffMethod: string;
  handoffPin?: string;
  handoffPinVerified?: boolean;
  handoffVerifiedAt?: string;
  handoffVerifiedBy?: string;
  timeline: RecoveryTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface SmartTagRecord {
  tagId: string;
  tagCode: string;
  ownerId: string;
  ownerAlias: string;
  itemName: string;
  category: ItemCategory;
  color: string;
  rewardNote: string;
  safeInstructions: string;
  status: 'active' | 'pinged' | 'recovered';
  scanCount: number;
  lastPingLocation?: string;
  lastPingNote?: string;
  lastPingedAt?: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface RetraceHotspot {
  place: string;
  reason: string;
  priority: 'high' | 'medium';
  windowHint: string;
}

export interface RetracePlan {
  summary: string;
  hotspots: RetraceHotspot[];
  checklist: string[];
  aiSource: AISource;
}

export interface ForensicTraitRow {
  trait: string;
  lostValue: string;
  foundValue: string;
  verdict: 'match' | 'partial' | 'conflict' | 'missing';
  note: string;
}

export interface MatchMessage {
  messageId: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  flagged: boolean;
  createdAt: string;
}

export interface ModerationItem {
  itemId: string;
  targetType: 'lost_item' | 'found_item' | 'match' | 'verification' | 'message' | 'user';
  targetId: string;
  category: 'duplicate' | 'suspicious' | 'uncertain_verification' | 'dispute' | 'reported_message';
  reason: string;
  reportedBy: string;
  status: 'open' | 'approved' | 'rejected' | 'resolved';
  resolutionNotes?: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantDraftFields {
  reportType?: 'lost' | 'found';
  itemName?: string;
  category?: ItemCategory;
  brand?: string;
  color?: string;
  description?: string;
  distinguishingFeatures?: string;
  eventDate?: string;
  location?: string;
  city?: string;
  imageDataUrl?: string;
}

export interface AssistantCandidateMatch {
  reportId: string;
  reportType: 'lost' | 'found';
  itemName: string;
  category: ItemCategory;
  color: string;
  location: string;
  city: string;
  eventDate: string;
  similarityScore: number;
  linkedMatchId?: string;
  investigationId?: string;
}

export interface AssistantQuickAction {
  id: string;
  label: string;
  type: 'populate_form' | 'open_match' | 'navigate';
  targetView?: AppView;
  matchId?: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imagePreviewUrl?: string;
  extractedFields?: AssistantDraftFields;
  missingFields?: string[];
  matchedCandidates?: AssistantCandidateMatch[];
  suggestedActions?: AssistantQuickAction[];
  privacyTip?: string;
  aiSource?: AISource;
  timestamp: string;
}

export type AppView =
  | 'landing'
  | 'discover'
  | 'item-detail'
  | 'report-lost'
  | 'report-found'
  | 'dashboard'
  | 'map'
  | 'tags'
  | 'settings'
  | 'admin'
  | 'not-found';
