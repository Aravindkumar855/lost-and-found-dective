import React, { useRef, useState } from 'react';
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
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
import { useSmoothScroll } from '../context/SmoothScrollContext';
import { HERO_IMAGE_URL } from '../lib/demoSeed';
import { ImageWithFallback } from './ui/DesignSystem';
import {
  AnimatedCounter,
  ExpandingRule,
  EXPO_EASE,
  MaskedLine,
  RevealBlock,
  ScrollParallax,
} from './ui/MotionPrimitives';

const WORKFLOW_STEPS = [
  {
    step: '01',
    kicker: 'Intake & Privacy Vault',
    title: 'Report a lost or found item in under a minute',
    body: 'Upload photos, approximate location, date, and private identifying details kept strictly hidden from public listings. AI parses your text or image immediately to extract brand, color, and key cues.',
    highlight: 'Withheld clues never appear in public catalog payloads',
  },
  {
    step: '02',
    kicker: 'Multimodal Vision + Text',
    title: 'AI analyzes photos, traits, and natural descriptions',
    body: 'Gemini vision and structured attribute extraction index subtle wear marks, materials, hardware details, and category signals automatically—turning everyday descriptions into comparable forensic traits.',
    highlight: 'Live vision extraction paired with deterministic fallback',
  },
  {
    step: '03',
    kicker: 'Explainable Scoring',
    title: 'Discover transparent matches ranked by six real signals',
    body: 'Weighted scoring compares descriptions, visual cues, approximate Haversine zone proximity, and timeline separation so every candidate pair explains exactly why it surfaced.',
    highlight: 'Side-by-side Forensic Trait Matrix for every candidate pair',
  },
  {
    step: '04',
    kicker: 'Zero-Leak Escrow',
    title: 'Verify rightful ownership and complete Dual-PIN handoff',
    body: 'Claimants answer targeted questions checked against withheld notes before unlocking secure messaging and a 6-digit Handshake PIN verified in person at pickup.',
    highlight: '9-stage recovery audit trail from submission to case closed',
  },
];

