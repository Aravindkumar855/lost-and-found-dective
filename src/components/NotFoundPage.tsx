import React from 'react';
import { ArrowLeft, Compass, FileSearch, Home, Search } from 'lucide-react';
import { useFindIt } from '../context/FindItContext';

export function NotFoundPage() {
  const { setView, setDiscoverTypeFilter } = useFindIt();
  const attemptedPath =
    typeof window !== 'undefined' ? window.location.pathname : '/unknown';

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 lg:px-8 py-16 pb-24">
      <div className="surface-card p-8 sm:p-10 text-center space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 text-[#4F46E5] flex items-center justify-center mx-auto">
          <FileSearch className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#4F46E5]">
            404 · Page Not Found
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            The route{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs text-[#0B1120]">
              {attemptedPath}
            </code>{' '}
            doesn&apos;t match an active Lost &amp; Found Detective workspace page.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setView('landing')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Go to Homepage
          </button>
          <button
            type="button"
            onClick={() => {
              setDiscoverTypeFilter('all');
              setView('discover');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0B1120] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            Browse Catalog
          </button>
          <button
            type="button"
            onClick={() => setView('map')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            Location Radar
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                window.history.back();
              } else {
                setView('landing');
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B1120]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Go Back
          </button>
        </div>
      </div>
    </div>
  );
}
