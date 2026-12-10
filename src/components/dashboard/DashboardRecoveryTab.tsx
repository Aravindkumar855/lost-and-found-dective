import React from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import {
  formatRelativeDate,
  getNextRecoveryStatus,
  getStageIndex,
  getStageMeta,
  RECOVERY_STAGES,
} from '../../lib/workflow';
import type { MatchRecord, RecoveryCase } from '../../types/findit';

interface DashboardRecoveryTabProps {
  activeMatch: MatchRecord;
  recCase: RecoveryCase | null;
  pinVisible: boolean;
  pinInput: string;
  verifyingPin: boolean;
  recoveryNote: string;
  handoffMethodDraft: string;
  advancing: boolean;
  onTogglePinVisible: () => void;
  onCopyHandoffPin: (pin: string) => void;
  onPinInputChange: (value: string) => void;
  onVerifyHandoffPin: (e: React.FormEvent) => void;
  onCreateOrGetCase: (matchId: string) => void;
  onRecoveryNoteChange: (value: string) => void;
  onHandoffMethodChange: (value: string) => void;
  onAdvanceRecovery: () => void;
  onGoToVerification: () => void;
}

export function DashboardRecoveryTab({
  activeMatch,
  recCase,
  pinVisible,
  pinInput,
  verifyingPin,
  recoveryNote,
  handoffMethodDraft,
  advancing,
  onTogglePinVisible,
  onCopyHandoffPin,
  onPinInputChange,
  onVerifyHandoffPin,
  onCreateOrGetCase,
  onRecoveryNoteChange,
  onHandoffMethodChange,
  onAdvanceRecovery,
  onGoToVerification,
}: DashboardRecoveryTabProps) {
  const currentStageIdx = recCase ? getStageIndex(recCase.status) : 2;
  const nextStatus = recCase
    ? getNextRecoveryStatus(recCase.status)
    : 'ownership_verification_pending';

  const requiresVerificationFirst =
    Boolean(nextStatus) &&
    activeMatch.verificationStatus !== 'verified' &&
    (recCase?.status === 'ownership_verification_pending' ||
      nextStatus === 'verification_under_review' ||
      nextStatus === 'ownership_verified' ||
      nextStatus === 'recovery_arranged' ||
      nextStatus === 'item_recovered' ||
      nextStatus === 'case_closed');

  return (
    <div className="p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
        <div>
          <p className="text-xs font-mono text-[#4F46E5] font-semibold">
            Case Code: {recCase?.caseCode || 'Not yet initialized'}
          </p>
          <p className="text-base font-bold text-[#0B1120] mt-0.5">
            {recCase ? getStageMeta(recCase.status).label : 'Potential Match Found'}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Handoff: {recCase?.handoffMethod || 'Pending ownership verification'}
          </p>
        </div>
        {!recCase && (
          <button
            type="button"
            onClick={() => onCreateOrGetCase(activeMatch.matchId)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg"
          >
            Initialize Recovery Case
          </button>
        )}
      </div>

      {/* 9-Stage Visual Stepper */}
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" aria-label="Recovery Workflow Stages">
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
      {recCase && (recCase.handoffPin || recCase.handoffPinVerified || currentStageIdx >= 5) && (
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
                Confirmed by <strong>{recCase.handoffVerifiedBy || 'Participant'}</strong>
                {recCase.handoffVerifiedAt ? ` · ${formatRelativeDate(recCase.handoffVerifiedAt)}` : ''}. Both parties hold an immutable recovery audit record.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B1120]">1. Owner Handshake PIN</p>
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
                          onClick={onTogglePinVisible}
                          aria-label={pinVisible ? 'Hide handoff PIN' : 'Reveal handoff PIN'}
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
                          onClick={() => onCopyHandoffPin(recCase.handoffPin!)}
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
                onSubmit={onVerifyHandoffPin}
                className="p-4 rounded-lg bg-white border border-slate-200 space-y-2.5"
              >
                <label htmlFor="handoff-pin-input" className="block text-xs font-semibold text-[#0B1120]">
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
                    onChange={(e) => onPinInputChange(e.target.value)}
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
                    {verifyingPin && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    Verify PIN
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Advance Workflow Control */}
      {nextStatus && (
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
                onClick={onGoToVerification}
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
                  onChange={(e) => onRecoveryNoteChange(e.target.value)}
                  placeholder="Add handoff note or confirmation detail..."
                  aria-label="Recovery timeline note"
                  className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
                <input
                  type="text"
                  value={handoffMethodDraft}
                  onChange={(e) => onHandoffMethodChange(e.target.value)}
                  placeholder="Safe handoff location (e.g., Campus Security Desk)"
                  aria-label="Safe handoff method"
                  className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onAdvanceRecovery}
                disabled={advancing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg disabled:opacity-60"
              >
                {advancing && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                Confirm &amp; Advance to {getStageMeta(nextStatus).label}
              </button>
            </>
          )}
        </div>
      )}

      {/* Case Audit Timeline */}
      {recCase && recCase.timeline.length > 0 && (
        <div>
          <h4 className="text-sm font-bold text-[#0B1120] mb-3">Case Audit Timeline</h4>
          <div className="space-y-2.5">
            {[...recCase.timeline].reverse().map((evt) => (
              <div
                key={evt.id}
                className="p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0B1120]">{evt.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{evt.description}</p>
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
    </div>
  );
}
