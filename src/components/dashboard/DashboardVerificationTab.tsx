import React from 'react';
import { ArrowRight, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import type { VerificationRecord } from '../../types/findit';

interface DashboardVerificationTabProps {
  activeVerification: VerificationRecord | null;
  verLoading: boolean;
  answersDraft: Record<number, string>;
  onChangeAnswer: (index: number, value: string) => void;
  onStartVerification: () => void;
  onSubmitAnswers: (e: React.FormEvent) => void;
  onOpenRecoveryTab: () => void;
  onOpenMessagesTab: () => void;
}

export function DashboardVerificationTab({
  activeVerification,
  verLoading,
  answersDraft,
  onChangeAnswer,
  onStartVerification,
  onSubmitAnswers,
  onOpenRecoveryTab,
  onOpenMessagesTab,
}: DashboardVerificationTabProps) {
  return (
    <div className="p-5 sm:p-6 space-y-5">
      <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5]">Zero-Leak Ownership Challenge</p>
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
            onClick={onStartVerification}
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
                    onClick={onOpenRecoveryTab}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg"
                  >
                    Open Recovery &amp; Handshake PIN
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenMessagesTab}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50"
                  >
                    Message Counterpart
                  </button>
                </div>
              )}
            </div>
          )}

          {activeVerification.reviewStatus === 'pending_answers' ? (
            <form onSubmit={onSubmitAnswers} className="space-y-4">
              {activeVerification.questions.map((q, idx) => (
                <div key={idx} className="space-y-1.5">
                  <label htmlFor={`ver-q-${idx}`} className="block text-sm font-semibold text-[#0B1120]">
                    Q{idx + 1}. {q}
                  </label>
                  <input
                    id={`ver-q-${idx}`}
                    type="text"
                    required
                    value={answersDraft[idx] || ''}
                    onChange={(e) => onChangeAnswer(idx, e.target.value)}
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
  );
}
