import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  Search,
  Shield,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { formatRelativeDate, getStageMeta } from '../lib/workflow';
import { ConfidenceRing } from './ui/DesignSystem';

type AdminTab = 'moderation' | 'verifications' | 'matches' | 'reports' | 'analytics' | 'users';

export function AdminPanel() {
  const {
    currentUser,
    users,
    lostItems,
    foundItems,
    matches,
    verifications,
    recoveryCases,
    moderationQueue,
    isFirebaseAuthenticated,
    setAuthModalOpen,
    resolveModerationItem,
    adminReviewVerification,
    adminUpdateReportVisibility,
    adminFlagReport,
    setSelectedMatchId,
    openItemDetail,
    setView,
  } = useFindIt();

  const [activeTab, setActiveTab] = useState<AdminTab>('moderation');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [reportSearch, setReportSearch] = useState('');
  const [reportVisibilityFilter, setReportVisibilityFilter] = useState<'all' | 'public' | 'flagged' | 'archived'>('all');

  if (!isFirebaseAuthenticated || currentUser.role !== 'admin') {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16">
        <div className="surface-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-[#0B1120]">Verified Admin Authorization Required</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            The administration console and moderation actions are strictly gated behind verified
            Firebase Admin claims. Demo Mode sessions cannot access administrative tools or real user data.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg"
            >
              Sign In with Admin Account
            </button>
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="px-5 py-2.5 text-sm font-semibold text-[#0B1120] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const openModCount = moderationQueue.filter((m) => m.status === 'open').length;
  const pendingReviewCount = verifications.filter(
    (v) => v.reviewStatus === 'needs_admin_review'
  ).length;

  const allReports = useMemo(
    () =>
      [...lostItems, ...foundItems].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      ),
    [lostItems, foundItems]
  );

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return allReports
      .filter((r) => (reportVisibilityFilter === 'all' ? true : r.visibility === reportVisibilityFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.itemName.toLowerCase().includes(q) ||
          r.reportId.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q)
        );
      });
  }, [allReports, reportSearch, reportVisibilityFilter]);

  const categoryCounts = allReports.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] || 0) + 1;
    return acc;
  }, {});

  const tierCounts = {
    high: matches.filter((m) => m.confidenceTier === 'high').length,
    medium: matches.filter((m) => m.confidenceTier === 'medium').length,
    low: matches.filter((m) => m.confidenceTier === 'low').length,
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            Protected Administration Console · {currentUser.name}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            Admin Moderation &amp; Operations
          </h1>
        </div>
      </div>

      {/* Real-Data Admin KPI Overview */}
      <section aria-label="Admin Overview Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Total Reports', value: allReports.length, tone: 'text-[#0B1120]' },
          { label: 'AI Match Pairs', value: matches.length, tone: 'text-[#4F46E5]' },
          { label: 'Open Alerts', value: openModCount, tone: 'text-[#D97706]' },
          { label: 'Pending Reviews', value: pendingReviewCount, tone: 'text-[#4F46E5]' },
          { label: 'Active Recoveries', value: recoveryCases.length, tone: 'text-[#059669]' },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card p-4">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </section>

      {/* Admin Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'moderation', label: `Moderation (${openModCount})` },
            { id: 'verifications', label: `Verifications (${pendingReviewCount})` },
            { id: 'matches', label: `Matches (${matches.length})` },
            { id: 'reports', label: `Reports (${allReports.length})` },
            { id: 'analytics', label: 'Analytics' },
            { id: 'users', label: `Users (${users.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-[#0B1120] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1120]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: MODERATION QUEUE */}
      {activeTab === 'moderation' && (
        <section className="surface-card divide-y divide-slate-100">
          {moderationQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Moderation queue is clear.
            </div>
          ) : (
            moderationQueue.map((item) => (
              <div
                key={item.itemId}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#D97706] capitalize">
                      {item.category.replace(/_/g, ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500">
                      {item.targetType} / {item.targetId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize font-semibold text-[#4F46E5]">{item.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">{formatRelativeDate(item.createdAt)}</span>
                  </div>
                  <p className="text-sm text-[#0B1120]">{item.reason}</p>
                  {item.resolutionNotes && (
                    <p className="text-xs text-slate-600">
                      Resolution note: {item.resolutionNotes}
                    </p>
                  )}
                </div>

                {item.status === 'open' && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={resolutionNotes[item.itemId] || ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                      }
                      placeholder="Audit note..."
                      aria-label={`Resolution note for ${item.itemId}`}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        resolveModerationItem(
                          item.itemId,
                          'approved',
                          resolutionNotes[item.itemId] || 'Reviewed and approved by admin.'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg whitespace-nowrap"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        resolveModerationItem(
                          item.itemId,
                          'rejected',
                          resolutionNotes[item.itemId] || 'Marked duplicate/rejected by admin.'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB: VERIFICATION REQUESTS */}
      {activeTab === 'verifications' && (
        <section className="surface-card divide-y divide-slate-100">
          {verifications.map((ver) => {
            const match = matches.find((m) => m.matchId === ver.matchId);
            return (
              <div key={ver.verificationId} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#4F46E5]">
                      {ver.verificationId} · Match {match?.investigationId || ver.matchId}
                    </p>
                    <p className="text-sm font-bold text-[#0B1120] capitalize mt-0.5">
                      Status: {ver.reviewStatus.replace(/_/g, ' ')} · Score:{' '}
                      <span className="font-mono tabular-nums">
                        {ver.assessmentScore !== null ? `${ver.assessmentScore}/100` : 'Pending'}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatchId(ver.matchId);
                        setView('dashboard');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      Inspect Match
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        adminReviewVerification(
                          ver.verificationId,
                          'verified',
                          'Admin confirmed ownership after reviewing withheld details.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve Ownership
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        adminReviewVerification(
                          ver.verificationId,
                          'rejected',
                          'Admin rejected ownership claim due to insufficient match with withheld details.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Reject Claim
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{ver.assessmentReasoning}</p>

                {/* Inline Q&A Audit Preview */}
                {ver.questions.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {ver.questions.map((q, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs"
                      >
                        <p className="font-semibold text-[#0B1120]">Q{idx + 1}. {q}</p>
                        <p className="text-slate-600 mt-0.5">
                          Response: {ver.submittedAnswers[idx] || 'Awaiting claimant response'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* TAB: MATCH MANAGEMENT */}
      {activeTab === 'matches' && (
        <section className="surface-card divide-y divide-slate-100">
          {matches.map((m) => {
            const lost = lostItems.find((l) => l.reportId === m.lostReportId);
            const found = foundItems.find((f) => f.reportId === m.foundReportId);
            return (
              <div
                key={m.matchId}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <ConfidenceRing score={m.confidenceScore} tier={m.confidenceTier} size={52} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#4F46E5]">{m.investigationId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-[#0B1120]">
                        {m.confidenceTier} tier
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{m.verificationStatus.replace(/_/g, ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.aiSource === 'gemini-live' ? 'Gemini AI' : 'Deterministic'}</span>
                    </div>
                    <p className="text-sm font-bold text-[#0B1120] mt-1">
                      {lost?.itemName || m.lostReportId} ↔ {found?.itemName || m.foundReportId}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{m.explanation}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMatchId(m.matchId);
                    setView('dashboard');
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  Inspect Case
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* TAB: ALL REPORTS MANAGEMENT */}
      {activeTab === 'reports' && (
        <section className="surface-card overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Filter by item name, ID, or location..."
                aria-label="Search reports table"
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter reports by visibility"
              value={reportVisibilityFilter}
              onChange={(e) =>
                setReportVisibilityFilter(
                  e.target.value as 'all' | 'public' | 'flagged' | 'archived'
                )
              }
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">All Visibility</option>
              <option value="public">Public</option>
              <option value="flagged">Flagged</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-500">
                  <th className="py-3 px-4 font-semibold">Report</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Location</th>
                  <th className="py-3 px-4 font-semibold">Visibility</th>
                  <th className="py-3 px-4 font-semibold">Workflow Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((r) => (
                  <tr key={r.reportId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => openItemDetail(r.reportId)}
                        className="font-semibold text-[#0B1120] hover:text-[#4F46E5] inline-flex items-center gap-1 text-left"
                      >
                        {r.itemName}
                        <ExternalLink className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      </button>
                      <p className="text-xs font-mono text-slate-500">
                        {r.reportId} {r.isDuplicateOf ? `· dup of ${r.isDuplicateOf}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs font-semibold">
                      <span className={r.reportType === 'lost' ? 'text-[#D97706]' : 'text-[#059669]'}>
                        {r.reportType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {r.location}, {r.city}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize font-medium text-slate-700">
                      {r.visibility}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4F46E5] font-semibold">
                      {getStageMeta(r.status).label}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2.5 whitespace-nowrap">
                      {r.visibility !== 'public' && (
                        <button
                          type="button"
                          onClick={() =>
                            adminUpdateReportVisibility(r.reportId, r.reportType, 'public')
                          }
                          className="text-xs font-semibold text-[#059669] hover:underline"
                        >
                          Approve
                        </button>
                      )}
                      {r.visibility !== 'flagged' && (
                        <button
                          type="button"
                          onClick={() =>
                            adminFlagReport(
                              r.reportId,
                              r.reportType,
                              'Flagged by admin for manual audit.'
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D97706] hover:underline"
                        >
                          <Flag className="w-3 h-3" aria-hidden="true" />
                          Flag
                        </button>
                      )}
                      {r.visibility !== 'archived' && (
                        <button
                          type="button"
                          onClick={() =>
                            adminUpdateReportVisibility(r.reportId, r.reportType, 'archived')
                          }
                          className="text-xs font-medium text-slate-500 hover:text-red-600"
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB: PLATFORM ANALYTICS */}
      {activeTab === 'analytics' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="surface-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0B1120]">Reports by Category</h2>
            <div className="space-y-3">
              {Object.entries(categoryCounts).map(([cat, count]) => {
                const pct = Math.round((count / Math.max(1, allReports.length)) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-700 font-medium">{cat}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#4F46E5] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface-card p-6 space-y-5">
            <h2 className="text-base font-bold text-[#0B1120]">AI Confidence Tier Distribution</h2>
            <div className="space-y-3">
              {(
                [
                  { label: 'High Confidence (>=75%)', count: tierCounts.high, color: 'bg-[#059669]' },
                  { label: 'Medium Confidence (50–74%)', count: tierCounts.medium, color: 'bg-[#4F46E5]' },
                  { label: 'Low Confidence (<50%)', count: tierCounts.low, color: 'bg-[#D97706]' },
                ] as const
              ).map((tier) => {
                const pct = Math.round((tier.count / Math.max(1, matches.length)) * 100);
                return (
                  <div key={tier.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-700 font-medium">{tier.label}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {tier.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${tier.color} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 pt-2 border-t border-slate-100">
              <ShieldAlert className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              All analytics reflect live application and database records.
            </p>
          </div>
        </section>
      )}

      {/* TAB: USERS MANAGEMENT */}
      {activeTab === 'users' && (
        <section className="surface-card overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2 text-sm font-bold text-[#0B1120]">
            <Users className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
            Registered &amp; Demo Accounts
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-500">
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-4 font-semibold">User ID</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Reports</th>
                  <th className="py-3 px-4 font-semibold">Account Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const repCount = allReports.filter((r) => r.userId === u.userId).length;
                  return (
                    <tr key={u.userId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-[#0B1120]">{u.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">{u.userId}</td>
                      <td className="py-3 px-4 capitalize text-xs font-semibold text-[#4F46E5]">
                        {u.role}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">{repCount}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {u.isDemo ? 'Demo Persona' : 'Firebase Auth'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
