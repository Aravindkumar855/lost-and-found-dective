import React from 'react';
import { AlertTriangle, Flag, MessageSquare, Send, UserX } from 'lucide-react';
import { formatRelativeDate } from '../../lib/workflow';
import type { MatchMessage, MatchRecord } from '../../types/findit';

interface DashboardMessagesTabProps {
  activeMatch: MatchRecord;
  currentUserId: string;
  activeMessages: MatchMessage[];
  messageInput: string;
  quickTemplates: string[];
  onMessageInputChange: (value: string) => void;
  onSendMessage: (e: React.FormEvent) => void;
  onFlagMessage: (messageId: string, reason: string) => void;
  onBlockCounterpart: (otherUserId: string) => void;
}

export function DashboardMessagesTab({
  activeMatch,
  currentUserId,
  activeMessages,
  messageInput,
  quickTemplates,
  onMessageInputChange,
  onSendMessage,
  onFlagMessage,
  onBlockCounterpart,
}: DashboardMessagesTabProps) {
  return (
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
              activeMatch.lostOwnerId === currentUserId
                ? activeMatch.foundOwnerId
                : activeMatch.lostOwnerId;
            onBlockCounterpart(otherId);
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
            const mine = msg.senderId === currentUserId;
            return (
              <div
                key={msg.messageId}
                className={`p-3.5 rounded-xl border ${
                  mine ? 'bg-indigo-50/70 border-indigo-200 ml-8' : 'bg-white border-slate-200 mr-8'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="font-semibold text-[#0B1120]">{msg.senderName}</span>
                  <div className="flex items-center gap-3 text-slate-500">
                    <span className="font-mono">{formatRelativeDate(msg.createdAt)}</span>
                    {!mine && !msg.flagged && (
                      <button
                        type="button"
                        onClick={() => onFlagMessage(msg.messageId, 'Reported from secure match chat.')}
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
        {quickTemplates.map((tpl) => (
          <button
            key={tpl}
            type="button"
            onClick={() => onMessageInputChange(tpl)}
            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors text-left"
          >
            {tpl}
          </button>
        ))}
      </div>

      <form onSubmit={onSendMessage} className="flex items-center gap-2.5">
        <input
          type="text"
          value={messageInput}
          onChange={(e) => onMessageInputChange(e.target.value)}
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
  );
}
