import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  ItemReport,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
  RecoveryCase,
  UserProfile,
} from '../types/findit';

export async function syncAuthenticatedUserProfile(firebaseUser: User): Promise<UserProfile> {
  const userId = firebaseUser.uid;
  const email = firebaseUser.email || '';
  const tokenResult = await firebaseUser.getIdTokenResult().catch(() => null);
  const hasVerifiedAdminClaim =
    Boolean(firebaseUser.emailVerified) &&
    Boolean(tokenResult?.claims?.admin === true || tokenResult?.claims?.role === 'admin');
  const displayName = (firebaseUser.displayName || email.split('@')[0] || 'FindIt Member').slice(0, 120);

  const profileRef = doc(db, 'users', userId);
  const privateRef = doc(db, 'users', userId, 'private', 'info');

  const role: 'user' | 'admin' = hasVerifiedAdminClaim ? 'admin' : 'user';
  let createdAt = new Date().toISOString();

  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : createdAt;
    } else {
      await setDoc(profileRef, {
        userId,
        name: displayName,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (email) {
      await setDoc(
        privateRef,
        {
          userId,
          email: email.slice(0, 254),
          contactPreference: 'in_app',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
  }

  return {
    userId,
    name: displayName,
    email,
    role,
    contactPreference: 'in_app',
    createdAt,
  };
}

export async function saveItemReportToFirestore(report: ItemReport): Promise<void> {
  const collectionName = report.reportType === 'lost' ? 'lostItems' : 'foundItems';
  const publicRef = doc(db, collectionName, report.reportId);
  const privateRef = doc(db, collectionName, report.reportId, 'private', 'details');

  // Truncate & sanitize strictly per firebase-blueprint.json boundaries
  const safeImages = report.imageUrls
    .filter((u) => typeof u === 'string' && u.length <= 1024 && !u.startsWith('data:'))
    .slice(0, 5);

  const publicPayload: Record<string, unknown> = {
    reportId: report.reportId,
    reportType: report.reportType,
    userId: report.userId,
    reporterName: report.reporterName.slice(0, 120),
    itemName: report.itemName.slice(0, 140),
    category: report.category,
    description: report.description.slice(0, 2000),
    imageUrls: safeImages,
    brand: (report.brand || '').slice(0, 100),
    color: (report.color || '').slice(0, 60),
    distinguishingFeatures: (report.distinguishingFeatures || '').slice(0, 600),
    eventDate: report.eventDate.slice(0, 32),
    eventTime: (report.eventTime || '').slice(0, 32),
    location: report.location.slice(0, 200),
    city: report.city.slice(0, 100),
    approxLat: Number.isFinite(report.approxLat) ? report.approxLat : 0,
    approxLng: Number.isFinite(report.approxLng) ? report.approxLng : 0,
    contactPreference: report.contactPreference || 'in_app',
    status: report.status,
    visibility: report.visibility || 'public',
    isDemo: Boolean(report.isDemo),
    aiExtractedSummary: (report.aiExtractedSummary || '').slice(0, 600),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (report.itemCustodyStatus) {
    publicPayload.itemCustodyStatus = report.itemCustodyStatus.slice(0, 80);
  }
  if (report.isDuplicateOf) {
    publicPayload.isDuplicateOf = report.isDuplicateOf.slice(0, 128);
  }

  try {
    await setDoc(publicRef, publicPayload);
    await setDoc(privateRef, {
      reportId: report.reportId,
      userId: report.userId,
      privateIdentifyingDetails: (report.privateIdentifyingDetails || '').slice(0, 1000),
      safeStorageNotes: (report.safeStorageNotes || '').slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${report.reportId}`);
  }
}

export async function saveMatchToFirestore(match: MatchRecord): Promise<void> {
  const ref = doc(db, 'matches', match.matchId);
  try {
    await setDoc(ref, {
      matchId: match.matchId,
      investigationId: match.investigationId.slice(0, 64),
      lostReportId: match.lostReportId,
      foundReportId: match.foundReportId,
      lostOwnerId: match.lostOwnerId,
      foundOwnerId: match.foundOwnerId,
      confidenceScore: match.confidenceScore,
      confidenceTier: match.confidenceTier,
      matchingFactors: match.matchingFactors,
      explanation: match.explanation.slice(0, 1500),
      recommendedAction: match.recommendedAction.slice(0, 400),
      aiSource: match.aiSource,
      verificationStatus: match.verificationStatus,
      isDemo: Boolean(match.isDemo),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `matches/${match.matchId}`);
  }
}

export async function saveNotificationToFirestore(notification: NotificationRecord): Promise<void> {
  const ref = doc(db, 'notifications', notification.notificationId);
  const payload: Record<string, unknown> = {
    notificationId: notification.notificationId,
    userId: notification.userId,
    title: notification.title.slice(0, 160),
    message: notification.message.slice(0, 600),
    type: notification.type,
    read: Boolean(notification.read),
    createdAt: serverTimestamp(),
  };
  if (notification.relatedMatchId) {
    payload.relatedMatchId = notification.relatedMatchId.slice(0, 128);
  }
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notification.notificationId}`);
  }
}

export async function markNotificationReadInFirestore(notificationId: string): Promise<void> {
  const ref = doc(db, 'notifications', notificationId);
  try {
    await updateDoc(ref, { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function saveRecoveryCaseToFirestore(recCase: RecoveryCase): Promise<void> {
  const ref = doc(db, 'recoveryCases', recCase.recoveryId);
  try {
    await setDoc(ref, {
      recoveryId: recCase.recoveryId,
      caseCode: recCase.caseCode.slice(0, 32),
      matchId: recCase.matchId,
      lostOwnerId: recCase.lostOwnerId,
      foundOwnerId: recCase.foundOwnerId,
      status: recCase.status,
      handoffMethod: (recCase.handoffMethod || '').slice(0, 200),
      timeline: recCase.timeline.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `recoveryCases/${recCase.recoveryId}`);
  }
}

export async function saveMatchMessageToFirestore(message: MatchMessage): Promise<void> {
  const ref = doc(db, 'matches', message.matchId, 'messages', message.messageId);
  try {
    await setDoc(ref, {
      messageId: message.messageId,
      matchId: message.matchId,
      senderId: message.senderId,
      senderName: message.senderName.slice(0, 120),
      body: message.body.slice(0, 1000),
      flagged: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `matches/${message.matchId}/messages/${message.messageId}`
    );
  }
}

export async function saveModerationItemToFirestore(item: ModerationItem): Promise<void> {
  const ref = doc(db, 'moderationQueue', item.itemId);
  try {
    await setDoc(ref, {
      itemId: item.itemId,
      targetType: item.targetType,
      targetId: item.targetId,
      category: item.category,
      reason: item.reason.slice(0, 600),
      reportedBy: item.reportedBy,
      status: item.status,
      ...(item.resolutionNotes ? { resolutionNotes: item.resolutionNotes.slice(0, 600) } : {}),
      ...(item.resolvedBy ? { resolvedBy: item.resolvedBy } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `moderationQueue/${item.itemId}`);
  }
}

export async function saveVerificationToFirestore(
  record: import('../types/findit').VerificationRecord
): Promise<void> {
  const ref = doc(db, 'verifications', record.verificationId);
  try {
    await setDoc(ref, {
      verificationId: record.verificationId,
      matchId: record.matchId,
      claimantId: record.claimantId,
      finderId: record.finderId,
      questions: record.questions.slice(0, 5),
      submittedAnswers: record.submittedAnswers.slice(0, 5),
      assessmentScore: record.assessmentScore,
      assessmentReasoning: record.assessmentReasoning.slice(0, 1000),
      reviewStatus: record.reviewStatus,
      ...(record.reviewedBy ? { reviewedBy: record.reviewedBy } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `verifications/${record.verificationId}`);
  }
}

export async function updateReportVisibilityInFirestore(
  reportType: 'lost' | 'found',
  reportId: string,
  visibility: 'public' | 'flagged' | 'archived'
): Promise<void> {
  const collectionName = reportType === 'lost' ? 'lostItems' : 'foundItems';
  const ref = doc(db, collectionName, reportId);
  try {
    await updateDoc(ref, {
      visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${reportId}`);
  }
}

export async function fetchPublicReportsFromFirestore(): Promise<{
  lostItems: ItemReport[];
  foundItems: ItemReport[];
}> {
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>): ItemReport[] =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const toIso = (val: unknown) =>
        val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function'
          ? (val as { toDate: () => Date }).toDate().toISOString()
          : new Date().toISOString();
      return {
        reportId: String(data.reportId || d.id),
        reportType: data.reportType === 'found' ? 'found' : 'lost',
        userId: String(data.userId || ''),
        reporterName: String(data.reporterName || 'Member'),
        itemName: String(data.itemName || 'Item'),
        category: (data.category as ItemReport['category']) || 'Other',
        description: String(data.description || ''),
        imageUrls: Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : [],
        brand: String(data.brand || ''),
        color: String(data.color || ''),
        distinguishingFeatures: String(data.distinguishingFeatures || ''),
        privateIdentifyingDetails: '',
        eventDate: String(data.eventDate || ''),
        eventTime: String(data.eventTime || ''),
        location: String(data.location || ''),
        city: String(data.city || ''),
        approxLat: Number(data.approxLat || 0),
        approxLng: Number(data.approxLng || 0),
        contactPreference: (data.contactPreference as ItemReport['contactPreference']) || 'in_app',
        itemCustodyStatus: data.itemCustodyStatus ? String(data.itemCustodyStatus) : undefined,
        status: (data.status as ItemReport['status']) || 'report_submitted',
        visibility: (data.visibility as ItemReport['visibility']) || 'public',
        isDuplicateOf: data.isDuplicateOf ? String(data.isDuplicateOf) : undefined,
        isDemo: Boolean(data.isDemo),
        aiExtractedSummary: data.aiExtractedSummary ? String(data.aiExtractedSummary) : undefined,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });

  try {
    const [lostSnap, foundSnap] = await Promise.all([
      getDocs(query(collection(db, 'lostItems'), where('visibility', '==', 'public'), limit(40))),
      getDocs(query(collection(db, 'foundItems'), where('visibility', '==', 'public'), limit(40))),
    ]);
    return {
      lostItems: mapSnap(lostSnap),
      foundItems: mapSnap(foundSnap),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lostItems|foundItems');
  }
}
