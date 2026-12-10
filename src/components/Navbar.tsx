import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { useSmoothScroll } from '../context/SmoothScrollContext';
import type { AppView } from '../types/findit';
import { BrandMark } from './ui/DesignSystem';
import { EXPO_EASE, SMOOTH_SPRING } from './ui/MotionPrimitives';

export function Navbar() {
  const {
    view,
    setView,
    currentUser,
    isFirebaseAuthenticated,
    setAuthModalOpen,
    setDiscoverTypeFilter,
  } = useFindIt();
  const { scrollToTop } = useSmoothScroll();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 14);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'discover', label: 'Browse Items' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'map', label: 'Location Map' },
    { id: 'tags', label: 'Smart Tags' },
  ];

  const handleNav = (next: AppView) => {
    if (next === 'discover') setDiscoverTypeFilter('all');
    setView(next);
    setMobileMenuOpen(false);
    scrollToTop(true);
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/92 backdrop-blur-lg border-b border-slate-200/90 shadow-[0_8px_28px_-20px_rgba(11,17,32,0.22)]'
          : 'bg-white/95 backdrop-blur-md border-b border-slate-200/70'
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="focus-visible:outline-2 rounded-lg shrink-0 transition-opacity hover:opacity-85"
          aria-label="Lost & Found Detective Home"
        >
          <BrandMark />
        </button>

        {/* Zone 2: 4 Clean Single-Line Text Navigation Links (Desktop >= 1024px) */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-6 xl:gap-7 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-[#0B1120] font-semibold' : 'hover:text-[#0B1120]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="navbar-active-underline"
                    transition={{ type: 'spring', ...SMOOTH_SPRING }}
                    className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#4F46E5] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Sign In + Prominent Primary CTA (Desktop >= 1024px) / Hamburger (< 1024px) */}
        <div className="flex items-center gap-3 lg:gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="hidden lg:inline-flex text-sm font-medium text-slate-600 hover:text-[#0B1120] transition-colors whitespace-nowrap shrink-0"
          >
            {isFirebaseAuthenticated ? currentUser.name.split(' ')[0] : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => handleNav('report-lost')}
            className="group hidden lg:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Report Lost Item
            <ArrowRight className="w-3.5 h-3.5 kinetic-arrow" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center shrink-0 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer (< 1024px) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EXPO_EASE }}
            className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 shadow-lg"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav('report-found')}
              className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Report Found Item
            </button>
            <div className="pt-2.5 mt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthModalOpen(true);
                }}
                className="px-3.5 py-2.5 text-sm font-medium text-[#0B1120] border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              >
                {isFirebaseAuthenticated ? 'Account' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('report-lost')}
                className="px-3.5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors"
              >
                Report Lost
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
