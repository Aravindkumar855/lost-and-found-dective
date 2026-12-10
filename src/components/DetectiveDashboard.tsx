import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import {
  buildForensicDiff,
  buildPrintablePosterSvgString,
  buildQrMatrix,
  downloadSvgFile,
} from '../lib/detectiveExtras';
import {
  formatRelativeDate,
  getNextRecoveryStatus,
  getStageMeta,
} from '../lib/workflow';
import type { ConfidenceTier, RetracePlan } from '../types/findit';
import { ConfidenceRing, EmptyState } from './ui/DesignSystem';
import { AnimatedCounter, EXPO_EASE, SMOOTH_SPRING } from './ui/MotionPrimitives';
import { DashboardOverviewTab } from './dashboard/DashboardOverviewTab';
import { DashboardVerificationTab } from './dashboard/DashboardVerificationTab';
import { DashboardPlaybookTab } from './dashboard/DashboardPlaybookTab';
import { DashboardRecoveryTab } from './dashboard/DashboardRecoveryTab';
import { DashboardMessagesTab } from './dashboard/DashboardMessagesTab';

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
    downloadSvgFile(svg, `findit-poster-${activeLost.reportId.toLowerCase()}.svg`);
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

              {activeTab === 'overview' && (
                <DashboardOverviewTab
                  activeMatch={activeMatch}
                  activeLost={activeLost}
                  activeFound={activeFound}
                  factorScoreMap={factorScoreMap}
                  forensicRows={forensicRows}
                  onOpenItemDetail={openItemDetail}
                />
              )}

              {activeTab === 'verification' && (
                <DashboardVerificationTab
                  activeVerification={activeVerification}
                  verLoading={verLoading}
                  answersDraft={answersDraft}
                  onChangeAnswer={(idx, val) =>
                    setAnswersDraft((prev) => ({ ...prev, [idx]: val }))
                  }
                  onStartVerification={handleStartVerification}
                  onSubmitAnswers={handleSubmitAnswers}
                  onOpenRecoveryTab={() => setActiveTab('recovery')}
                  onOpenMessagesTab={() => setActiveTab('messages')}
                />
              )}

              {activeTab === 'playbook' && (
                <DashboardPlaybookTab
                  activeLost={activeLost}
                  activeRetracePlan={activeRetracePlan}
                  retraceLoading={retraceLoading}
                  checkedSteps={checkedSteps}
                  posterQrMatrix={posterQrMatrix}
                  onGenerateRetracePlan={handleGenerateRetracePlan}
                  onToggleStep={(key, checked) =>
                    setCheckedSteps((prev) => ({ ...prev, [key]: checked }))
                  }
                  onDownloadPoster={handleDownloadPoster}
                />
              )}

              {activeTab === 'recovery' && (
                <DashboardRecoveryTab
                  activeMatch={activeMatch}
                  recCase={activeRecoveryCase}
                  pinVisible={pinVisible}
                  pinInput={pinInput}
                  verifyingPin={verifyingPin}
                  recoveryNote={recoveryNote}
                  handoffMethodDraft={handoffMethodDraft}
                  advancing={advancing}
                  onTogglePinVisible={() => setPinVisible((v) => !v)}
                  onCopyHandoffPin={handleCopyHandoffPin}
                  onPinInputChange={setPinInput}
                  onVerifyHandoffPin={handleVerifyHandoffPin}
                  onCreateOrGetCase={createOrGetRecoveryCase}
                  onRecoveryNoteChange={setRecoveryNote}
                  onHandoffMethodChange={setHandoffMethodDraft}
                  onAdvanceRecovery={handleAdvanceRecovery}
                  onGoToVerification={() => setActiveTab('verification')}
                />
              )}

              {activeTab === 'messages' && (
                <DashboardMessagesTab
                  activeMatch={activeMatch}
                  currentUserId={currentUser.userId}
                  activeMessages={activeMessages}
                  messageInput={messageInput}
                  quickTemplates={QUICK_MESSAGE_TEMPLATES}
                  onMessageInputChange={setMessageInput}
                  onSendMessage={handleSendMessage}
                  onFlagMessage={flagMessage}
                  onBlockCounterpart={blockUser}
                />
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
