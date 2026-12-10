import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase';
import { createDemoDataset, DEMO_USERS } from '../lib/demoSeed';
import {
  adminReviewVerificationAPI,
  advanceRecoveryCaseAPI,
  configureApiAuthResolver,
  createRecoveryCaseAPI,
  createReportAPI,
  createSmartTagAPI,
  fetchBootstrapState,
  fetchHealthStatus,
  fetchRetracePlanAPI,
  flagMessageAPI,
  flagReportAPI,
  markAllNotificationsReadAPI,
  markNotificationReadAPI,
  reanalyzeMatchAPI,
  resolveModerationItemAPI,
  scanSmartTagAPI,
  sendMatchMessageAPI,
  startVerificationAPI,
  submitVerificationAnswersAPI,
  updateProfileAPI,
  updateReportVisibilityAPI,
  verifyHandoffPinAPI,
  type HealthStatus,
} from '../lib/apiClient';
import { validateItemReportInput } from '../lib/matchingEngine';
import { buildPathForView, parseRouteFromPath } from '../lib/router';
import { generateCaseCode, getStageMeta } from '../lib/workflow';
import {
  fetchPublicReportsFromFirestore,
  markNotificationReadInFirestore,
  saveItemReportToFirestore,
  saveMatchMessageToFirestore,
  saveMatchToFirestore,
  saveModerationItemToFirestore,
  saveNotificationToFirestore,
  saveRecoveryCaseToFirestore,
  saveVerificationToFirestore,
  syncAuthenticatedUserProfile,
  updateReportVisibilityInFirestore,
} from '../lib/firestoreStore';
import type {
  AppView,
  AssistantDraftFields,
  ContactPreference,
  ItemCategory,
  ItemReport,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationPreferences,
  NotificationRecord,
  PrivacySettings,
  RecoveryCase,
  RecoveryStatus,
  RetracePlan,
  SmartTagRecord,
  UserProfile,
  VerificationRecord,
} from '../types/findit';

