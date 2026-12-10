import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Compass,
  Flag,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { formatApproxZoneCoords } from '../lib/mapUtils';
import { haversineKm } from '../lib/matchingEngine';
import { getStageMeta } from '../lib/workflow';
import type { RetracePlan } from '../types/findit';
import { ConfidenceRing, EmptyState, ImageWithFallback } from './ui/DesignSystem';

export function ItemDetailPage() {
  const {
    lostItems,
    foundItems,
    matches,
    selectedReportId,
    setSelectedMatchId,
    setAssistantDraft,
    openItemDetail,
    fetchRetracePlan,
    adminFlagReport,
    setView,
    showToast,
  } = useFindIt();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [retracePlan, setRetracePlan] = useState<RetracePlan | null>(null);
  const [retraceLoading, setRetraceLoading] = useState(false);
  const [flagging, setFlagging] = useState(false);

  const report = useMemo(() => {
    const all = [...lostItems, ...foundItems];
    return all.find((r) => r.reportId === selectedReportId) || all[0] || null;
  }, [lostItems, foundItems, selectedReportId]);

  const linkedMatches = useMemo(() => {
    if (!report) return [];
    return matches
      .filter((m) => m.lostReportId === report.reportId || m.foundReportId === report.reportId)
      .sort((a, b) => b.confidenceScore - a.confidenceScore);
  }, [matches, report]);

  const nearbyOpposite = useMemo(() => {
    if (!report) return [];
    const pool = (report.reportType === 'lost' ? foundItems : lostItems).filter(
      (r) => r.visibility === 'public'
    );
    return pool
      .map((item) => ({
        item,
        distanceKm: haversineKm(report.approxLat, report.approxLng, item.approxLat, item.approxLng),
      }))
      .sort((a, b) => (Number.isNaN(a.distanceKm) ? 999 : a.distanceKm) - (Number.isNaN(b.distanceKm) ? 999 : b.distanceKm))
      .slice(0, 3);
  }, [report, lostItems, foundItems]);

  if (!report) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <EmptyState
          icon={<Sparkles className="w-5 h-5" aria-hidden="true" />}
          title="Item record unavailable"
          description="This report could not be located. Return to the public catalog to browse active lost and found items."
          actionLabel="Back to Discover Items"
          onAction={() => setView('discover')}
        />
      </div>
    );
  }

  const stageMeta = getStageMeta(report.status);
  const isLost = report.reportType === 'lost';
  const activePhoto = report.imageUrls[activeImageIdx] || report.imageUrls[0];

  const handleReportMatchingOpposite = () => {
    setAssistantDraft({
      reportType: isLost ? 'found' : 'lost',
      itemName: report.itemName,
      category: report.category,
      brand: report.brand,
      color: report.color,
      location: report.location,
      city: report.city,
    });
    setView(isLost ? 'report-found' : 'report-lost');
  };

  const handleBuildRetrace = async () => {
    setRetraceLoading(true);
    try {
      const plan = await fetchRetracePlan(report);
      setRetracePlan(plan);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to generate re-trace plan.');
    } finally {
      setRetraceLoading(false);
    }
  };

  const handleFlag = () => {
    setFlagging(true);
    adminFlagReport(
      report.reportId,
      report.reportType,
      'User flagged listing from Item Detail page for duplicate or safety review.'
    );
    window.setTimeout(() => setFlagging(false), 600);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setView('discover')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1120] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Discover Items
        </button>

        <button
          type="button"
          onClick={handleFlag}
          disabled={flagging}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-amber-700 transition-colors"
        >
          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          Report suspicious listing
        </button>
      </div>

      {/* Main Split: Large Photo & Details (Left) + AI Matches & Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Hero Photo Gallery */}
          <div className="surface-card overflow-hidden">
            <div className="aspect-[16/10] bg-slate-100">
              <ImageWithFallback
                src={activePhoto}
                alt={report.itemName}
                category={report.category}
                className="w-full h-full object-cover"
              />
            </div>

            {report.imageUrls.length > 1 && (
              <div className="p-3 border-t border-slate-100 flex items-center gap-2 overflow-x-auto">
                {report.imageUrls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 ${
                      idx === activeImageIdx ? 'border-[#4F46E5]' : 'border-transparent opacity-75'
                    }`}
                  >
                    <ImageWithFallback
                      src={url}
                      alt={`${report.itemName} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Item Metadata & Full Description */}
          <section className="surface-card p-6 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                <span className={`font-semibold ${isLost ? 'text-amber-700' : 'text-[#059669]'}`}>
                  {isLost ? 'Lost Item Report' : 'Found Item Report'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{report.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{report.reportId}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#4F46E5]">{stageMeta.label}</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0B1120] leading-snug">{report.itemName}</h1>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{report.description}</p>

            {/* Structured Attributes Grid */}
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Brand</dt>
                <dd className="font-semibold text-[#0B1120] mt-0.5">{report.brand || 'Unbranded'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Primary Color</dt>
                <dd className="font-semibold text-[#0B1120] mt-0.5">{report.color || 'Unspecified'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">{isLost ? 'Date Lost' : 'Date Found'}</dt>
                <dd className="font-semibold font-mono text-[#0B1120] mt-0.5">
                  {report.eventDate} {report.eventTime && `· ${report.eventTime}`}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-xs text-slate-500">Visible Distinguishing Characteristics</dt>
                <dd className="text-sm text-slate-700 mt-0.5">
                  {report.distinguishingFeatures || 'No additional public features listed.'}
                </dd>
              </div>
              {!isLost && report.itemCustodyStatus && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-slate-500">Custody Status</dt>
                  <dd className="text-sm font-medium text-[#059669] mt-0.5">
                    {report.itemCustodyStatus}
                  </dd>
                </div>
              )}
            </dl>

            {report.aiVisualTags && report.aiVisualTags.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 mb-1.5">AI-Indexed Visual Cues</p>
                <p className="text-xs text-slate-700">{report.aiVisualTags.join(' · ')}</p>
              </div>
            )}

            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
              <Lock className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Private identifying details (serial numbers, hidden marks, inside contents) are
                withheld from public view and used strictly during AI ownership verification.
              </span>
            </div>
          </section>

          {/* Optional AI Re-Trace Plan for Lost Items */}
          {isLost && (
            <section className="surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B1120]">AI Detective Re-Trace Plan</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Generate prioritized physical checkpoints near {report.location}, {report.city}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBuildRetrace}
                  disabled={retraceLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {retraceLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {retracePlan ? 'Refresh Plan' : 'Generate Re-Trace Plan'}
                </button>
              </div>

              {retracePlan && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <p className="text-sm text-slate-700">{retracePlan.summary}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {retracePlan.hotspots.map((h, i) => (
                      <div key={i} className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                        <p className="text-[11px] font-semibold text-[#4F46E5] capitalize">
                          {h.priority} priority · {h.windowHint}
                        </p>
                        <p className="text-xs font-bold text-[#0B1120] mt-1">{h.place}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{h.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Location Zone + AI Matches + Safe Recovery Actions */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Location & Primary Actions Card */}
          <div className="surface-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0B1120]">Location &amp; Recovery Actions</h2>
            <div className="space-y-2 text-sm text-slate-700">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {report.location}, {report.city}
                </span>
              </p>
              <p className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                Reported on {report.eventDate} ·{' '}
                {formatApproxZoneCoords(report.approxLat, report.approxLng)}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              {linkedMatches.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMatchId(linkedMatches[0].matchId);
                    setView('dashboard');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Inspect AI Match &amp; Verify Ownership
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReportMatchingOpposite}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors"
                >
                  {isLost ? 'I Found This Item — Submit Found Report' : 'This Is Mine — Submit Lost Report'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setView('map')}
                className="w-full px-4 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Explore Approximate Zone on Map
              </button>
            </div>
          </div>

          {/* Linked AI Matches Card */}
          <div className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1120]">
                AI Match Candidates ({linkedMatches.length})
              </h2>
              <span className="text-xs text-slate-500">Live engine</span>
            </div>

            {linkedMatches.length === 0 ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                No automated match pair yet. Filing a matching {isLost ? 'found' : 'lost'} report
                triggers instant AI comparison and ownership verification.
              </p>
            ) : (
              <div className="space-y-3">
                {linkedMatches.map((m) => (
                  <div
                    key={m.matchId}
                    className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center gap-4"
                  >
                    <ConfidenceRing score={m.confidenceScore} tier={m.confidenceTier} size={64} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-mono font-semibold text-[#4F46E5]">
                        {m.investigationId} · {m.verificationStatus.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                        {m.explanation}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMatchId(m.matchId);
                          setView('dashboard');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline pt-1"
                      >
                        Open side-by-side comparison
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Nearby Opposite-Type Reports */}
          <div className="surface-card p-6 space-y-3.5">
            <h2 className="text-sm font-bold text-[#0B1120]">
              Closest {isLost ? 'Found' : 'Lost'} Reports by Distance
            </h2>
            <div className="divide-y divide-slate-100">
              {nearbyOpposite.map(({ item, distanceKm }) => (
                <button
                  key={item.reportId}
                  type="button"
                  onClick={() => openItemDetail(item.reportId)}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:text-[#4F46E5] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0B1120] truncate">{item.itemName}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.location}, {item.city} · {item.eventDate}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#4F46E5] tabular-nums shrink-0">
                    {Number.isFinite(distanceKm) ? `${distanceKm.toFixed(2)} km` : 'Nearby'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
