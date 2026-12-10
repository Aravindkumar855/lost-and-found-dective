import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Compass,
  Eye,
  FileSearch,
  Lock,
  MapPin,
  QrCode,
  Route,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { HERO_IMAGE_URL } from '../lib/demoSeed';
import { ImageWithFallback } from './ui/DesignSystem';

export function LandingPage() {
  const {
    setView,
    setDiscoverTypeFilter,
    openItemDetail,
    lostItems,
    foundItems,
    matches,
    recoveryCases,
    setSelectedMatchId,
    setAuthModalOpen,
  } = useFindIt();

  const publicReports = [...lostItems, ...foundItems]
    .filter((r) => r.visibility === 'public')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 6);

  const verifiedMatchesCount = matches.filter((m) => m.verificationStatus === 'verified').length;
  const recoveredCount =
    recoveryCases.filter((c) => c.status === 'item_recovered' || c.status === 'case_closed').length +
    foundItems.filter((f) => f.status === 'item_recovered').length;

  // Pick highest-scoring live match for the authentic hero preview
  const featuredMatch = [...matches].sort((a, b) => b.confidenceScore - a.confidenceScore)[0] || null;
  const featuredLost = featuredMatch
    ? lostItems.find((l) => l.reportId === featuredMatch.lostReportId)
    : null;
  const featuredFound = featuredMatch
    ? foundItems.find((f) => f.reportId === featuredMatch.foundReportId)
    : null;

  const handleBrowseFound = () => {
    setDiscoverTypeFilter('found');
    setView('discover');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-[#F8FAFC] text-[#0B1120]">
      {/* HERO SECTION */}
      <section className="relative bg-white border-b border-slate-200 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-editorial-grid opacity-55 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -top-32 right-0 w-[560px] h-[560px] rounded-full bg-gradient-to-br from-[#4F46E5]/10 via-indigo-400/5 to-transparent blur-3xl pointer-events-none"
        />

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-semibold text-[#4F46E5] mb-3.5">
                Lost &amp; Found Detective · Autonomous AI Recovery
              </p>

              <h1
                className="font-extrabold tracking-tight text-[#0B1120] leading-[1.06] mb-5"
                style={{ fontSize: 'clamp(2.35rem, 4.1vw, 3.6rem)', textWrap: 'balance' }}
              >
                Lost Something? Let AI Help You Find It.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                Report a missing or found belonging in under a minute. Lost &amp; Found Detective cross-analyzes
                photos, descriptions, approximate zones, and timestamps to surface explainable
                matches and verify rightful ownership before any handoff.
              </p>

              <div className="space-y-3.5 mb-8">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setView('report-lost')}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors shadow-xs whitespace-nowrap shrink-0"
                  >
                    Report Lost Item
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleBrowseFound}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-[#0B1120] bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Found Items
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setView('report-found')}
                    className="font-medium text-slate-700 hover:text-[#4F46E5] transition-colors whitespace-nowrap"
                  >
                    Found something? Log a found item →
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('dashboard')}
                    className="font-medium text-slate-500 hover:text-[#0B1120] transition-colors whitespace-nowrap"
                  >
                    Open Detective Dashboard
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Multimodal image &amp; text matching</span>
                <span aria-hidden="true">·</span>
                <span>Withheld-detail ownership verification</span>
                <span aria-hidden="true">·</span>
                <span>Dual-PIN safe handoff</span>
              </div>
            </motion.div>

            {/* Right Focal Visual: Editorial Imagery + Live Matching Preview */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex"
            >
              <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-[#0B1120] min-h-[340px] lg:min-h-[430px] shadow-sm">
                <img
                  src={HERO_IMAGE_URL}
                  alt="Lost & Found Detective workspace analyzing everyday belongings including a black laptop sleeve, keys, and cobalt watch"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/55 to-transparent" />

                <div className="absolute inset-x-0 bottom-0 p-6 text-white space-y-4">
                  <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-indigo-300">
                        Live Matching Preview · {featuredMatch?.investigationId || 'Active Pipeline'}
                      </p>
                      <p className="text-base font-bold text-white truncate mt-1">
                        {featuredLost && featuredFound
                          ? `${featuredLost.itemName} ↔ ${featuredFound.itemName}`
                          : 'Autonomous multi-factor item comparison'}
                      </p>
                      <p className="text-xs text-slate-300 mt-1 line-clamp-2">
                        {featuredMatch
                          ? `${featuredMatch.matchingFactors.distanceKm !== null ? `~${featuredMatch.matchingFactors.distanceKm} km proximity · ` : ''}Visual ${featuredMatch.matchingFactors.visualSimilarity}% · Description ${featuredMatch.matchingFactors.descriptionSimilarity}% · Verification required before handoff.`
                          : 'Scores visual attributes, location radius, and timestamp alignment without exposing private details.'}
                      </p>
                    </div>
                    {featuredMatch && (
                      <div className="text-right shrink-0">
                        <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-400">
                          {featuredMatch.confidenceScore}%
                        </p>
                        <p className="text-[11px] text-slate-300 capitalize">
                          {featuredMatch.confidenceTier} match
                        </p>
                      </div>
                    )}
                  </div>

                  {featuredMatch && (
                    <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-300">
                        {featuredLost?.location}, {featuredLost?.city}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMatchId(featuredMatch.matchId);
                          setView('dashboard');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-200 hover:text-white whitespace-nowrap shrink-0"
                      >
                        Inspect Live Case
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>

          {/* LIVE PLATFORM STATISTICS STRIP (100% REAL DATA) */}
          <div className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Lost Reports Indexed</p>
              <p className="text-3xl font-bold text-[#0B1120] font-mono tabular-nums">
                {lostItems.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Active records in platform</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Found Items Logged</p>
              <p className="text-3xl font-bold text-[#0B1120] font-mono tabular-nums">
                {foundItems.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Privacy-safe public listings</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">AI Matches Discovered</p>
              <p className="text-3xl font-bold text-[#4F46E5] font-mono tabular-nums">
                {matches.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {verifiedMatchesCount} verified through Q&amp;A
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Items Recovered</p>
              <p className="text-3xl font-bold text-[#059669] font-mono tabular-nums">
                {recoveredCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">Tracked through 9-stage handoff</p>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS — 4 CLEAR STEPS */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#4F46E5] mb-2">How Lost &amp; Found Detective Works</p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            From missing item to verified recovery in four structured steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              step: '01.',
              title: 'Report a lost or found item',
              body: 'Upload photos, approximate location, date, and private identifying details kept strictly hidden from public listings.',
            },
            {
              step: '02.',
              title: 'AI analyzes photos & text',
              body: 'Gemini vision and natural-language extraction identify brand, color, category, and subtle visual cues automatically.',
            },
            {
              step: '03.',
              title: 'Discover explainable matches',
              body: 'Weighted scoring compares descriptions, visual traits, Haversine distance, and date proximity with transparent reasoning.',
            },
            {
              step: '04.',
              title: 'Verify ownership & recover',
              body: 'Claimants answer AI-generated questions checked against withheld notes before unlocking secure messaging and Dual-PIN handoff.',
            },
          ].map((item) => (
            <div key={item.step} className="surface-card p-6 flex flex-col justify-between">
              <div>
                <p className="font-mono text-sm font-semibold text-[#4F46E5] mb-3">{item.step}</p>
                <h3 className="text-base font-bold text-[#0B1120] mb-2">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CAPABILITIES BENTO GRID (ASYMMETRIC PREMIUM SAAS LAYOUT) */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#4F46E5] mb-2">Platform Capabilities</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
                Built for accurate discovery and zero-compromise ownership safety
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:text-[#4338CA] whitespace-nowrap shrink-0"
            >
              Explore Detective Workspace
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Marquee Card: AI Image Matching (2-column span) */}
            <div className="md:col-span-2 bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 max-w-lg">
                  <h3 className="text-lg font-bold text-[#0B1120]">
                    AI-powered image matching &amp; forensic trait comparison
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Every uploaded photo is analyzed for color, brand, material, and visual tags.
                    Candidate pairs display a side-by-side Forensic Trait Matrix highlighting
                    aligned, partial, and conflicting clues so you can verify at a glance.
                  </p>
                </div>
                <ScanSearch className="w-6 h-6 text-[#4F46E5] shrink-0" aria-hidden="true" />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-4 border-t border-slate-200/80">
                <span>6-dimension normalized scoring</span>
                <span aria-hidden="true">·</span>
                <span>Live Gemini vision extraction</span>
                <span aria-hidden="true">·</span>
                <span>Automatic duplicate screening</span>
              </div>
            </div>

            {/* Smart Description Analysis */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <FileSearch className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1120]">Smart description analysis</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Natural-language processing parses everyday descriptions and pairs with the AI
                  Detective Co-Pilot to pre-fill reports from chat or voice.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('report-lost')}
                className="text-xs font-semibold text-[#4F46E5] hover:underline text-left"
              >
                Try AI report intake →
              </button>
            </div>

            {/* Location-Aware Discovery */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <Compass className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1120]">Location-aware discovery</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Explore approximate zones on the interactive Location Radar with real Haversine
                  distance calculations—never exposing exact home addresses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('map')}
                className="text-xs font-semibold text-[#4F46E5] hover:underline text-left"
              >
                Open Location Radar →
              </button>
            </div>

            {/* Ownership Verification */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <ShieldCheck className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1120]">Ownership verification</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  AI generates targeted verification questions from withheld finder notes.
                  Borderline claims route directly to an administrator before release.
                </p>
              </div>
              <span className="text-xs text-slate-500">Protected server-side evaluation</span>
            </div>

            {/* Instant Notifications & Recovery Tracking */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <BellRing className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                  <Route className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-[#0B1120]">
                  Instant alerts &amp; 9-stage recovery
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Track every case from submission to verified pickup with live notifications,
                  in-app messaging, and Dual-PIN handoff confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('tags')}
                className="text-xs font-semibold text-[#4F46E5] hover:underline text-left"
              >
                Explore Safe-Return QR Tags →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* TRUST, PRIVACY & VERIFICATION ARCHITECTURE */}
      <section className="bg-[#0B1120] text-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold text-indigo-300">Privacy &amp; Trust by Design</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Built so rightful owners recover items without exposing personal data
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Public lost-and-found boards leak serial numbers, phone numbers, and exact pickup
                locations. Lost &amp; Found Detective isolates sensitive proof server-side and unlocks communication
                only after verification.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  icon: <Lock className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
                  title: 'Withheld Verification Vault',
                  text: 'Serial numbers, inside-pocket contents, and hidden marks are stripped from public payloads and used strictly for ownership scoring.',
                },
                {
                  icon: <Eye className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
                  title: 'Approximate Zone Privacy',
                  text: 'Items are mapped by general area and Haversine radius rather than exact residential street addresses or locker numbers.',
                },
                {
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />,
                  title: 'Dual-PIN Handoff Escrow',
                  text: 'Verified owners receive a 6-digit confirmation PIN that the finder enters in person to close recovery with a full audit log.',
                },
                {
                  icon: <QrCode className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
                  title: 'Proactive Smart QR Tags',
                  text: 'Attach printable vector QR tags to gear so finders can trigger an encrypted owner alert without ever seeing your phone or email.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="p-5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    {card.icon}
                    <h3 className="text-sm font-semibold text-white">{card.title}</h3>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{card.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* LIVE RECENTLY REPORTED ITEMS */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#4F46E5] mb-1.5">Live Public Catalog</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
              Recently Reported Belongings
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Click any listing to inspect full privacy-safe details, nearby zones, and AI match candidates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDiscoverTypeFilter('all');
              setView('discover');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:text-[#4338CA] whitespace-nowrap shrink-0"
          >
            Browse Full Catalog
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {publicReports.map((item) => {
            const linkedMatch = matches.find(
              (m) => m.lostReportId === item.reportId || m.foundReportId === item.reportId
            );
            return (
              <article
                key={item.reportId}
                className="surface-card surface-card-interactive overflow-hidden flex flex-col"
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
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col w-full">
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                      <span
                        className={`font-semibold ${
                          item.reportType === 'lost' ? 'text-amber-700' : 'text-[#059669]'
                        }`}
                      >
                        {item.reportType === 'lost' ? 'Lost' : 'Found'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.eventDate}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0B1120] mb-1.5">{item.itemName}</h3>
                    <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1">
                      {item.description}
                    </p>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500 w-full">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {item.location}, {item.city}
                        </span>
                      </span>
                      <span className="text-[#4F46E5] font-semibold whitespace-nowrap shrink-0">
                        {linkedMatch ? `${linkedMatch.confidenceScore}% match` : 'View details →'}
                      </span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* FINAL CONVERSION CTA */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#0B1120]">
              Missing something right now—or holding a found item?
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Submit a report to run immediate AI cross-matching, or browse verified found listings
              near your area.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setView('report-lost')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap"
            >
              Report Lost Item
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setView('report-found')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0B1120] bg-[#F8FAFC] border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Report Found Item
            </button>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-base font-extrabold text-[#0B1120]">Lost &amp; Found Detective</p>
            <p className="text-xs text-slate-500 mt-1">
              Lost something? Let AI help you find it. Privacy-first lost &amp; found recovery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <button
              type="button"
              onClick={() => {
                setDiscoverTypeFilter('all');
                setView('discover');
              }}
              className="hover:text-[#0B1120]"
            >
              Browse Items
            </button>
            <button type="button" onClick={() => setView('report-lost')} className="hover:text-[#0B1120]">
              Report Lost
            </button>
            <button type="button" onClick={() => setView('report-found')} className="hover:text-[#0B1120]">
              Report Found
            </button>
            <button type="button" onClick={() => setView('dashboard')} className="hover:text-[#0B1120]">
              Dashboard
            </button>
            <button type="button" onClick={() => setView('tags')} className="hover:text-[#0B1120]">
              Smart Tags
            </button>
            <button type="button" onClick={() => setAuthModalOpen(true)} className="hover:text-[#0B1120]">
              Account &amp; Demo
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Support: help@lostandfounddetective.example · © {new Date().getFullYear()} Lost &amp; Found Detective
          </p>
        </div>
      </footer>
    </div>
  );
}