export interface SubmitReportInput {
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

export interface SubmitReportResult {
  report: ItemReport;
  matchesFound: MatchRecord[];
  duplicatesFlagged: number;
}

interface FindItContextValue {
  view: AppView;
  setView: (view: AppView) => void;
  authReady: boolean;
  isLoadingData: boolean;
  isFirebaseAuthenticated: boolean;
  currentUser: UserProfile;
  isDemoMode: boolean;
  health: HealthStatus | null;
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
  blockedUserIds: string[];
  selectedMatchId: string | null;
  setSelectedMatchId: (id: string | null) => void;
  selectedReportId: string | null;
  setSelectedReportId: (id: string | null) => void;
  openItemDetail: (reportId: string) => void;
  discoverTypeFilter: 'all' | 'lost' | 'found';
  setDiscoverTypeFilter: (filter: 'all' | 'lost' | 'found') => void;
  assistantDraft: AssistantDraftFields | null;
  setAssistantDraft: (draft: AssistantDraftFields | null) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  notificationDrawerOpen: boolean;
  setNotificationDrawerOpen: (open: boolean) => void;
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
  clearToast: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  switchDemoPersona: (userId: string) => void;
  submitReport: (input: SubmitReportInput) => Promise<SubmitReportResult>;
  startVerification: (matchId: string) => Promise<VerificationRecord>;
  submitVerificationAnswers: (verificationId: string, answers: string[]) => Promise<VerificationRecord>;
  advanceCaseStatus: (
    recoveryId: string,
    nextStatus: RecoveryStatus,
    note: string,
    handoffMethod?: string
  ) => Promise<void>;
  verifyHandoffPin: (recoveryId: string, pin: string) => Promise<RecoveryCase>;
  createOrGetRecoveryCase: (matchId: string) => RecoveryCase;
  sendMatchMessage: (matchId: string, body: string) => Promise<void>;
  flagMessage: (messageId: string, reason: string) => void;
  blockUser: (userId: string) => void;
  unblockUser: (userId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  refreshState: () => Promise<void>;
  reanalyzeMatch: (matchId: string) => Promise<MatchRecord>;
  updateUserProfile: (payload: {
    name?: string;
    city?: string;
    contactPreference?: ContactPreference;
    notificationPreferences?: NotificationPreferences;
    privacySettings?: PrivacySettings;
  }) => Promise<UserProfile>;
  createSmartTag: (payload: {
    itemName: string;
    category: ItemCategory;
    color: string;
    rewardNote: string;
    safeInstructions: string;
  }) => Promise<SmartTagRecord>;
  scanSmartTag: (payload: {
    tagCode: string;
    location: string;
    note: string;
  }) => Promise<{
    tag: SmartTagRecord;
    ownerMaskedSummary: {
      ownerAlias: string;
      itemName: string;
      safeInstructions: string;
      rewardNote: string;
    };
  }>;
  fetchRetracePlan: (item: ItemReport) => Promise<RetracePlan>;
  resolveModerationItem: (
    itemId: string,
    status: 'approved' | 'rejected' | 'resolved',
    notes: string
  ) => void;
  adminReviewVerification: (
    verificationId: string,
    decision: 'verified' | 'rejected',
    notes: string
  ) => void;
  adminUpdateReportVisibility: (
    reportId: string,
    reportType: 'lost' | 'found',
    visibility: 'public' | 'flagged' | 'archived'
  ) => void;
  adminFlagReport: (reportId: string, reportType: 'lost' | 'found', reason: string) => void;
}

const FindItContext = createContext<FindItContextValue | null>(null);

export function FindItProvider({ children }: { children: React.ReactNode }) {
  const initialDemo = useMemo(() => createDemoDataset(), []);

  const initialPathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const initialIsNotifications = initialPathname.replace(/\/+$/, '') === '/notifications';

  const initialRoute = useMemo(
    () =>
      initialIsNotifications
        ? { view: 'dashboard' as AppView, reportId: null }
        : parseRouteFromPath(initialPathname),
    [initialIsNotifications, initialPathname]
  );

  const [view, setViewState] = useState<AppView>(initialRoute.view);
  const [authReady, setAuthReady] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isFirebaseAuthenticated, setIsFirebaseAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile>(DEMO_USERS[0]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const [users, setUsers] = useState<UserProfile[]>(initialDemo.users);
  const [lostItems, setLostItems] = useState<ItemReport[]>(initialDemo.lostItems);
  const [foundItems, setFoundItems] = useState<ItemReport[]>(initialDemo.foundItems);
  const [matches, setMatches] = useState<MatchRecord[]>(initialDemo.matches);
  const [verifications, setVerifications] = useState<VerificationRecord[]>(initialDemo.verifications);
  const [notifications, setNotifications] = useState<NotificationRecord[]>(initialDemo.notifications);
  const [recoveryCases, setRecoveryCases] = useState<RecoveryCase[]>(initialDemo.recoveryCases);
  const [messages, setMessages] = useState<MatchMessage[]>(initialDemo.messages);
  const [moderationQueue, setModerationQueue] = useState<ModerationItem[]>(initialDemo.moderationQueue);
  const [smartTags, setSmartTags] = useState<SmartTagRecord[]>(initialDemo.smartTags);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>('match_demo_2');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(initialRoute.reportId);
  const [discoverTypeFilter, setDiscoverTypeFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [assistantDraft, setAssistantDraft] = useState<AssistantDraftFields | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notificationDrawerOpen, setNotificationDrawerOpenState] = useState(initialIsNotifications);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const currentUserRef = useRef<UserProfile>(currentUser);
  const isFirebaseAuthRef = useRef<boolean>(isFirebaseAuthenticated);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    isFirebaseAuthRef.current = isFirebaseAuthenticated;
  }, [isFirebaseAuthenticated]);