const TRUST_PILLARS = [
  {
    index: '01',
    icon: <Lock className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
    title: 'Withheld Verification Vault',
    text: 'Serial numbers, inside-pocket contents, and hidden marks are stripped from public payloads and used strictly for server-side ownership scoring.',
  },
  {
    index: '02',
    icon: <Eye className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
    title: 'Approximate Zone Privacy',
    text: 'Public listings and the Location Radar display masked neighborhood zones rather than exact street addresses, home locations, or locker numbers.',
  },
  {
    index: '03',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />,
    title: 'Dual-PIN Handoff Escrow',
    text: 'Verified owners receive a 6-digit confirmation PIN that the finder enters in person to close recovery with a complete, tamper-evident audit log.',
  },
  {
    index: '04',
    icon: <QrCode className="w-4 h-4 text-indigo-300" aria-hidden="true" />,
    title: 'Proactive Smart QR Tags',
    text: 'Attach printable vector QR tags to gear so finders can trigger an encrypted owner alert without ever seeing your phone number or email.',
  },
];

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
  const { scrollTo, scrollToTop } = useSmoothScroll();
  const prefersReduced = useReducedMotion();

  const heroRef = useRef<HTMLElement | null>(null);
  const workflowRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const { scrollYProgress: workflowProgress } = useScroll({
    target: workflowRef,
    offset: ['start 0.65', 'end 0.75'],
  });
  const smoothWorkflowProgress = useSpring(workflowProgress, {
    stiffness: 180,
    damping: 30,
  });
  const [activeWorkflowStep, setActiveWorkflowStep] = useState(0);
  const [heroImageLoaded, setHeroImageLoaded] = useState(false);

  useMotionValueEvent(workflowProgress, 'change', (latest) => {
    const idx = Math.min(WORKFLOW_STEPS.length - 1, Math.max(0, Math.floor(latest * WORKFLOW_STEPS.length)));
    setActiveWorkflowStep(idx);
  });

  const heroOrbY = useTransform(heroProgress, [0, 1], [0, 120]);
  const heroImageY = useTransform(heroProgress, [0, 1], [0, -34]);
  const heroImageScale = useTransform(heroProgress, [0, 1], [1, 1.07]);
  const heroOverlayY = useTransform(heroProgress, [0, 1], [0, -14]);

  const activeLostItems = lostItems.filter((r) => r.visibility === 'public');
  const activeFoundItems = foundItems.filter((r) => r.visibility === 'public');
  const activeReportIds = new Set([
    ...activeLostItems.map((r) => r.reportId),
    ...activeFoundItems.map((r) => r.reportId),
  ]);
  const activeMatches = matches.filter(
    (m) => activeReportIds.has(m.lostReportId) && activeReportIds.has(m.foundReportId)
  );

  const publicReports = [...activeLostItems, ...activeFoundItems]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 6);

  const verifiedMatchesCount = activeMatches.filter((m) => m.verificationStatus === 'verified').length;
  const recoveredCount =
    recoveryCases.filter((c) => c.status === 'item_recovered' || c.status === 'case_closed').length +
    activeFoundItems.filter((f) => f.status === 'item_recovered').length;

  const featuredMatch = [...activeMatches].sort((a, b) => b.confidenceScore - a.confidenceScore)[0] || null;
  const featuredLost = featuredMatch
    ? activeLostItems.find((l) => l.reportId === featuredMatch.lostReportId)
    : null;
  const featuredFound = featuredMatch
    ? activeFoundItems.find((f) => f.reportId === featuredMatch.foundReportId)
    : null;

  const handleBrowseFound = () => {
    setDiscoverTypeFilter('found');
    setView('discover');
    scrollToTop(true);
  };

  return (
    <div className="bg-[#F8FAFC] text-[#0B1120]">
      {/* HERO SECTION WITH MASKED EDITORIAL REVEAL & SCROLL-LINKED PARALLAX */}
      <section
        ref={heroRef}
        className="relative bg-white border-b border-slate-200 overflow-x-clip"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-editorial-grid opacity-55 pointer-events-none"
        />
        <motion.div
          aria-hidden="true"
          style={prefersReduced ? undefined : { y: heroOrbY }}
          className="absolute -top-28 right-0 w-[600px] h-[600px] rounded-full bg-gradient-to-br from-[#4F46E5]/12 via-indigo-400/6 to-transparent blur-3xl pointer-events-none will-change-transform"
        />

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <motion.p
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EXPO_EASE }}
                className="text-sm font-semibold text-[#4F46E5] mb-4"
              >
                Lost &amp; Found Detective · Autonomous AI Recovery
              </motion.p>

              <h1
                className="font-extrabold tracking-tight text-[#0B1120] leading-[1.04] mb-5"
                style={{ fontSize: 'clamp(2.4rem, 4.3vw, 3.75rem)', textWrap: 'balance' }}
              >
                <MaskedLine immediate delay={0.04}>
                  Lost Something?
                </MaskedLine>
                <MaskedLine immediate delay={0.14}>
                  Let AI Help You Find It.
                </MaskedLine>
              </h1>

              <motion.p
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.22, ease: EXPO_EASE }}
                className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8"
              >
                Report a missing or found belonging in under a minute. Lost &amp; Found Detective
                cross-analyzes photos, descriptions, approximate zones, and timestamps to surface
                explainable matches and verify rightful ownership before any handoff.
              </motion.p>

              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.3, ease: EXPO_EASE }}
                className="space-y-3.5 mb-8"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <motion.button
                    type="button"
                    whileHover={prefersReduced ? undefined : { y: -1 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    onClick={() => setView('report-lost')}
                    className="group inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors shadow-xs whitespace-nowrap shrink-0"
                  >
                    Report Lost Item
                    <ArrowRight className="w-4 h-4 kinetic-arrow" aria-hidden="true" />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={prefersReduced ? undefined : { y: -1 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                    onClick={handleBrowseFound}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-[#0B1120] bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Found Items
                  </motion.button>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setView('report-found')}
                    className="group inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#4F46E5] transition-colors whitespace-nowrap"
                  >
                    <span>Found something? Log a found item</span>
                    <span className="kinetic-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('dashboard')}
                    className="font-medium text-slate-500 hover:text-[#0B1120] transition-colors whitespace-nowrap"
                  >
                    Open Detective Dashboard
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.38, ease: EXPO_EASE }}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500"
              >
                <span>Multimodal image &amp; text matching</span>
                <span aria-hidden="true">·</span>
                <span>Withheld-detail ownership verification</span>
                <span aria-hidden="true">·</span>
                <span>Dual-PIN safe handoff</span>
              </motion.div>

              <motion.div
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.44, ease: EXPO_EASE }}
                className="hidden lg:block mt-7"
              >
                <button
                  type="button"
                  onClick={() => scrollTo('#how-it-works', { offset: -72 })}
                  className="group inline-flex items-center gap-3 text-left text-xs font-medium text-slate-500 hover:text-[#0B1120] transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className="relative w-px h-8 bg-slate-200 overflow-hidden shrink-0"
                  >
                    <span className="absolute inset-x-0 top-0 h-1/2 bg-[#4F46E5] animate-scroll-line" />
                  </span>
                  <span className="leading-snug">
                    <span className="block font-semibold text-[#0B1120]">Scroll to explore</span>
                    <span className="block text-slate-500">4-stage AI recovery pipeline</span>
                  </span>
                </button>
              </motion.div>
            </div>

            {/* Right Focal Visual: Scroll-Linked Parallax Editorial Frame */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 20, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.14, ease: EXPO_EASE }}
              className="lg:col-span-6 flex"
            >
              <div className="group relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-[#0B1120] aspect-[4/3] min-h-[360px] lg:min-h-[450px] shadow-md">
                {!heroImageLoaded && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900 animate-skeleton"
                  />
                )}
                <motion.img
                  src={HERO_IMAGE_URL}
                  alt="Lost & Found Detective workspace analyzing everyday belongings including a black laptop sleeve, keys, and cobalt watch"
                  referrerPolicy="no-referrer"
                  onLoad={() => setHeroImageLoaded(true)}
                  onError={() => setHeroImageLoaded(true)}
                  style={
                    prefersReduced
                      ? undefined
                      : { y: heroImageY, scale: heroImageScale }
                  }
                  className={`w-full h-full object-cover will-change-transform transition-opacity duration-300 ${
                    heroImageLoaded ? 'opacity-90' : 'opacity-0'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/55 to-transparent" />

                <motion.div
                  style={prefersReduced ? undefined : { y: heroOverlayY }}
                  className="absolute inset-x-0 bottom-0 p-6 text-white space-y-4 will-change-transform"
                >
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
                          <AnimatedCounter value={featuredMatch.confidenceScore} suffix="%" />
                        </p>
                        <p className="text-[11px] text-slate-300 capitalize">
                          {featuredMatch.confidenceTier} match
                        </p>
                      </div>
                    )}
                  </div>

                  {featuredMatch && (
                    <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-300 truncate">
                        {featuredLost?.location}, {featuredLost?.city}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMatchId(featuredMatch.matchId);
                          setView('dashboard');
                        }}
                        className="group/btn inline-flex items-center gap-1 text-xs font-semibold text-indigo-200 hover:text-white whitespace-nowrap shrink-0 transition-colors"
                      >
                        Inspect Live Case
                        <ArrowRight
                          className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}
                </motion.div>
              </div>
            </motion.div>
          </div>

          {/* LIVE PLATFORM STATISTICS STRIP (4-COLUMN FULL-WIDTH ROW) */}
          <div className="mt-14">
            <ExpandingRule className="bg-slate-200 mb-8" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 items-end">
              <RevealBlock delay={0.04} y={14}>
                <p className="text-xs font-medium text-slate-500 mb-1">Lost Reports Indexed</p>
                <p className="text-3xl font-bold text-[#0B1120] font-mono tabular-nums">
                  <AnimatedCounter value={activeLostItems.length} />
                </p>
                <p className="text-xs text-slate-500 mt-1">Active public records</p>
              </RevealBlock>
              <RevealBlock delay={0.1} y={14}>
                <p className="text-xs font-medium text-slate-500 mb-1">Found Items Logged</p>
                <p className="text-3xl font-bold text-[#0B1120] font-mono tabular-nums">
                  <AnimatedCounter value={activeFoundItems.length} />
                </p>
                <p className="text-xs text-slate-500 mt-1">Privacy-safe public listings</p>
              </RevealBlock>
              <RevealBlock delay={0.16} y={14}>
                <p className="text-xs font-medium text-slate-500 mb-1">AI Matches Discovered</p>
                <p className="text-3xl font-bold text-[#4F46E5] font-mono tabular-nums">
                  <AnimatedCounter value={activeMatches.length} />
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {verifiedMatchesCount} verified through Q&amp;A
                </p>
              </RevealBlock>
              <RevealBlock delay={0.22} y={14}>
                <p className="text-xs font-medium text-slate-500 mb-1">Items Recovered</p>
                <p className="text-3xl font-bold text-[#059669] font-mono tabular-nums">
                  <AnimatedCounter value={recoveredCount} />
                </p>
                <p className="text-xs text-slate-500 mt-1">Tracked through 9-stage handoff</p>
              </RevealBlock>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS — STICKY SPLIT SCROLL STORYTELLING (LENIS.DEV PATTERN) */}
      <section
        id="how-it-works"
        ref={workflowRef}
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Sticky Left Narrative Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#4F46E5] mb-3">
                How Lost &amp; Found Detective Works
              </p>
              <h2
                className="font-extrabold tracking-tight text-[#0B1120] leading-[1.08]"
                style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                <MaskedLine>From missing item</MaskedLine>
                <MaskedLine delay={0.08}>to verified recovery</MaskedLine>
                <MaskedLine delay={0.16}>in four clear stages</MaskedLine>
              </h2>
            </div>

            <RevealBlock delay={0.12} y={14}>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-md">
                Scroll through the recovery pipeline. Each step runs automatically behind the scenes
                while protecting sensitive ownership details until proof is confirmed.
              </p>
            </RevealBlock>

            {/* Live Scroll-Linked Vertical Progress Track */}
            <div className="hidden lg:flex items-center gap-4 pt-4">
              <div className="relative w-1 h-28 rounded-full bg-slate-200 overflow-hidden">
                <motion.div
                  aria-hidden="true"
                  style={{ scaleY: smoothWorkflowProgress }}
                  className="w-full h-full bg-[#4F46E5] origin-top rounded-full"
                />
              </div>
              <div className="space-y-1.5 text-xs font-mono">
                {[
                  '01 · Report & Extract',
                  '02 · Analyze Visuals',
                  '03 · Score Matches',
                  '04 · Verify & Handoff',
                ].map((label, idx) => (
                  <p
                    key={label}
                    className={`transition-colors duration-200 ${
                      activeWorkflowStep === idx
                        ? 'text-[#4F46E5] font-semibold'
                        : activeWorkflowStep > idx
                          ? 'text-[#0B1120]'
                          : 'text-slate-400'
                    }`}
                  >
                    {label}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Flowing Right Editorial Step Cards */}
          <div className="lg:col-span-7 space-y-6">
            {WORKFLOW_STEPS.map((item, idx) => (
              <RevealBlock key={item.step} delay={idx * 0.06} y={28}>
                <article className="surface-card surface-card-interactive p-6 sm:p-8 relative overflow-hidden group">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#4F46E5] tabular-nums">
                      {item.step}.
                    </span>
                    <span className="text-xs font-medium text-slate-500">{item.kicker}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#0B1120] mb-2.5 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed mb-5">
                    {item.body}
                  </p>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span>{item.highlight}</span>
                    <span
                      aria-hidden="true"
                      className="font-mono text-[#4F46E5] opacity-70 group-hover:opacity-100 transition-opacity"
                    >
                      {idx + 1} / 4
                    </span>
                  </div>
                </article>
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* CAPABILITIES BENTO GRID (ASYMMETRIC PREMIUM SAAS LAYOUT) */}
      <section className="bg-white border-y border-slate-200 overflow-x-clip">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#4F46E5] mb-2">Platform Capabilities</p>
              <h2
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1120]"
                style={{ textWrap: 'balance' }}
              >
                <MaskedLine>Built for accurate discovery and</MaskedLine>
                <MaskedLine delay={0.08}>zero-compromise ownership safety</MaskedLine>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:text-[#4338CA] whitespace-nowrap shrink-0 transition-colors"
            >
              Explore Detective Workspace
              <ArrowRight className="w-4 h-4 kinetic-arrow" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Marquee Card: AI Image Matching (2-column span) */}
            <RevealBlock delay={0.04} className="md:col-span-2 flex">
              <div className="surface-card surface-card-interactive w-full bg-[#F8FAFC] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2.5 max-w-lg">
                    <h3 className="text-lg sm:text-xl font-bold text-[#0B1120]">
                      AI-powered image matching &amp; forensic trait comparison
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Every uploaded photo is analyzed for color, brand, material, and visual tags.
                      Candidate pairs display a side-by-side Forensic Trait Matrix highlighting
                      aligned, partial, and conflicting clues so you can verify at a glance.
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                    <ScanSearch className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-4 border-t border-slate-200/80">
                  <span>6-dimension normalized scoring</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Gemini vision extraction</span>
                  <span aria-hidden="true">·</span>
                  <span>Automatic duplicate screening</span>
                </div>
              </div>
            </RevealBlock>

            {/* Smart Description Analysis */}
            <RevealBlock delay={0.1} className="flex">
              <div className="surface-card surface-card-interactive w-full p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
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
                  className="group inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] text-left"
                >
                  <span>Try AI report intake</span>
                  <span className="kinetic-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              </div>
            </RevealBlock>

            {/* Location-Aware Discovery */}
            <RevealBlock delay={0.12} className="flex">
              <div className="surface-card surface-card-interactive w-full p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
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
                  className="group inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] text-left"
                >
                  <span>Open Location Radar</span>
                  <span className="kinetic-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              </div>
            </RevealBlock>

            {/* Ownership Verification */}
            <RevealBlock delay={0.16} className="flex">
              <div className="surface-card surface-card-interactive w-full p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#0B1120]">Ownership verification</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    AI generates targeted verification questions from withheld finder notes.
                    Borderline claims route directly to an administrator before release.
                  </p>
                </div>
                <span className="text-xs text-slate-500">Protected server-side evaluation</span>
              </div>
            </RevealBlock>

            {/* Instant Notifications & Recovery Tracking */}
            <RevealBlock delay={0.2} className="flex">
              <div className="surface-card surface-card-interactive w-full p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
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
                  className="group inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] text-left"
                >
                  <span>Explore Safe-Return QR Tags</span>
                  <span className="kinetic-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              </div>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* TRUST, PRIVACY & VERIFICATION ARCHITECTURE — STICKY NUMBERED EDITORIAL LIST */}
      <section className="relative bg-[#0B1120] text-white overflow-x-clip">
        <ScrollParallax
          offset={32}
          className="absolute -top-24 -right-24 w-[480px] h-[480px] pointer-events-none"
        >
          <div
            aria-hidden="true"
            className="w-full h-full rounded-full bg-gradient-to-br from-[#4F46E5]/20 via-indigo-500/10 to-transparent blur-3xl"
          />
        </ScrollParallax>

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-4">
              <p className="text-xs font-semibold text-indigo-300">Privacy &amp; Trust by Design</p>
              <h2
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                <MaskedLine>Built so rightful owners</MaskedLine>
                <MaskedLine delay={0.08}>recover items without</MaskedLine>
                <MaskedLine delay={0.16}>exposing personal data</MaskedLine>
              </h2>
              <RevealBlock delay={0.14} y={14}>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Public lost-and-found boards leak serial numbers, phone numbers, and exact pickup
                  locations. Lost &amp; Found Detective isolates sensitive proof server-side and
                  unlocks communication only after verification.
                </p>
              </RevealBlock>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/10">
              {TRUST_PILLARS.map((card, idx) => (
                <RevealBlock key={card.title} delay={idx * 0.06} y={20}>
                  <div className="group py-6 first:pt-0 last:pb-0 flex items-start gap-5 transition-transform duration-200 hover:translate-x-1">
                    <span className="font-mono text-sm font-bold text-indigo-300/80 tabular-nums pt-0.5 shrink-0">
                      {card.index}
                    </span>
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2.5">
                        {card.icon}
                        <h3 className="text-base font-bold text-white">{card.title}</h3>
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">{card.text}</p>
                    </div>
                  </div>
                </RevealBlock>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* LIVE RECENTLY REPORTED ITEMS */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold text-[#4F46E5] mb-1.5">Live Public Catalog</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1120]">
              <MaskedLine>Recently Reported Belongings</MaskedLine>
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Click any listing to inspect full privacy-safe details, nearby zones, and AI match
              candidates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDiscoverTypeFilter('all');
              setView('discover');
            }}
            className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:text-[#4338CA] whitespace-nowrap shrink-0 transition-colors"
          >
            Browse Full Catalog
            <ArrowRight className="w-4 h-4 kinetic-arrow" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {publicReports.map((item, idx) => {
            const linkedMatch = activeMatches.find(
              (m) => m.lostReportId === item.reportId || m.foundReportId === item.reportId
            );
            return (
              <RevealBlock key={item.reportId} delay={(idx % 3) * 0.06} y={24} className="flex">
                <article className="group surface-card surface-card-interactive overflow-hidden flex flex-col w-full">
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
                      <h3 className="text-base font-bold text-[#0B1120] mb-1.5 group-hover:text-[#4F46E5] transition-colors">
                        {item.itemName}
                      </h3>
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
                        <span className="text-[#4F46E5] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                          {linkedMatch ? (
                            `${linkedMatch.confidenceScore}% match`
                          ) : (
                            <>
                              <span>View details</span>
                              <span className="kinetic-arrow" aria-hidden="true">
                                →
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                </article>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* FINAL CONVERSION CTA */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <RevealBlock y={24}>
          <div className="relative overflow-hidden bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div
              aria-hidden="true"
              className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-indigo-500/5 blur-3xl pointer-events-none"
            />
            <div className="relative max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1120]">
                Missing something right now—or holding a found item?
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Submit a report to run immediate AI cross-matching, or browse verified found listings
                near your area.
              </p>
            </div>
            <div className="relative flex flex-wrap items-center gap-3 shrink-0">
              <motion.button
                type="button"
                whileHover={prefersReduced ? undefined : { y: -1 }}
                whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                onClick={() => setView('report-lost')}
                className="group inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap"
              >
                Report Lost Item
                <ArrowRight className="w-4 h-4 kinetic-arrow" aria-hidden="true" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={prefersReduced ? undefined : { y: -1 }}
                whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                onClick={() => setView('report-found')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0B1120] bg-[#F8FAFC] border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                Report Found Item
              </motion.button>
            </div>
          </div>
        </RevealBlock>
      </section>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 pb-24">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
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
              className="hover:text-[#0B1120] transition-colors"
            >
              Browse Items
            </button>
            <button
              type="button"
              onClick={() => setView('report-lost')}
              className="hover:text-[#0B1120] transition-colors"
            >
              Report Lost
            </button>
            <button
              type="button"
              onClick={() => setView('report-found')}
              className="hover:text-[#0B1120] transition-colors"
            >
              Report Found
            </button>
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="hover:text-[#0B1120] transition-colors"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setView('tags')}
              className="hover:text-[#0B1120] transition-colors"
            >
              Smart Tags
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hover:text-[#0B1120] transition-colors"
            >
              Account &amp; Demo
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Support: help@lostandfounddetective.example · © {new Date().getFullYear()} Lost &amp;
            Found Detective
          </p>
        </div>
      </footer>
    </div>
  );
}
