import React, { useState } from 'react';
import { Package } from 'lucide-react';

export function ImageWithFallback({
  src,
  alt,
  category,
  className = 'w-full h-full object-cover',
}: {
  src?: string;
  alt: string;
  category?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-[#EEF2FF] to-slate-100 text-slate-600 p-4 text-center">
        <Package className="w-7 h-7 text-[#4F46E5]/70 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-700">{category || 'Belonging Preview'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ConfidenceRing({
  score,
  tier,
  size = 76,
}: {
  score: number;
  tier: 'high' | 'medium' | 'low';
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    tier === 'high' ? '#059669' : tier === 'medium' ? '#D97706' : '#64748B';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${clamped}% match confidence (${tier})`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 320ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-bold font-mono tabular-nums text-[#0B1120] leading-none">
          {clamped}%
        </span>
        <span className="text-[10px] font-medium text-slate-500 capitalize mt-0.5">{tier}</span>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#0B1120]">{title}</h3>
      <p className="text-sm text-slate-600 mt-1.5 max-w-md leading-relaxed">{description}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="px-4 py-2 text-sm font-medium text-[#0B1120] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function CardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      aria-busy="true"
      aria-label="Loading items"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-skeleton"
        >
          <div className="aspect-[4/3] bg-slate-200/80" />
          <div className="p-5 space-y-3">
            <div className="h-3 w-32 bg-slate-200 rounded" />
            <div className="h-5 w-4/5 bg-slate-200 rounded" />
            <div className="h-3.5 w-full bg-slate-100 rounded" />
            <div className="h-3.5 w-2/3 bg-slate-100 rounded" />
            <div className="pt-3 border-t border-slate-100 flex justify-between">
              <div className="h-3 w-28 bg-slate-200 rounded" />
              <div className="h-3 w-20 bg-slate-200 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function BrandMark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <span
        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-sm tracking-tight shrink-0 ${
          dark
            ? 'bg-[#4F46E5] text-white'
            : 'bg-[#0B1120] text-white'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.3">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" strokeLinecap="round" />
          <circle cx="11" cy="11" r="2" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <span
        className={`text-[14.5px] font-extrabold tracking-tight ${
          dark ? 'text-white' : 'text-[#0B1120]'
        }`}
      >
        Lost &amp; Found Detective
      </span>
    </span>
  );
}