  // Configure API auth header resolver once (reads live Firebase ID token or active Demo persona)
  useEffect(() => {
    configureApiAuthResolver(async (): Promise<Record<string, string>> => {
      if (isFirebaseAuthRef.current && auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          return { Authorization: `Bearer ${token}` };
        } catch {
          // Fall through to demo header if token refresh fails
        }
      }
      return { 'X-FindIt-Demo-User': currentUserRef.current.userId };
    });
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ type, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const setView = useCallback(
    (nextView: AppView) => {
      clearToast();
      setViewState(nextView);
      if (typeof window !== 'undefined') {
        const nextPath = buildPathForView(
          nextView,
          nextView === 'item-detail' ? selectedReportId : null
        );
        if (nextPath && window.location.pathname !== nextPath) {
          window.history.pushState({ view: nextView }, '', nextPath);
        }
      }
    },
    [clearToast, selectedReportId]
  );

  const setNotificationDrawerOpen = useCallback(
    (open: boolean) => {
      setNotificationDrawerOpenState(open);
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
        if (open) {
          if (currentPath !== '/notifications') {
            window.history.pushState({ view, notificationDrawer: true }, '', '/notifications');
          }
        } else if (currentPath === '/notifications') {
          const restorePath =
            buildPathForView(view, view === 'item-detail' ? selectedReportId : null) || '/';
          window.history.replaceState({ view }, '', restorePath);
        }
      }
    },
    [view, selectedReportId]
  );

  // Synchronize view when user navigates with browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      clearToast();
      const rawPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (rawPath === '/notifications') {
        setViewState('dashboard');
        setNotificationDrawerOpenState(true);
        return;
      }
      setNotificationDrawerOpenState(false);
      const parsed = parseRouteFromPath(window.location.pathname);
      setViewState(parsed.view);
      setSelectedReportId(parsed.reportId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [clearToast]);

