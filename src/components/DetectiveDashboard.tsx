import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  KeyRound,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserX,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import {
  buildForensicDiff,
  buildPrintablePosterSvgString,
  buildQrMatrix,
} from '../lib/detectiveExtras';
import {
  formatRelativeDate,
  getNextRecoveryStatus,
  getStageIndex,
  getStageMeta,
  RECOVERY_STAGES,
} from '../lib/workflow';
import type { ConfidenceTier, RetracePlan } from '../types/findit';
import { ConfidenceRing, EmptyState, ImageWithFallback } from './ui/DesignSystem';
import { AnimatedCounter, EXPO_EASE, SMOOTH_SPRING } from './ui/MotionPrimitives';

type InvestigationTab = 'overview' | 'verification' | 'playbook' | 'recovery' | 'messages';
type MatchSortKey = 'confidence' | 'newest';

const QUICK_MESSAGE_TEMPLATES = [
  'Could we meet at the Campus Security Desk for a safe handoff?',
  'I am ready to confirm the 6-digit Handshake PIN in person.',
  'What afternoon time window works best at the info desk?',
];

export function DetectiveDashboard() {
  const {
    currentUser,
    lostItems,
    foundItems,
    matches,
    verifications,
    recoveryCases,
    messages,
    notifications,
    blockedUserIds,
    selectedMatchId,
    setSelectedMatchId,
    setNotificationDrawerOpen,
    openItemDetail,
    startVerification,
    submitVerificationAnswers,
    createOrGetRecoveryCase,
    advanceCaseStatus,
    verifyHandoffPin,
    fetchRetracePlan,
    reanalyzeMatch,
    sendMatchMessage,
    flagMessage,
    blockUser,
    setView,
    showToast,
  } = useFindIt();

  const [tierFilter, setTierFilter] = useState<'all' | ConfidenceTier | 'verified'>('all');
  const [sortBy, setSortBy] = useState<MatchSortKey>('confidence');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<InvestigationTab>('overview');

  // Re-analyze AI match state
  const [reanalyzing, setReanalyzing] = useState(false);

  // Verification form state
  const [answersDraft, setAnswersDraft] = useState<Record<number, string>>({});
  const [verLoading, setVerLoading] = useState(false);

  // Recovery advance & Dual-PIN Handoff state
  const [recoveryNote, setRecoveryNote] = useState('');
  const [handoffMethodDraft, setHandoffMethodDraft] = useState('');
  const [advancing, setAdvancing] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);

  // AI Detective Re-Trace Playbook state
  const [retracePlans, setRetracePlans] = useState<Record<string, RetracePlan>>({});
  const [retraceLoading, setRetraceLoading] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  // Match message state
  const [messageInput, setMessageInput] = useState('');

  const filteredMatches = useMemo(() => {
    const list = matches.filter((m) => {
      if (tierFilter === 'verified' && m.verificationStatus !== 'verified') return false;
      if (tierFilter !== 'all' && tierFilter !== 'verified' && m.confidenceTier !== tierFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const lost = lostItems.find((l) => l.reportId === m.lostReportId);
        const found = foundItems.find((f) => f.reportId === m.foundReportId);
        const hay = `${m.investigationId} ${lost?.itemName || ''} ${found?.itemName || ''} ${lost?.location || ''} ${found?.location || ''}`.toLowerCase();
        return hay.includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      return b.confidenceScore - a.confidenceScore;
    });
  }, [matches, tierFilter, sortBy, searchQuery, lostItems, foundItems]);

  const activeMatch =
    matches.find((m) => m.matchId === selectedMatchId) || filteredMatches[0] || matches[0] || null;

  const activeLost = activeMatch
    ? lostItems.find((l) => l.reportId === activeMatch.lostReportId) || null
    : null;
  const activeFound = activeMatch
    ? foundItems.find((f) => f.reportId === activeMatch.foundReportId) || null
    : null;
  const activeVerification = activeMatch
    ? verifications.find((v) => v.matchId === activeMatch.matchId) || null
    : null;
  const activeRecoveryCase = activeMatch
    ? recoveryCases.find((c) => c.matchId === activeMatch.matchId) || null
    : null;
  const activeMessages = activeMatch
    ? messages.filter(
        (msg) => msg.matchId === activeMatch.matchId && !blockedUserIds.includes(msg.senderId)
      )
    : [];

  const personalReports = useMemo(
    () =>
      [...lostItems, ...foundItems]
        .filter((r) => r.userId === currentUser.userId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [lostItems, foundItems, currentUser.userId]
  );

  const recentNotifications = useMemo(() => notifications.slice(0, 3), [notifications]);

  const kpis = {
    totalLost: lostItems.length,
    totalFound: foundItems.length,
    potentialMatches: matches.length,
    verifiedMatches: matches.filter((m) => m.verificationStatus === 'verified').length,
    recoveredItems:
      recoveryCases.filter((c) => c.status === 'item_recovered' || c.status === 'case_closed').length +
      foundItems.filter((f) => f.status === 'item_recovered').length,
  };

  const forensicRows = useMemo(() => {
    if (!activeLost || !activeFound) return [];
    return buildForensicDiff(activeLost, activeFound);
  }, [activeLost, activeFound]);

  const activeRetracePlan = activeLost ? retracePlans[activeLost.reportId] || null : null;

  const posterQrMatrix = useMemo(() => {
    if (!activeLost) return [];
    return buildQrMatrix(`findit://report/${activeLost.reportId}`);
  }, [activeLost]);

  const handleReanalyzeMatch = async () => {
    if (!activeMatch) return;
    setReanalyzing(true);
    try {
      await reanalyzeMatch(activeMatch.matchId);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to re-run AI analysis.');
    } finally {
      setReanalyzing(false);
    }
  };

  const handleStartVerification = async () => {
    if (!activeMatch) return;
    setVerLoading(true);
    try {
      await startVerification(activeMatch.matchId);
      setAnswersDraft({});
      setActiveTab('verification');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to start verification.');
    } finally {
      setVerLoading(false);
    }
  };

  const handleSubmitAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVerification) return;
    const answers = activeVerification.questions.map((_, i) => (answersDraft[i] || '').trim());
    if (answers.some((a) => a.length < 2)) {
      showToast('error', 'Please answer every verification question before submitting.');
      return;
    }
    setVerLoading(true);
    try {
      await submitVerificationAnswers(activeVerification.verificationId, answers);
      setAnswersDraft({});
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Verification assessment failed.');
    } finally {
      setVerLoading(false);
    }
  };

  const handleAdvanceRecovery = async () => {
    if (!activeMatch) return;
    setAdvancing(true);
    try {
      const recCase = activeRecoveryCase || createOrGetRecoveryCase(activeMatch.matchId);
      const nextStatus = getNextRecoveryStatus(recCase.status);
      if (!nextStatus) {
        showToast('info', 'This recovery case has already reached Case Closed.');
        return;
      }
      await advanceCaseStatus(
        recCase.recoveryId,
        nextStatus,
        recoveryNote.trim() || `Advanced workflow to ${getStageMeta(nextStatus).label}.`,
        handoffMethodDraft.trim() || undefined
      );
      setRecoveryNote('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to advance workflow.');
    } finally {
      setAdvancing(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatch || !messageInput.trim()) return;
    try {
      await sendMatchMessage(activeMatch.matchId, messageInput);
      setMessageInput('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const handleGenerateRetracePlan = async () => {
    if (!activeLost) return;
    setRetraceLoading(true);
    try {
      const plan = await fetchRetracePlan(activeLost);
      setRetracePlans((prev) => ({ ...prev, [activeLost.reportId]: plan }));
      showToast(
        'success',
        plan.aiSource === 'gemini-live'
          ? 'AI Detective Re-Trace Plan generated via Gemini.'
          : 'Deterministic Re-Trace Playbook generated.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to generate re-trace plan.');
    } finally {
      setRetraceLoading(false);
    }
  };

  const handleDownloadPoster = () => {
    if (!activeLost) return;
    const svg = buildPrintablePosterSvgString(activeLost, activeMatch?.investigationId);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `findit-poster-${activeLost.reportId.toLowerCase()}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('success', 'Downloaded privacy-safe printable poster (.svg).');
  };

  const handleVerifyHandoffPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecoveryCase || !pinInput.trim()) {
      showToast('error', 'Enter the 6-digit Handshake PIN from the verified owner.');
      return;
    }
    setVerifyingPin(true);
    try {
      await verifyHandoffPin(activeRecoveryCase.recoveryId, pinInput.trim());
      setPinInput('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to verify handoff PIN.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleCopyHandoffPin = async (pin: string) => {
    try {
      await navigator.clipboard.writeText(pin);
      showToast('info', 'Copied 6-digit Handshake PIN to clipboard.');
    } catch {
      showToast('info', `Handshake PIN: ${pin}`);
    }
  };

  const factorScoreMap = useMemo(() => {
    if (!activeMatch) return [];
    const mf = activeMatch.matchingFactors;
    const toPct = (v: number) => Math.max(0, Math.min(100, Math.round(v <= 1 ? v * 100 : v)));
    return [
      { label: 'Description & Text', score: toPct(mf.descriptionSimilarity) },
      { label: 'Visual & Category', score: toPct((mf.visualSimilarity + mf.categorySimilarity) / 2) },
      {
        label:
          mf.distanceKm !== null
            ? `Location Proximity (${mf.distanceKm.toFixed(1)} km)`
            : 'Location Proximity',
        score: toPct(mf.locationProximity),
      },
      {
        label:
          mf.daysApart !== null
            ? `Timeline Window (${mf.daysApart}d apart)`
            : 'Timeline Window',
        score: toPct(mf.timeProximity),
      },
      {
        label: 'Distinguishing Traits',
        score: toPct(mf.distinguishingCharacteristics),
      },
    ];
  }, [activeMatch]);

  const firstName = currentUser.name.split(' ')[0] || currentUser.name;

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
      {/* Personalized Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            AI Detective Workspace · Live Recovery Command Center
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect AI-ranked item matches, run private ownership challenges, and coordinate Dual-PIN safe handoffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setView('report-lost')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => setView('report-found')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap"
          >
            Report Found
          </button>
          <button
            type="button"
            onClick={() => setView('discover')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Browse Catalog
          </button>
        </div>
      </div>

      {/* Overview KPI Strip (Real DB Metrics) */}
      <section aria-label="Workspace Overview Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Lost Reports', value: kpis.totalLost, accent: 'text-[#D97706]', sub: 'Active filings' },
          { label: 'Found Reports', value: kpis.totalFound, accent: 'text-[#059669]', sub: 'Logged sightings' },
          { label: 'AI Matches', value: kpis.potentialMatches, accent: 'text-[#4F46E5]', sub: 'Scored pairs' },
          { label: 'Verified Claims', value: kpis.verifiedMatches, accent: 'text-[#0B1120]', sub: 'Ownership proved' },
          { label: 'Recovered Items', value: kpis.recoveredItems, accent: 'text-[#059669]', sub: 'Returned safely' },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.04, ease: EXPO_EASE }}
            className="surface-card surface-card-interactive p-4"
          >
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${kpi.accent}`}>
              <AnimatedCounter value={kpi.value} />
            </p>
            <p className="text-[11px] text-slate-400 mt-1">{kpi.sub}</p>
          </motion.div>
        ))}
      </section>

      {/* Recent Recovery Cases + Notifications Preview Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section
          aria-label="Recent Recovery Cases"
          className="lg:col-span-7 surface-card p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-[#0B1120]">Active Recovery Cases</h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {recoveryCases.length} tracked
            </span>
          </div>
          {recoveryCases.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active recovery cases yet. Verify ownership on a match below to initialize a tracked recovery timeline.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recoveryCases.slice(0, 2).map((rc) => {
                const linkedMatch = matches.find((m) => m.matchId === rc.matchId);
                const linkedLost = linkedMatch
                  ? lostItems.find((l) => l.reportId === linkedMatch.lostReportId)
                  : null;
                return (
                  <button
                    key={rc.recoveryId}
                    type="button"
                    onClick={() => {
                      if (linkedMatch) setSelectedMatchId(linkedMatch.matchId);
                      setActiveTab('recovery');
                    }}
                    className="text-left p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:border-[#4F46E5] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-[#4F46E5] whitespace-nowrap shrink-0">
                        {rc.caseCode}
                      </span>
                      <span className="font-semibold text-[#059669] truncate text-right">
                        {getStageMeta(rc.status).label}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0B1120] mt-1 truncate">
                      {linkedLost?.itemName || rc.caseCode}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {rc.handoffMethod || 'Awaiting safe handoff schedule'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="Recent Notifications Preview"
          className="lg:col-span-5 surface-card p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              Latest Alerts
            </h2>
            <button
              type="button"
              onClick={() => setNotificationDrawerOpen(true)}
              className="text-xs font-semibold text-[#4F46E5] hover:underline"
            >
              Open Inbox
            </button>
          </div>
          {recentNotifications.length === 0 ? (
            <p className="text-xs text-slate-500">All caught up. New match and verification alerts will appear here.</p>
          ) : (
            <div className="space-y-2">
              {recentNotifications.map((n) => (
                <button
                  key={n.notificationId}
                  type="button"
                  onClick={() => setNotificationDrawerOpen(true)}
                  className="w-full text-left flex items-start justify-between gap-2.5 p-2 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className={`text-xs truncate ${n.read ? 'text-slate-600' : 'font-semibold text-[#0B1120]'}`}>
                      {n.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{n.message}</p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0 mt-0.5">
                    {formatRelativeDate(n.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Main Split Workspace: Investigation Queue + Case Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: MATCH QUEUE */}
        <aside aria-label="AI Match Investigation Queue" className="lg:col-span-4 space-y-3">
          <div className="surface-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0B1120]">AI Match Queue</h2>
              <select
                aria-label="Sort match queue"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as MatchSortKey)}
                className="text-xs bg-[#F8FAFC] border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:border-[#4F46E5] focus:outline-none"
              >
                <option value="confidence">Highest Confidence</option>
                <option value="newest">Most Recent</option>
              </select>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search case ID, item, or area..."
                aria-label="Search match queue"
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'high', label: 'High' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'low', label: 'Low' },
                  { id: 'verified', label: 'Verified' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTierFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tierFilter === f.id
                      ? 'bg-[#0B1120] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredMatches.length === 0 ? (
              <EmptyState
                icon={<Search className="w-5 h-5" />}
                title="No matching investigations"
                description="Try clearing your search or switching confidence filters."
                actionLabel="Reset Queue Filters"
                onAction={() => {
                  setSearchQuery('');
                  setTierFilter('all');
                }}
              />
            ) : (
              filteredMatches.map((m) => {
                const lost = lostItems.find((l) => l.reportId === m.lostReportId);
                const found = foundItems.find((f) => f.reportId === m.foundReportId);
                const isSelected = activeMatch?.matchId === m.matchId;

                return (
                  <button
                    key={m.matchId}
                    type="button"
                    onClick={() => setSelectedMatchId(m.matchId)}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-indigo-50/70 border-[#4F46E5] shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="font-mono font-semibold text-[#4F46E5]">
                        {m.investigationId}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          m.confidenceScore >= 75
                            ? 'text-[#059669]'
                            : m.confidenceScore >= 50
                              ? 'text-[#4F46E5]'
                              : 'text-[#D97706]'
                        }`}
                      >
                        {m.confidenceScore}% match
                      </span>
                    </div>

                    <p className="text-sm font-bold text-[#0B1120] leading-snug line-clamp-1">
                      {lost?.itemName || m.lostReportId}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                      vs. {found?.itemName || m.foundReportId}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span className="truncate">{lost?.location || 'Approximate zone'}</span>
                      <span
                        className={`font-semibold shrink-0 ${
                          m.verificationStatus === 'verified'
                            ? 'text-[#059669]'
                            : m.verificationStatus === 'pending'
                              ? 'text-[#D97706]'
                              : 'text-slate-500'
                        }`}
                      >
                        {m.verificationStatus === 'verified'
                          ? 'Verified'
                          : m.verificationStatus === 'pending'
                            ? 'Verifying'
                            : 'Needs Proof'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: ACTIVE CASE INSPECTOR */}
        <section aria-label="Selected AI Match Inspector" className="lg:col-span-8 surface-card overflow-hidden">
          {!activeMatch || !activeLost || !activeFound ? (
            <div className="p-10">
              <EmptyState
                icon={<Sparkles className="w-5 h-5" />}
                title="Select a match investigation"
                description="Choose any AI-scored match from the queue to compare images, inspect forensic traits, or start ownership verification."
              />
            </div>
          ) : (
            <>
              {/* Case Inspector Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200 bg-[#F8FAFC]/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <ConfidenceRing
                      score={activeMatch.confidenceScore}
                      tier={activeMatch.confidenceTier}
                      size={64}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-[#4F46E5]">
                          {activeMatch.investigationId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize font-semibold text-[#0B1120]">
                          {activeMatch.confidenceTier} confidence
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {activeMatch.aiSource === 'gemini-live'
                            ? 'Gemini AI'
                            : 'Deterministic Engine'}
                        </span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-[#0B1120] mt-1 leading-snug">
                        {activeLost.itemName}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Candidate Found Item: <span className="font-semibold text-[#0B1120]">{activeFound.itemName}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleReanalyzeMatch}
                      disabled={reanalyzing}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#4F46E5] ${reanalyzing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {reanalyzing ? 'Analyzing...' : 'Re-Run AI'}
                    </button>

                    {activeMatch.verificationStatus !== 'verified' && (
                      <button
                        type="button"
                        onClick={handleStartVerification}
                        disabled={verLoading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Verify Ownership
                      </button>
                    )}
                  </div>
                </div>

                {/* Case Sub-navigation Tabs */}
                <div
                  role="tablist"
                  aria-label="Investigation Views"
                  className="mt-5 -mb-5 sm:-mb-6 flex items-center gap-1 overflow-x-auto border-t border-slate-200/80 pt-2"
                >
                  {(
                    [
                      { id: 'overview', label: 'AI Comparison' },
                      { id: 'verification', label: 'Ownership Verification' },
                      { id: 'playbook', label: 'Detective Playbook' },
                      { id: 'recovery', label: 'Recovery & PIN' },
                      { id: 'messages', label: `Messages (${activeMessages.length})` },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'text-[#4F46E5]'
                            : 'text-slate-600 hover:text-[#0B1120]'
                        }`}
                      >
                        {tab.label}
                        {active && (
                          <motion.span
                            layoutId="dashboard-case-tab-indicator"
                            transition={{ type: 'spring', ...SMOOTH_SPRING }}
                            className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#4F46E5] rounded-full"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TAB 1: AI COMPARISON & FORENSIC DIFF */}
              {activeTab === 'overview' && (
                <motion.div
                  key={`overview-${activeMatch.matchId}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: EXPO_EASE }}
                  className="p-5 sm:p-6 space-y-6"
                >
                  {/* AI Explanation & Signal Breakdown */}
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-4">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-[#0B1120]">AI Match Assessment</p>
                        <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                          {activeMatch.explanation}
                        </p>
                        {activeMatch.recommendedAction && (
                          <p className="text-xs font-medium text-[#4F46E5] mt-2">
                            Recommended Next Step: {activeMatch.recommendedAction}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Factor Score Bars */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/70">
                      {factorScoreMap.map((f, idx) => (
                        <div key={f.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-600 font-medium">{f.label}</span>
                            <span className="font-mono font-semibold text-[#0B1120] tabular-nums">
                              {f.score}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: f.score / 100 }}
                              transition={{ duration: 0.55, delay: idx * 0.05, ease: EXPO_EASE }}
                              className="h-full w-full bg-[#4F46E5] rounded-full origin-left"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Distance & Timeline Summary */}
                    <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        Category overlap:{' '}
                        <strong className="font-mono text-[#0B1120] tabular-nums">
                          {Math.round(
                            activeMatch.matchingFactors.categorySimilarity <= 1
                              ? activeMatch.matchingFactors.categorySimilarity * 100
                              : activeMatch.matchingFactors.categorySimilarity
                          )}
                          %
                        </strong>
                      </span>
                      {activeMatch.matchingFactors.distanceKm !== null && (
                        <span>
                          Haversine distance:{' '}
                          <strong className="font-mono text-[#0B1120] tabular-nums">
                            {activeMatch.matchingFactors.distanceKm.toFixed(2)} km
                          </strong>
                        </span>
                      )}
                      {activeMatch.matchingFactors.daysApart !== null && (
                        <span>
                          Date separation:{' '}
                          <strong className="font-mono text-[#0B1120] tabular-nums">
                            {activeMatch.matchingFactors.daysApart} day
                            {activeMatch.matchingFactors.daysApart === 1 ? '' : 's'}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Side-by-Side Visual Item Comparison */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      { label: 'Lost Report', tone: 'text-[#D97706]', report: activeLost },
                      { label: 'Found Report', tone: 'text-[#059669]', report: activeFound },
                    ].map(({ label, tone, report }) => (
                      <article
                        key={report.reportId}
                        className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[16/10] bg-slate-100 relative overflow-hidden">
                          <ImageWithFallback
                            src={report.imageUrls[0]}
                            alt={report.itemName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={`font-semibold ${tone}`}>{label}</span>
                              <span className="font-mono text-slate-500">{report.reportId}</span>
                            </div>
                            <h3 className="text-base font-bold text-[#0B1120] mt-1">
                              {report.itemName}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {report.category} · {report.brand || 'Unbranded'} ·{' '}
                              {report.color || 'Color N/A'}
                            </p>
                            <p className="text-xs text-slate-700 mt-2 leading-relaxed line-clamp-3">
                              {report.description}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {report.location} · {report.eventDate}
                            </span>
                            <button
                              type="button"
                              onClick={() => openItemDetail(report.reportId)}
                              className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline whitespace-nowrap shrink-0"
                            >
                              Details
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* Forensic Trait Evidence Matrix */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-3 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-[#0B1120] flex items-center gap-1.5">
                        <Scale className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                        Forensic Trait Evidence Matrix
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        Side-by-side attribute verification
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 bg-white">
                            <th className="py-2.5 px-4 font-semibold">Trait</th>
                            <th className="py-2.5 px-4 font-semibold">Lost Report</th>
                            <th className="py-2.5 px-4 font-semibold">Found Report</th>
                            <th className="py-2.5 px-4 font-semibold">Signal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {forensicRows.map((row) => (
                            <tr key={row.trait} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-semibold text-[#0B1120] whitespace-nowrap">
                                {row.trait}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">{row.lostValue}</td>
                              <td className="py-2.5 px-4 text-slate-700">{row.foundValue}</td>
                              <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                                <span
                                  className={
                                    row.verdict === 'match'
                                      ? 'text-[#059669]'
                                      : row.verdict === 'partial'
                                        ? 'text-[#4F46E5]'
                                        : row.verdict === 'conflict'
                                          ? 'text-red-600'
                                          : 'text-slate-400'
                                  }
                                >
                                  {row.verdict === 'match'
                                    ? 'Aligned'
                                    : row.verdict === 'partial'
                                      ? 'Partial'
                                      : row.verdict === 'conflict'
                                        ? 'Mismatch'
                                        : 'N/A'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: OWNERSHIP VERIFICATION */}
              {activeTab === 'verification' && (
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#4F46E5]">
                        Zero-Leak Ownership Challenge
                      </p>
                      <h3 className="text-base font-bold text-[#0B1120] mt-0.5 capitalize">
                        {activeVerification
                          ? `Verification Status: ${activeVerification.reviewStatus.replace(/_/g, ' ')}`
                          : 'Confirm True Ownership Before Handoff'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        Lost &amp; Found Detective generates targeted questions from withheld identifying details without revealing any private answers.
                      </p>
                    </div>
                    {!activeVerification && (
                      <button
                        type="button"
                        onClick={handleStartVerification}
                        disabled={verLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {verLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                        Generate Verification Questions
                      </button>
                    )}
                  </div>

                  {activeVerification && (
                    <div className="space-y-5">
                      {/* Evaluated Result Banner */}
                      {activeVerification.reviewStatus !== 'pending_answers' && (
                        <div
                          className={`p-4 rounded-xl border text-xs space-y-2 ${
                            activeVerification.reviewStatus === 'verified'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : activeVerification.reviewStatus === 'needs_admin_review'
                                ? 'bg-amber-50 border-amber-200 text-amber-950'
                                : 'bg-red-50 border-red-200 text-red-950'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-sm flex items-center gap-1.5">
                              {activeVerification.reviewStatus === 'verified' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                              ) : (
                                <ShieldAlert className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                              )}
                              {activeVerification.reviewStatus === 'verified'
                                ? 'Ownership Verified'
                                : activeVerification.reviewStatus === 'needs_admin_review'
                                  ? 'Queued for Manual Moderator Review'
                                  : 'Verification Rejected'}
                            </span>
                            {activeVerification.assessmentScore !== null && (
                              <span className="font-mono font-bold tabular-nums">
                                Score: {activeVerification.assessmentScore}%
                              </span>
                            )}
                          </div>
                          {activeVerification.assessmentReasoning && (
                            <p className="leading-relaxed">{activeVerification.assessmentReasoning}</p>
                          )}
                          {activeVerification.reviewStatus === 'verified' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setActiveTab('recovery')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg"
                              >
                                Open Recovery &amp; Handshake PIN
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveTab('messages')}
                                className="px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50"
                              >
                                Message Counterpart
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Questions Form (when pending_answers) */}
                      {activeVerification.reviewStatus === 'pending_answers' ? (
                        <form onSubmit={handleSubmitAnswers} className="space-y-4">
                          {activeVerification.questions.map((q, idx) => (
                            <div key={idx} className="space-y-1.5">
                              <label
                                htmlFor={`ver-q-${idx}`}
                                className="block text-sm font-semibold text-[#0B1120]"
                              >
                                Q{idx + 1}. {q}
                              </label>
                              <input
                                id={`ver-q-${idx}`}
                                type="text"
                                required
                                value={answersDraft[idx] || ''}
                                onChange={(e) =>
                                  setAnswersDraft((prev) => ({ ...prev, [idx]: e.target.value }))
                                }
                                placeholder="Enter your specific answer..."
                                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                              />
                            </div>
                          ))}

                          <button
                            type="submit"
                            disabled={verLoading}
                            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
                          >
                            {verLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                            Submit Answers for AI Verification
                          </button>
                        </form>
                      ) : (
                        <div className="space-y-2.5">
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Submitted Verification Record
                          </h4>
                          {activeVerification.questions.map((q, idx) => (
                            <div
                              key={idx}
                              className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs space-y-1"
                            >
                              <p className="font-semibold text-[#0B1120]">
                                Q{idx + 1}. {q}
                              </p>
                              <p className="text-slate-600">
                                Answer: {activeVerification.submittedAnswers[idx] || '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: AI DETECTIVE RE-TRACE PLAYBOOK + PRINTABLE POSTER */}
              {activeTab === 'playbook' && (
                <div className="p-5 sm:p-6 space-y-6">
                  <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#4F46E5] flex items-center gap-1.5">
                          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                          AI Detective Re-Trace Playbook
                        </p>
                        <h3 className="text-base font-bold text-[#0B1120] mt-0.5">
                          Step-by-Step Recovery Hotspots &amp; Action Plan
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleGenerateRetracePlan}
                        disabled={retraceLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {retraceLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {activeRetracePlan ? 'Refresh AI Plan' : 'Generate AI Re-Trace Plan'}
                      </button>
                    </div>

                    {!activeRetracePlan ? (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Generate a localized recovery checklist tailored to <strong>{activeLost.itemName}</strong> last seen near <strong>{activeLost.location}, {activeLost.city}</strong>.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-3.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
                          <Clock className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="font-semibold text-[#0B1120]">
                              {activeRetracePlan.summary}
                            </p>
                            <p className="text-slate-500 mt-0.5">
                              Source:{' '}
                              {activeRetracePlan.aiSource === 'gemini-live'
                                ? 'Gemini AI Detective'
                                : 'Deterministic Playbook'}
                            </p>
                          </div>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                            Priority Checkpoints &amp; Desks
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {activeRetracePlan.hotspots.map((spot, idx) => (
                              <div
                                key={idx}
                                className="p-3.5 rounded-lg border border-slate-200 bg-white flex flex-col justify-between gap-2"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                                    <span
                                      className={`font-semibold uppercase ${
                                        spot.priority === 'high'
                                          ? 'text-[#4F46E5]'
                                          : 'text-slate-600'
                                      }`}
                                    >
                                      {spot.priority} priority
                                    </span>
                                    <span className="font-mono text-slate-500">
                                      {spot.windowHint}
                                    </span>
                                  </div>
                                  <p className="text-sm font-semibold text-[#0B1120]">
                                    {spot.place}
                                  </p>
                                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                    {spot.reason}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <h4 className="font-bold text-slate-500 uppercase tracking-wider">
                              Interactive Recovery Checklist
                            </h4>
                            <span className="font-mono text-slate-600 tabular-nums">
                              {
                                activeRetracePlan.checklist.filter(
                                  (_, i) => checkedSteps[`${activeLost.reportId}:${i}`]
                                ).length
                              }
                              /{activeRetracePlan.checklist.length} done
                            </span>
                          </div>
                          <ul className="space-y-2">
                            {activeRetracePlan.checklist.map((step, idx) => {
                              const key = `${activeLost.reportId}:${idx}`;
                              const isDone = Boolean(checkedSteps[key]);
                              return (
                                <li key={key}>
                                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isDone}
                                      onChange={(e) =>
                                        setCheckedSteps((prev) => ({
                                          ...prev,
                                          [key]: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
                                    />
                                    <span
                                      className={`text-xs leading-relaxed ${
                                        isDone ? 'line-through text-slate-400' : 'text-slate-700'
                                      }`}
                                    >
                                      {step}
                                    </span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Privacy-Safe Printable Poster Generator */}
                  <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#059669] flex items-center gap-1.5">
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          Privacy-Safe Printable Lost Flyer
                        </p>
                        <h3 className="text-base font-bold text-[#0B1120] mt-0.5">
                          Bulletin Poster Without Exposing Personal Info
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadPoster}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download Poster (.svg)
                      </button>
                    </div>

                    <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row items-start justify-between gap-5">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0B1120]">
                            LOST ITEM NOTICE
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#4F46E5]">{activeLost.reportId}</span>
                        </div>
                        <p className="text-lg font-bold text-[#0B1120]">{activeLost.itemName}</p>
                        <p className="text-xs text-slate-600">
                          {activeLost.category} · {activeLost.color || 'Color N/A'} ·{' '}
                          {activeLost.brand || 'Unbranded'}
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {activeLost.description}
                        </p>
                        <p className="text-xs text-slate-500">
                          Last seen near{' '}
                          <strong>
                            {activeLost.location}, {activeLost.city}
                          </strong>{' '}
                          on {activeLost.eventDate}
                        </p>
                        <p className="text-[11px] font-medium text-[#059669] pt-1">
                          Safe for public bulletin boards — personal contact details and secret verification clues are stripped.
                        </p>
                      </div>

                      <div className="shrink-0 bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                        <svg
                          viewBox="0 0 21 21"
                          className="w-24 h-24 mx-auto"
                          role="img"
                          aria-label={`Printable poster QR for ${activeLost.reportId}`}
                        >
                          {posterQrMatrix.map((row, r) =>
                            row.map((cellOn, c) =>
                              cellOn ? (
                                <rect
                                  key={`${r}-${c}`}
                                  x={c}
                                  y={r}
                                  width={1}
                                  height={1}
                                  fill="#0B1120"
                                />
                              ) : null
                            )
                          )}
                        </svg>
                        <p className="font-mono text-[10px] text-slate-500 mt-1.5">
                          Ref {activeLost.reportId}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: 9-STAGE RECOVERY TRACKER + DUAL-PIN ESCROW */}
              {activeTab === 'recovery' && (
                <div className="p-5 sm:p-6 space-y-6">
                  {(() => {
                    const recCase = activeRecoveryCase;
                    const currentStageIdx = recCase ? getStageIndex(recCase.status) : 2;
                    const nextStatus = recCase
                      ? getNextRecoveryStatus(recCase.status)
                      : 'ownership_verification_pending';

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
                          <div>
                            <p className="text-xs font-mono text-[#4F46E5] font-semibold">
                              Case Code: {recCase?.caseCode || 'Not yet initialized'}
                            </p>
                            <p className="text-base font-bold text-[#0B1120] mt-0.5">
                              {recCase
                                ? getStageMeta(recCase.status).label
                                : 'Potential Match Found'}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Handoff: {recCase?.handoffMethod || 'Pending ownership verification'}
                            </p>
                          </div>
                          {!recCase && (
                            <button
                              type="button"
                              onClick={() => createOrGetRecoveryCase(activeMatch.matchId)}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg"
                            >
                              Initialize Recovery Case
                            </button>
                          )}
                        </div>

                        {/* 9-Stage Visual Stepper */}
                        <ol
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                          aria-label="Recovery Workflow Stages"
                        >
                          {RECOVERY_STAGES.map((stage, idx) => {
                            const done = idx < currentStageIdx;
                            const active = idx === currentStageIdx;
                            return (
                              <li
                                key={stage.status}
                                className={`p-3 rounded-lg border text-xs ${
                                  active
                                    ? 'bg-indigo-50/70 border-[#4F46E5] text-[#0B1120]'
                                    : done
                                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                                      : 'bg-white border-slate-200 text-slate-500'
                                }`}
                              >
                                <div className="flex items-center justify-between font-mono text-[11px] mb-1">
                                  <span>0{idx + 1}.</span>
                                  <span>{done ? 'Done' : active ? 'Current' : 'Pending'}</span>
                                </div>
                                <p className="font-semibold text-[#0B1120]">{stage.label}</p>
                              </li>
                            );
                          })}
                        </ol>

                        {/* Dual-PIN Safe Handoff Escrow */}
                        {recCase &&
                          (recCase.handoffPin ||
                            recCase.handoffPinVerified ||
                            currentStageIdx >= 5) && (
                            <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold text-[#4F46E5] flex items-center gap-1.5">
                                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                    Dual-PIN Safe Handoff Escrow
                                  </p>
                                  <h4 className="text-sm font-bold text-[#0B1120] mt-0.5">
                                    In-Person Handshake Verification
                                  </h4>
                                </div>
                                {recCase.handoffPinVerified && (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                                    <Check className="w-4 h-4" aria-hidden="true" />
                                    Dual-PIN Receipt Verified
                                  </span>
                                )}
                              </div>

                              {recCase.handoffPinVerified ? (
                                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                                  <p className="font-bold text-sm text-[#059669]">
                                    Safe Handoff Confirmed via One-Time PIN
                                  </p>
                                  <p>
                                    Confirmed by{' '}
                                    <strong>{recCase.handoffVerifiedBy || 'Participant'}</strong>
                                    {recCase.handoffVerifiedAt
                                      ? ` · ${formatRelativeDate(recCase.handoffVerifiedAt)}`
                                      : ''}
                                    . Both parties hold an immutable recovery audit record.
                                  </p>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2.5">
                                    <p className="text-xs font-semibold text-[#0B1120]">
                                      1. Owner Handshake PIN
                                    </p>
                                    {recCase.handoffPin ? (
                                      <>
                                        <p className="text-xs text-slate-600">
                                          Share this 6-digit code with the finder only at the physical handoff after inspecting your item.
                                        </p>
                                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
                                          <span className="font-mono text-lg font-bold tracking-wider text-[#0B1120] tabular-nums">
                                            {pinVisible ? recCase.handoffPin : '•••-•••'}
                                          </span>
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => setPinVisible((v) => !v)}
                                              aria-label={
                                                pinVisible ? 'Hide handoff PIN' : 'Reveal handoff PIN'
                                              }
                                              className="p-1.5 text-slate-600 hover:text-[#0B1120] rounded-md hover:bg-white/70"
                                            >
                                              {pinVisible ? (
                                                <EyeOff className="w-4 h-4" aria-hidden="true" />
                                              ) : (
                                                <Eye className="w-4 h-4" aria-hidden="true" />
                                              )}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleCopyHandoffPin(recCase.handoffPin!)
                                              }
                                              aria-label="Copy handoff PIN"
                                              className="p-1.5 text-slate-600 hover:text-[#0B1120] rounded-md hover:bg-white/70"
                                            >
                                              <Copy className="w-4 h-4" aria-hidden="true" />
                                            </button>
                                          </div>
                                        </div>
                                      </>
                                    ) : (
                                      <p className="text-xs text-slate-600 leading-relaxed">
                                        The 6-digit Handshake PIN is visible only to the verified owner. Ask the owner to share it during your safe public or campus-desk meetup.
                                      </p>
                                    )}
                                  </div>

                                  <form
                                    onSubmit={handleVerifyHandoffPin}
                                    className="p-4 rounded-lg bg-white border border-slate-200 space-y-2.5"
                                  >
                                    <label
                                      htmlFor="handoff-pin-input"
                                      className="block text-xs font-semibold text-[#0B1120]"
                                    >
                                      2. Confirm In-Person Handoff
                                    </label>
                                    <p className="text-xs text-slate-600">
                                      Enter the owner&apos;s 6-digit PIN to seal the recovery receipt and mark the item recovered.
                                    </p>
                                    <div className="flex items-center gap-2">
                                      <input
                                        id="handoff-pin-input"
                                        type="text"
                                        inputMode="numeric"
                                        value={pinInput}
                                        onChange={(e) => setPinInput(e.target.value)}
                                        placeholder="e.g. 482-916"
                                        maxLength={10}
                                        aria-label="Enter 6-digit handoff PIN"
                                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-slate-300 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                                      />
                                      <button
                                        type="submit"
                                        disabled={verifyingPin}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0"
                                      >
                                        {verifyingPin && (
                                          <Loader2
                                            className="w-3.5 h-3.5 animate-spin"
                                            aria-hidden="true"
                                          />
                                        )}
                                        Verify PIN
                                      </button>
                                    </div>
                                  </form>
                                </div>
                              )}
                            </div>
                          )}

                        {/* Advance Workflow Control */}
                        {nextStatus && (() => {
                          const requiresVerificationFirst =
                            activeMatch.verificationStatus !== 'verified' &&
                            (recCase?.status === 'ownership_verification_pending' ||
                              nextStatus === 'verification_under_review' ||
                              nextStatus === 'ownership_verified' ||
                              nextStatus === 'recovery_arranged' ||
                              nextStatus === 'item_recovered' ||
                              nextStatus === 'case_closed');
                          return (
                            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                              <h4 className="text-sm font-bold text-[#0B1120]">
                                Advance Case to: {getStageMeta(nextStatus).label}
                              </h4>
                              {requiresVerificationFirst ? (
                                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between gap-3">
                                  <span>
                                    Complete and pass <strong>Ownership Verification</strong> before advancing this case to the next stage.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('verification')}
                                    className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg shrink-0"
                                  >
                                    Go to Verification
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <input
                                      type="text"
                                      value={recoveryNote}
                                      onChange={(e) => setRecoveryNote(e.target.value)}
                                      placeholder="Add handoff note or confirmation detail..."
                                      aria-label="Recovery timeline note"
                                      className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                                    />
                                    <input
                                      type="text"
                                      value={handoffMethodDraft}
                                      onChange={(e) => setHandoffMethodDraft(e.target.value)}
                                      placeholder="Safe handoff location (e.g., Campus Security Desk)"
                                      aria-label="Safe handoff method"
                                      className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleAdvanceRecovery}
                                    disabled={advancing}
                                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg disabled:opacity-60"
                                  >
                                    {advancing && (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                    )}
                                    Confirm &amp; Advance to {getStageMeta(nextStatus).label}
                                  </button>
                                </>
                              )}
                            </div>
                          );
                        })()}

                        {/* Case Audit Timeline */}
                        {recCase && recCase.timeline.length > 0 && (
                          <div>
                            <h4 className="text-sm font-bold text-[#0B1120] mb-3">
                              Case Audit Timeline
                            </h4>
                            <div className="space-y-2.5">
                              {[...recCase.timeline].reverse().map((evt) => (
                                <div
                                  key={evt.id}
                                  className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="text-sm font-semibold text-[#0B1120]">
                                      {evt.title}
                                    </p>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                      {evt.description}
                                    </p>
                                  </div>
                                  <div className="text-xs text-slate-500 sm:text-right shrink-0">
                                    <p className="font-medium text-slate-700">{evt.actor}</p>
                                    <p className="font-mono">{formatRelativeDate(evt.timestamp)}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* TAB 5: SECURE MATCH-SPECIFIC MESSAGING */}
              {activeTab === 'messages' && (
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                      Privacy-safe channel for <strong>{activeMatch.investigationId}</strong>. Personal contact info stays hidden.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const otherId =
                          activeMatch.lostOwnerId === currentUser.userId
                            ? activeMatch.foundOwnerId
                            : activeMatch.lostOwnerId;
                        blockUser(otherId);
                      }}
                      className="inline-flex items-center gap-1 text-red-700 hover:underline font-medium"
                    >
                      <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                      Block Counterpart
                    </button>
                  </div>

                  <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                    {activeMessages.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        No messages yet. Coordinate a safe public or campus-desk pickup here once ownership is verified.
                      </div>
                    ) : (
                      activeMessages.map((msg) => {
                        const mine = msg.senderId === currentUser.userId;
                        return (
                          <div
                            key={msg.messageId}
                            className={`p-3.5 rounded-xl border ${
                              mine
                                ? 'bg-indigo-50/70 border-indigo-200 ml-8'
                                : 'bg-white border-slate-200 mr-8'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs mb-1">
                              <span className="font-semibold text-[#0B1120]">{msg.senderName}</span>
                              <div className="flex items-center gap-3 text-slate-500">
                                <span className="font-mono">{formatRelativeDate(msg.createdAt)}</span>
                                {!mine && !msg.flagged && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      flagMessage(msg.messageId, 'Reported from secure match chat.')
                                    }
                                    className="inline-flex items-center gap-1 text-amber-700 hover:underline"
                                  >
                                    <Flag className="w-3 h-3" aria-hidden="true" />
                                    Report
                                  </button>
                                )}
                                {msg.flagged && (
                                  <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                    Flagged
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-sm text-slate-800">{msg.body}</p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Quick Safe Handoff Templates */}
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_MESSAGE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setMessageInput(tpl)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors text-left"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      maxLength={1000}
                      placeholder="Write a privacy-safe handoff message..."
                      aria-label="Message body"
                      className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      Send
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Personal Report History */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1120]">
              Your Submitted Reports ({personalReports.length})
            </h2>
            <p className="text-xs text-slate-500">
              Active and historical filings submitted under {currentUser.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('report-lost')}
            className="text-xs font-semibold text-[#4F46E5] hover:underline"
          >
            + File New Report
          </button>
        </div>

        {personalReports.length === 0 ? (
          <p className="text-sm text-slate-500">
            You haven&apos;t submitted any reports under this account yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Report ID</th>
                  <th className="py-2.5 pr-4 font-semibold">Type</th>
                  <th className="py-2.5 pr-4 font-semibold">Item</th>
                  <th className="py-2.5 pr-4 font-semibold">Area</th>
                  <th className="py-2.5 pr-4 font-semibold">Date</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {personalReports.map((r) => (
                  <tr key={r.reportId} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">{r.reportId}</td>
                    <td className="py-3 pr-4 font-semibold capitalize">
                      <span className={r.reportType === 'lost' ? 'text-[#D97706]' : 'text-[#059669]'}>
                        {r.reportType}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#0B1120]">{r.itemName}</td>
                    <td className="py-3 pr-4 text-slate-600">{r.location}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">{r.eventDate}</td>
                    <td className="py-3 pr-4 text-xs font-semibold text-[#4F46E5]">
                      {getStageMeta(r.status).label}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openItemDetail(r.reportId)}
                        className="text-xs font-semibold text-[#0B1120] hover:text-[#4F46E5] whitespace-nowrap"
                      >
                        Inspect →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
