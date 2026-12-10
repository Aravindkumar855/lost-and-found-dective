import React from 'react';
import { motion } from 'motion/react';
import { ExternalLink, MapPin, Scale, Sparkles } from 'lucide-react';
import type { ForensicTraitRow, ItemReport, MatchRecord } from '../../types/findit';
import { ImageWithFallback } from '../ui/DesignSystem';
import { EXPO_EASE } from '../ui/MotionPrimitives';

interface FactorScore {
  label: string;
  score: number;
}

interface DashboardOverviewTabProps {
  activeMatch: MatchRecord;
  activeLost: ItemReport;
  activeFound: ItemReport;
  factorScoreMap: FactorScore[];
  forensicRows: ForensicTraitRow[];
  onOpenItemDetail: (reportId: string) => void;
}

export function DashboardOverviewTab({
  activeMatch,
  activeLost,
  activeFound,
  factorScoreMap,
  forensicRows,
  onOpenItemDetail,
}: DashboardOverviewTabProps) {
  const categoryOverlapPct = Math.round(
    activeMatch.matchingFactors.categorySimilarity <= 1
      ? activeMatch.matchingFactors.categorySimilarity * 100
      : activeMatch.matchingFactors.categorySimilarity
  );

  return (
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
            <strong className="font-mono text-[#0B1120] tabular-nums">{categoryOverlapPct}%</strong>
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
                <h3 className="text-base font-bold text-[#0B1120] mt-1">{report.itemName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {report.category} · {report.brand || 'Unbranded'} · {report.color || 'Color N/A'}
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
                  onClick={() => onOpenItemDetail(report.reportId)}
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
          <span className="text-[11px] text-slate-500">Side-by-side attribute verification</span>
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
  );
}