  const hydrateFromBackend = useCallback(async () => {
    try {
      const data = await fetchBootstrapState();
      setUsers(data.users);
      const syncedCurrent = data.users.find((u) => u.userId === currentUserRef.current.userId);
      if (syncedCurrent) {
        currentUserRef.current = syncedCurrent;
        setCurrentUser(syncedCurrent);
      }
      setLostItems(data.lostItems);
      setFoundItems(data.foundItems);
      setMatches(data.matches);
      setVerifications(data.verifications);
      setNotifications(data.notifications);
      setRecoveryCases(data.recoveryCases);
      setMessages(data.messages);
      setModerationQueue(data.moderationQueue);
      if (Array.isArray(data.smartTags)) {
        setSmartTags(data.smartTags);
      }
      setSelectedMatchId((prev) => {
        if (prev && data.matches.some((m) => m.matchId === prev)) return prev;
        return data.matches[0]?.matchId || null;
      });
    } catch (err) {
      console.warn('Backend bootstrap sync notice:', err instanceof Error ? err.message : err);
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  const openItemDetail = useCallback(
    (reportId: string) => {
      clearToast();
      setSelectedReportId(reportId);
      setViewState('item-detail');
      if (typeof window !== 'undefined') {
        const nextPath = buildPathForView('item-detail', reportId);
        if (nextPath && window.location.pathname !== nextPath) {
          window.history.pushState({ view: 'item-detail', reportId }, '', nextPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearToast]
  );

  // Boot check: server health + live backend bootstrap + Firestore connection test + Auth observer
  useEffect(() => {
    let active = true;
    fetchHealthStatus().then((h) => {
      if (active && h) setHealth(h);
    });
    testFirestoreConnection().catch(() => {});
    hydrateFromBackend();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (fbUser) {
        try {
          const synced = await syncAuthenticatedUserProfile(fbUser);
          currentUserRef.current = synced;
          isFirebaseAuthRef.current = true;
          setCurrentUser(synced);
          setIsFirebaseAuthenticated(true);

          // Hydrate scoped backend state with verified Firebase Bearer token
          await hydrateFromBackend();

          // Merge any Firestore-stored public reports from other sessions
          const remote = await fetchPublicReportsFromFirestore().catch(() => null);
          if (remote && active) {
            if (remote.lostItems.length > 0) {
              setLostItems((prev) => {
                const existingIds = new Set(prev.map((r) => r.reportId));
                return [...remote.lostItems.filter((r) => !existingIds.has(r.reportId)), ...prev];
              });
            }
            if (remote.foundItems.length > 0) {
              setFoundItems((prev) => {
                const existingIds = new Set(prev.map((r) => r.reportId));
                return [...remote.foundItems.filter((r) => !existingIds.has(r.reportId)), ...prev];
              });
            }
          }
        } catch (err) {
          console.error('Auth profile sync warning:', err);
        }
      } else {
        isFirebaseAuthRef.current = false;
        setIsFirebaseAuthenticated(false);
      }
      setAuthReady(true);
    });

    const handleFocus = () => {
      hydrateFromBackend();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      unsub();
    };
  }, [hydrateFromBackend]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const profile = await syncAuthenticatedUserProfile(result.user);
        currentUserRef.current = profile;
        isFirebaseAuthRef.current = true;
        setCurrentUser(profile);
        setIsFirebaseAuthenticated(true);
        setAuthModalOpen(false);
        await hydrateFromBackend();
        showToast('success', `Signed in as ${profile.name} (${profile.role === 'admin' ? 'Admin' : 'Member'}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or unavailable.';
      showToast('error', msg);
    }
  }, [hydrateFromBackend, showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      isFirebaseAuthRef.current = false;
      currentUserRef.current = DEMO_USERS[0];
      setIsFirebaseAuthenticated(false);
      setCurrentUser(DEMO_USERS[0]);
      await hydrateFromBackend();
      showToast('info', 'Signed out. Switched back to Demo Mode.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to sign out.');
    }
  }, [hydrateFromBackend, showToast]);

  const switchDemoPersona = useCallback(
    (userId: string) => {
      const found = users.find((u) => u.userId === userId) || DEMO_USERS.find((u) => u.userId === userId);
      if (!found) return;
      isFirebaseAuthRef.current = false;
      currentUserRef.current = found;
      setCurrentUser(found);
      setIsFirebaseAuthenticated(false);
      setAuthModalOpen(false);
      hydrateFromBackend();
      showToast(
        'info',
        `Demo Mode active as ${found.name} (${found.role === 'admin' ? 'Admin' : 'General User'}).`
      );
    },
    [users, hydrateFromBackend, showToast]
  );

  const submitReport = useCallback(
    async (input: SubmitReportInput): Promise<SubmitReportResult> => {
      const validation = validateItemReportInput(input);
      if (!validation.valid) {
        const firstErr = Object.values(validation.errors)[0] || 'Invalid form fields.';
        throw new Error(firstErr);
      }

      const res = await createReportAPI(input);

      if (input.reportType === 'lost') {
        setLostItems((prev) => [res.report, ...prev.filter((r) => r.reportId !== res.report.reportId)]);
      } else {
        setFoundItems((prev) => [res.report, ...prev.filter((r) => r.reportId !== res.report.reportId)]);
      }

      if (res.moderationItem) {
        setModerationQueue((prev) => [res.moderationItem!, ...prev]);
      }

      if (res.matchesFound.length > 0) {
        setMatches((prev) => {
          const existingIds = new Set(prev.map((m) => m.matchId));
          const fresh = res.matchesFound.filter((m) => !existingIds.has(m.matchId));
          return [...fresh, ...prev];
        });
        setSelectedMatchId(res.matchesFound[0].matchId);
      }

      if (res.notifications.length > 0) {
        setNotifications((prev) => [...res.notifications, ...prev]);
      }

      // Mirror to Cloud Firestore when authenticated with Firebase
      if (isFirebaseAuthRef.current) {
        saveItemReportToFirestore({
          ...res.report,
          privateIdentifyingDetails: input.privateIdentifyingDetails,
          safeStorageNotes: input.safeStorageNotes,
        }).catch(() => {});
        if (res.moderationItem) {
          saveModerationItemToFirestore(res.moderationItem).catch(() => {});
        }
        for (const m of res.matchesFound) {
          saveMatchToFirestore(m).catch(() => {});
        }
        for (const n of res.notifications) {
          if (n.userId === currentUserRef.current.userId) {
            saveNotificationToFirestore(n).catch(() => {});
          }
        }
      }

      showToast(
        'success',
        res.matchesFound.length > 0
          ? `Report ${res.report.reportId} saved — AI discovered ${res.matchesFound.length} potential match${res.matchesFound.length > 1 ? 'es' : ''}!`
          : `Report ${res.report.reportId} saved and indexed for continuous AI monitoring.`
      );

      return {
        report: res.report,
        matchesFound: res.matchesFound,
        duplicatesFlagged: res.duplicatesFlagged,
      };
    },
    [showToast]
  );

  const createOrGetRecoveryCase = useCallback(
    (matchId: string): RecoveryCase => {
      const existing = recoveryCases.find((c) => c.matchId === matchId);
      if (existing) return existing;

      const match = matches.find((m) => m.matchId === matchId);
      const now = new Date().toISOString();
      const optimistic: RecoveryCase = {
        recoveryId: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        caseCode: generateCaseCode(matchId),
        matchId,
        lostOwnerId: match?.lostOwnerId || currentUser.userId,
        foundOwnerId: match?.foundOwnerId || currentUser.userId,
        status: 'potential_match_found',
        handoffMethod: 'In-app safe public handoff (unlocked once ownership is verified)',
        timeline: [
          {
            id: `evt_${Date.now()}`,
            status: 'potential_match_found',
            title: 'Recovery Case Opened',
            description: `Case initialized from AI investigation ${match?.investigationId || matchId}.`,
            actor: 'FindIt AI Agent',
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      setRecoveryCases((prev) => [optimistic, ...prev]);

      createRecoveryCaseAPI(matchId)
        .then(({ recoveryCase }) => {
          setRecoveryCases((prev) => [
            recoveryCase,
            ...prev.filter((c) => c.matchId !== matchId),
          ]);
          if (isFirebaseAuthRef.current) {
            saveRecoveryCaseToFirestore(recoveryCase).catch(() => {});
          }
        })
        .catch(() => {});

      return optimistic;
    },
    [recoveryCases, matches, currentUser.userId]
  );

  const startVerification = useCallback(
    async (matchId: string): Promise<VerificationRecord> => {
      const res = await startVerificationAPI(matchId);

      setVerifications((prev) => [
        res.verification,
        ...prev.filter((v) => v.verificationId !== res.verification.verificationId),
      ]);
      setMatches((prev) => prev.map((m) => (m.matchId === res.match.matchId ? res.match : m)));
      if (res.recoveryCase) {
        setRecoveryCases((prev) => [
          res.recoveryCase!,
          ...prev.filter((c) => c.recoveryId !== res.recoveryCase!.recoveryId),
        ]);
      }
      if (res.notification) {
        setNotifications((prev) => [res.notification!, ...prev]);
      }

      if (isFirebaseAuthRef.current) {
        saveVerificationToFirestore(res.verification).catch(() => {});
        saveMatchToFirestore(res.match).catch(() => {});
        if (res.recoveryCase) saveRecoveryCaseToFirestore(res.recoveryCase).catch(() => {});
        if (res.notification && res.notification.userId === currentUserRef.current.userId) {
          saveNotificationToFirestore(res.notification).catch(() => {});
        }
      }

      return res.verification;
    },
    []
  );

  const submitVerificationAnswers = useCallback(
    async (verificationId: string, answers: string[]): Promise<VerificationRecord> => {
      const res = await submitVerificationAnswersAPI(verificationId, answers);

      setVerifications((prev) =>
        prev.map((v) => (v.verificationId === verificationId ? res.verification : v))
      );
      setMatches((prev) => prev.map((m) => (m.matchId === res.match.matchId ? res.match : m)));
      if (res.recoveryCase) {
        setRecoveryCases((prev) => [
          res.recoveryCase!,
          ...prev.filter((c) => c.recoveryId !== res.recoveryCase!.recoveryId),
        ]);
      }
      if (res.moderationItem) {
        setModerationQueue((prev) => [res.moderationItem!, ...prev]);
      }
      if (res.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
      }

      if (isFirebaseAuthRef.current) {
        saveVerificationToFirestore(res.verification).catch(() => {});
        saveMatchToFirestore(res.match).catch(() => {});
        if (res.recoveryCase) saveRecoveryCaseToFirestore(res.recoveryCase).catch(() => {});
        if (res.moderationItem) saveModerationItemToFirestore(res.moderationItem).catch(() => {});
        if (res.notification.userId === currentUserRef.current.userId) {
          saveNotificationToFirestore(res.notification).catch(() => {});
        }
      }

      const verdict = res.verification.reviewStatus;
      const score = res.verification.assessmentScore ?? 0;
      showToast(
        verdict === 'verified' ? 'success' : verdict === 'needs_admin_review' ? 'info' : 'error',
        verdict === 'verified'
          ? `Ownership verified (${score}/100)! Recovery handoff unlocked.`
          : verdict === 'needs_admin_review'
            ? `Verification score ${score}/100 — routed to Admin Review Queue.`
            : `Ownership claim not verified (${score}/100).`
      );

      return res.verification;
    },
    [showToast]
  );

  const advanceCaseStatus = useCallback(
    async (
      recoveryId: string,
      nextStatus: RecoveryStatus,
      note: string,
      handoffMethod?: string
    ) => {
      const res = await advanceRecoveryCaseAPI(recoveryId, { nextStatus, note, handoffMethod });

      setRecoveryCases((prev) =>
        prev.map((c) => (c.recoveryId === res.recoveryCase.recoveryId ? res.recoveryCase : c))
      );

      const match = matches.find((m) => m.matchId === res.recoveryCase.matchId);
      if (match) {
        setLostItems((prev) =>
          prev.map((l) => (l.reportId === match.lostReportId ? { ...l, status: nextStatus } : l))
        );
        setFoundItems((prev) =>
          prev.map((f) => (f.reportId === match.foundReportId ? { ...f, status: nextStatus } : f))
        );
      }

      if (res.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
      }

      if (isFirebaseAuthRef.current) {
        saveRecoveryCaseToFirestore(res.recoveryCase).catch(() => {});
        if (res.notification.userId === currentUserRef.current.userId) {
          saveNotificationToFirestore(res.notification).catch(() => {});
        }
      }

      const stage = getStageMeta(nextStatus);
      showToast('success', `Case ${res.recoveryCase.caseCode} advanced to "${stage.label}".`);
    },
    [matches, showToast]
  );

  const verifyHandoffPin = useCallback(
    async (recoveryId: string, pin: string): Promise<RecoveryCase> => {
      const res = await verifyHandoffPinAPI(recoveryId, pin);
      setRecoveryCases((prev) =>
        prev.map((c) => (c.recoveryId === res.recoveryCase.recoveryId ? res.recoveryCase : c))
      );
      const match = matches.find((m) => m.matchId === res.recoveryCase.matchId);
      if (match) {
        setLostItems((prev) =>
          prev.map((l) => (l.reportId === match.lostReportId ? { ...l, status: 'item_recovered' } : l))
        );
        setFoundItems((prev) =>
          prev.map((f) => (f.reportId === match.foundReportId ? { ...f, status: 'item_recovered' } : f))
        );
      }
      if (res.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
      }
      if (isFirebaseAuthRef.current) {
        saveRecoveryCaseToFirestore(res.recoveryCase).catch(() => {});
      }
      showToast('success', `Dual-PIN Handoff confirmed for ${res.recoveryCase.caseCode}! Item marked recovered.`);
      return res.recoveryCase;
    },
    [matches, showToast]
  );

  const createSmartTag = useCallback(
    async (payload: {
      itemName: string;
      category: ItemCategory;
      color: string;
      rewardNote: string;
      safeInstructions: string;
    }): Promise<SmartTagRecord> => {
      const { tag } = await createSmartTagAPI(payload);
      setSmartTags((prev) => [tag, ...prev]);
      showToast('success', `Safe-Return Smart Tag ${tag.tagCode} generated for ${tag.itemName}.`);
      return tag;
    },
    [showToast]
  );

  const scanSmartTag = useCallback(
    async (payload: { tagCode: string; location: string; note: string }) => {
      const res = await scanSmartTagAPI(payload);
      setSmartTags((prev) => prev.map((t) => (t.tagId === res.tag.tagId ? res.tag : t)));
      if (res.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
      }
      showToast('success', `Anonymous finder ping sent to ${res.ownerMaskedSummary.ownerAlias}!`);
      return {
        tag: res.tag,
        ownerMaskedSummary: res.ownerMaskedSummary,
      };
    },
    [showToast]
  );

  const fetchRetracePlan = useCallback(async (item: ItemReport): Promise<RetracePlan> => {
    return fetchRetracePlanAPI({ reportId: item.reportId, item });
  }, []);

  const sendMatchMessage = useCallback(async (matchId: string, body: string) => {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > 1000) {
      throw new Error('Message must be between 1 and 1000 characters.');
    }
    const { message } = await sendMatchMessageAPI(matchId, trimmed);
    setMessages((prev) => [...prev, message]);
    if (isFirebaseAuthRef.current) {
      saveMatchMessageToFirestore(message).catch(() => {});
    }
  }, []);

  const flagMessage = useCallback(
    (messageId: string, reason: string) => {
      setMessages((prev) =>
        prev.map((m) => (m.messageId === messageId ? { ...m, flagged: true } : m))
      );
      flagMessageAPI(messageId, reason)
        .then(({ moderationItem }) => {
          setModerationQueue((prev) => [moderationItem, ...prev]);
          if (isFirebaseAuthRef.current) {
            saveModerationItemToFirestore(moderationItem).catch(() => {});
          }
          showToast('info', 'Message reported to Admin Moderation Queue.');
        })
        .catch((err) => {
          showToast('error', err instanceof Error ? err.message : 'Unable to report message.');
        });
    },
    [showToast]
  );

  const blockUser = useCallback(
    (userId: string) => {
      setBlockedUserIds((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
      showToast('info', 'User blocked from sending further messages in your session.');
    },
    [showToast]
  );

  const unblockUser = useCallback(
    (userId: string) => {
      setBlockedUserIds((prev) => prev.filter((id) => id !== userId));
      showToast('info', 'User unblocked.');
    },
    [showToast]
  );

  const reanalyzeMatch = useCallback(
    async (matchId: string): Promise<MatchRecord> => {
      const { match } = await reanalyzeMatchAPI(matchId);
      setMatches((prev) => prev.map((m) => (m.matchId === match.matchId ? match : m)));
      if (isFirebaseAuthRef.current) {
        saveMatchToFirestore(match).catch(() => {});
      }
      showToast(
        'success',
        `AI re-evaluation complete (${match.confidenceScore}% · ${match.aiSource === 'gemini-live' ? 'Gemini Live' : 'Deterministic Engine'}).`
      );
      return match;
    },
    [showToast]
  );

  const updateUserProfile = useCallback(
    async (payload: {
      name?: string;
      city?: string;
      contactPreference?: ContactPreference;
      notificationPreferences?: NotificationPreferences;
      privacySettings?: PrivacySettings;
    }): Promise<UserProfile> => {
      const { profile } = await updateProfileAPI(payload);
      currentUserRef.current = profile;
      setCurrentUser(profile);
      setUsers((prev) => prev.map((u) => (u.userId === profile.userId ? profile : u)));
      showToast('success', 'Account preferences saved.');
      return profile;
    },
    [showToast]
  );

  const markNotificationRead = useCallback((notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.notificationId === notificationId ? { ...n, read: true } : n))
    );
    markNotificationReadAPI(notificationId).catch(() => {});
    if (isFirebaseAuthRef.current) {
      markNotificationReadInFirestore(notificationId).catch(() => {});
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    markAllNotificationsReadAPI().catch(() => {});
  }, []);

  const resolveModerationItem = useCallback(
    (itemId: string, status: 'approved' | 'rejected' | 'resolved', notes: string) => {
      resolveModerationItemAPI(itemId, status, notes)
        .then(({ item }) => {
          setModerationQueue((prev) => prev.map((m) => (m.itemId === itemId ? item : m)));
          if (isFirebaseAuthRef.current) {
            saveModerationItemToFirestore(item).catch(() => {});
          }
          showToast('success', `Moderation item marked as ${status}.`);
        })
        .catch((err) => {
          showToast('error', err instanceof Error ? err.message : 'Unable to resolve moderation item.');
        });
    },
    [showToast]
  );

  const adminReviewVerification = useCallback(
    (verificationId: string, decision: 'verified' | 'rejected', notes: string) => {
      adminReviewVerificationAPI(verificationId, decision, notes)
        .then((res) => {
          setVerifications((prev) =>
            prev.map((v) => (v.verificationId === verificationId ? res.verification : v))
          );
          if (res.match) {
            setMatches((prev) =>
              prev.map((m) => (m.matchId === res.match!.matchId ? res.match! : m))
            );
          }
          if (res.recoveryCase) {
            setRecoveryCases((prev) => [
              res.recoveryCase!,
              ...prev.filter((c) => c.recoveryId !== res.recoveryCase!.recoveryId),
            ]);
          }
          if (res.notification) {
            setNotifications((prev) => [res.notification, ...prev]);
          }
          if (isFirebaseAuthRef.current) {
            saveVerificationToFirestore(res.verification).catch(() => {});
            if (res.match) saveMatchToFirestore(res.match).catch(() => {});
            if (res.recoveryCase) saveRecoveryCaseToFirestore(res.recoveryCase).catch(() => {});
          }
          showToast('success', `Verification ${decision} by admin.`);
        })
        .catch((err) => {
          showToast('error', err instanceof Error ? err.message : 'Admin verification review failed.');
        });
    },
    [showToast]
  );

  const adminUpdateReportVisibility = useCallback(
    (reportId: string, reportType: 'lost' | 'found', visibility: 'public' | 'flagged' | 'archived') => {
      updateReportVisibilityAPI(reportType, reportId, visibility)
        .then(({ report }) => {
          if (report) {
            const updater = (list: ItemReport[]) =>
              list.map((r) => (r.reportId === reportId ? report : r));
            if (reportType === 'lost') setLostItems(updater);
            else setFoundItems(updater);
          }
          if (isFirebaseAuthRef.current) {
            updateReportVisibilityInFirestore(reportType, reportId, visibility).catch(() => {});
          }
          showToast('success', `Report ${reportId} visibility set to ${visibility}.`);
        })
        .catch((err) => {
          showToast('error', err instanceof Error ? err.message : 'Unable to update report visibility.');
        });
    },
    [showToast]
  );

  const adminFlagReport = useCallback(
    (reportId: string, reportType: 'lost' | 'found', reason: string) => {
      flagReportAPI(reportType, reportId, reason)
        .then(({ moderationItem, report }) => {
          const updater = (list: ItemReport[]) =>
            list.map((r) => (r.reportId === reportId ? report : r));
          if (reportType === 'lost') setLostItems(updater);
          else setFoundItems(updater);
          setModerationQueue((prev) => [moderationItem, ...prev]);
          if (isFirebaseAuthRef.current) {
            saveModerationItemToFirestore(moderationItem).catch(() => {});
            updateReportVisibilityInFirestore(reportType, reportId, report.visibility).catch(() => {});
          }
          showToast('success', `Report ${reportId} flagged for moderation review.`);
        })
        .catch((err) => {
          showToast('error', err instanceof Error ? err.message : 'Unable to flag report.');
        });
    },
    [showToast]
  );

  const value: FindItContextValue = {
    view,
    setView,
    authReady,
    isLoadingData,
    isFirebaseAuthenticated,
    currentUser,
    isDemoMode: !isFirebaseAuthenticated,
    health,
    users,
    lostItems,
    foundItems,
    matches,
    verifications,
    notifications,
    recoveryCases,
    messages,
    moderationQueue,
    smartTags,
    blockedUserIds,
    selectedMatchId,
    setSelectedMatchId,
    selectedReportId,
    setSelectedReportId,
    openItemDetail,
    discoverTypeFilter,
    setDiscoverTypeFilter,
    assistantDraft,
    setAssistantDraft,
    authModalOpen,
    setAuthModalOpen,
    notificationDrawerOpen,
    setNotificationDrawerOpen,
    toast,
    showToast,
    clearToast,
    signInWithGoogle,
    signOutUser,
    switchDemoPersona,
    submitReport,
    startVerification,
    submitVerificationAnswers,
    advanceCaseStatus,
    verifyHandoffPin,
    createOrGetRecoveryCase,
    sendMatchMessage,
    flagMessage,
    blockUser,
    unblockUser,
    markNotificationRead,
    markAllNotificationsRead,
    refreshState: hydrateFromBackend,
    reanalyzeMatch,
    updateUserProfile,
    createSmartTag,
    scanSmartTag,
    fetchRetracePlan,
    resolveModerationItem,
    adminReviewVerification,
    adminUpdateReportVisibility,
    adminFlagReport,
  };

  return <FindItContext.Provider value={value}>{children}</FindItContext.Provider>;
}

export function useFindIt(): FindItContextValue {
  const ctx = useContext(FindItContext);
  if (!ctx) {
    throw new Error('useFindIt must be used within a FindItProvider');
  }
  return ctx;
}
