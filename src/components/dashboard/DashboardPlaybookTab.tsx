import React from 'react';
import { Clock, Compass, Download, Loader2, Printer, Sparkles } from 'lucide-react';
import type { ItemReport, RetracePlan } from '../../types/findit';

interface DashboardPlaybookTabProps {
  activeLost: ItemReport;
  activeRetracePlan: RetracePlan | null;
  retraceLoading: boolean;
  checkedSteps: Record<string, boolean>;
  posterQrMatrix: boolean[][];
  onGenerateRetracePlan: () => void;
  onToggleStep: (key: string, checked: boolean) => void;
  onDownloadPoster: () => void;
}

export function DashboardPlaybookTab({
  activeLost,
  activeRetracePlan,
  retraceLoading,
  checkedSteps,
  posterQrMatrix,
  onGenerateRetracePlan,
  onToggleStep,
  onDownloadPoster,
}: DashboardPlaybookTabProps) {
  return (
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
            onClick={onGenerateRetracePlan}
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
            Generate a localized recovery checklist tailored to <strong>{activeLost.itemName}</strong> last seen near{' '}
            <strong>
              {activeLost.location}, {activeLost.city}
            </strong>
            .
          </p>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0B1120]">{activeRetracePlan.summary}</p>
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
                            spot.priority === 'high' ? 'text-[#4F46E5]' : 'text-slate-600'
                          }`}
                        >
                          {spot.priority} priority
                        </span>
                        <span className="font-mono text-slate-500">{spot.windowHint}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#0B1120]">{spot.place}</p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{spot.reason}</p>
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
                          onChange={(e) => onToggleStep(key, e.target.checked)}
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
            onClick={onDownloadPoster}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download Poster (.svg)
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row items-start justify-between gap-5">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[#0B1120]">LOST ITEM NOTICE</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#4F46E5]">{activeLost.reportId}</span>
            </div>
            <p className="text-lg font-bold text-[#0B1120]">{activeLost.itemName}</p>
            <p className="text-xs text-slate-600">
              {activeLost.category} · {activeLost.color || 'Color N/A'} ·{' '}
              {activeLost.brand || 'Unbranded'}
            </p>
            <p className="text-xs text-slate-700 leading-relaxed">{activeLost.description}</p>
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
                    <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0B1120" />
                  ) : null
                )
              )}
            </svg>
            <p className="font-mono text-[10px] text-slate-500 mt-1.5">Ref {activeLost.reportId}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
