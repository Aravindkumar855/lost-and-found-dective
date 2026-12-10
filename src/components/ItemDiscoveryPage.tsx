import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { ITEM_CATEGORIES, type ItemCategory } from '../types/findit';
import { CardSkeletonGrid, EmptyState, ImageWithFallback } from './ui/DesignSystem';
import { EXPO_EASE, SMOOTH_SPRING } from './ui/MotionPrimitives';

type SortOption = 'newest' | 'oldest' | 'highest_match' | 'event_date';

export function ItemDiscoveryPage() {
  const {
    lostItems,
    foundItems,
    matches,
    isLoadingData,
    discoverTypeFilter,
    setDiscoverTypeFilter,
    openItemDetail,
    setView,
  } = useFindIt();

  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>(discoverTypeFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ItemCategory>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [sinceDate, setSinceDate] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  useEffect(() => {
    setTypeFilter(discoverTypeFilter);
  }, [discoverTypeFilter]);

  const allPublicReports = useMemo(
    () => [...lostItems, ...foundItems].filter((r) => r.visibility === 'public'),
    [lostItems, foundItems]
  );

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    for (const r of allPublicReports) {
      if (r.city.trim()) set.add(r.city.trim());
    }
    return Array.from(set).sort();
  }, [allPublicReports]);

  const matchScoreByReportId = useMemo(() => {
    const map = new Map<string, { score: number; matchId: string }>();
    for (const m of matches) {
      for (const rid of [m.lostReportId, m.foundReportId]) {
        const prev = map.get(rid);
        if (!prev || m.confidenceScore > prev.score) {
          map.set(rid, { score: m.confidenceScore, matchId: m.matchId });
        }
      }
    }
    return map;
  }, [matches]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allPublicReports.filter((r) => {
      if (typeFilter !== 'all' && r.reportType !== typeFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (cityFilter !== 'all' && r.city.toLowerCase() !== cityFilter.toLowerCase()) return false;
      if (sinceDate && r.eventDate < sinceDate) return false;
      if (q) {
        const hay = [
          r.itemName,
          r.description,
          r.category,
          r.brand,
          r.color,
          r.location,
          r.city,
          ...(r.aiVisualTags || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      if (sortBy === 'event_date') return Date.parse(b.eventDate) - Date.parse(a.eventDate);
      if (sortBy === 'highest_match') {
        const sa = matchScoreByReportId.get(a.reportId)?.score ?? -1;
        const sb = matchScoreByReportId.get(b.reportId)?.score ?? -1;
        if (sb !== sa) return sb - sa;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [allPublicReports, typeFilter, categoryFilter, cityFilter, sinceDate, searchQuery, sortBy, matchScoreByReportId]);

  const hasActiveFilters =
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    cityFilter !== 'all' ||
    sinceDate !== '' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setTypeFilter('all');
    setDiscoverTypeFilter('all');
    setCategoryFilter('all');
    setCityFilter('all');
    setSinceDate('');
    setSearchQuery('');
    setSortBy('newest');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            Public Privacy-Safe Catalog · Live Search &amp; AI Indexing
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            Discover Lost &amp; Found Items
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Search verified listings by item traits, category, approximate city, or date. Sensitive
            verification marks stay hidden until ownership is proven.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setView('report-lost')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap"
          >
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={() => setView('report-found')}
            className="px-4 py-2 text-sm font-semibold text-[#0B1120] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            Report Found Item
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <section
        aria-label="Search and filter lost and found items"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by item name, brand, color, AI tag, or area..."
              aria-label="Search lost and found items"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F8FAFC] border border-slate-200 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          {/* Segmented Report Type Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(
              [
                { id: 'all', label: `All (${allPublicReports.length})` },
                {
                  id: 'found',
                  label: `Found (${allPublicReports.filter((r) => r.reportType === 'found').length})`,
                },
                {
                  id: 'lost',
                  label: `Lost (${allPublicReports.filter((r) => r.reportType === 'lost').length})`,
                },
              ] as const
            ).map((tab) => {
              const active = typeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.id);
                    setDiscoverTypeFilter(tab.id);
                  }}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#0B1120] font-semibold' : 'text-slate-600 hover:text-[#0B1120]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="discover-type-pill"
                      transition={{ type: 'spring', ...SMOOTH_SPRING }}
                      className="absolute inset-0 bg-white rounded-md shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary Filter Row */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Filters:
          </span>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ItemCategory)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:border-[#4F46E5] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by city"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:border-[#4F46E5] focus:outline-none"
          >
            <option value="all">All Cities</option>
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1.5">
            <label htmlFor="discoverSinceDate" className="text-xs text-slate-500">
              Since:
            </label>
            <input
              id="discoverSinceDate"
              type="date"
              value={sinceDate}
              onChange={(e) => setSinceDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-700 focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 sm:ml-auto">
            <label htmlFor="discoverSort" className="text-xs text-slate-500">
              Sort:
            </label>
            <select
              id="discoverSort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:border-[#4F46E5] focus:outline-none"
            >
              <option value="newest">Newest Reported</option>
              <option value="highest_match">Highest AI Match</option>
              <option value="event_date">Most Recent Event Date</option>
              <option value="oldest">Oldest Reported</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-mono tabular-nums">
          Showing {filteredReports.length} of {allPublicReports.length} public listing
          {allPublicReports.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          onClick={() => setView('map')}
          className="font-semibold text-[#4F46E5] hover:underline"
        >
          Switch to Location Radar →
        </button>
      </div>

      {/* Results Grid / Loading / Empty State */}
      {isLoadingData ? (
        <CardSkeletonGrid count={6} />
      ) : filteredReports.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" aria-hidden="true" />}
          title="No matching items found"
          description="Try broadening your search terms or clearing active category, city, and date filters. You can also file a report so Lost & Found Detective monitors incoming items for you."
          actionLabel={hasActiveFilters ? 'Clear All Filters' : 'Report Lost Item'}
          onAction={hasActiveFilters ? resetFilters : () => setView('report-lost')}
          secondaryLabel="Report Found Item"
          onSecondary={() => setView('report-found')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredReports.map((item, idx) => {
            const topMatch = matchScoreByReportId.get(item.reportId);
            return (
              <motion.article
                key={item.reportId}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.24), ease: EXPO_EASE }}
                className="group surface-card surface-card-interactive overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => openItemDetail(item.reportId)}
                  className="text-left flex-1 flex flex-col focus-visible:outline-2"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                    <ImageWithFallback
                      src={item.imageUrls[0]}
                      alt={`${item.itemName} (${item.reportType} report)`}
                      category={item.category}
                      className="w-full h-full object-cover kinetic-img"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col w-full">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mb-1.5">
                      <span
                        className={`font-semibold ${
                          item.reportType === 'lost' ? 'text-amber-700' : 'text-[#059669]'
                        }`}
                      >
                        {item.reportType === 'lost' ? 'Lost Item' : 'Found Item'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      {item.color && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.color}</span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-[#0B1120] mb-1.5 leading-snug group-hover:text-[#4F46E5] transition-colors">
                      {item.itemName}
                    </h2>
                    <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1">
                      {item.description}
                    </p>

                    <div className="space-y-1.5 text-xs text-slate-500 pb-3 border-b border-slate-100">
                      <p className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {item.location}, {item.city}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span>
                          {item.eventDate}
                          {item.eventTime ? ` · ${item.eventTime}` : ''}
                        </span>
                      </p>
                    </div>

                    <div className="pt-3 flex items-center justify-between gap-2 text-xs w-full">
                      {topMatch ? (
                        <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                          AI Match Candidate · {topMatch.score}%
                        </span>
                      ) : (
                        <span className="text-slate-500">Monitoring for matches</span>
                      )}
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0B1120] whitespace-nowrap shrink-0">
                        View Details
                        <ArrowRight className="w-3.5 h-3.5 kinetic-arrow" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
